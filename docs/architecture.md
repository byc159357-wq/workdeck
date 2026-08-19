# Workdeck 技术架构文档（Phase 0）

> 版本：0.1（Phase 0 评审稿）
> 目标：给出可落地的技术选型、进程模型、模块边界与关键机制，供确认后进入 Phase 1 施工。

---

## 1. 技术栈总表

| 层 | 选型 | 理由 |
|----|------|------|
| 桌面壳 | Electron（主进程 + preload + renderer） | Windows 优先、成熟的本地文件系统能力、单文件分发简单。选型争议见 ADR-001 |
| 构建 | electron-vite（Vite 驱动的 Electron 构建） | 主/preload/renderer 三端统一构建，热更新，TS 原生支持 |
| UI 框架 | React 18 + TypeScript 5（strict） | 生态成熟，团队惯例 |
| 状态 | Zustand（renderer 内） | 轻量、无样板、支持 selector 粒度订阅，适合多模块 UI 状态 |
| 路由 | React Router（hash 路由） | 桌面应用内导航，hash 路由避免 file:// 路径问题 |
| 数据库 | better-sqlite3（主进程内） | 同步 API、性能极佳、WAL 支持完善；**只允许主进程访问** |
| 全文搜索 | SQLite FTS5（内置） | 零额外依赖，命令面板搜索足够；不需要外部搜索引擎 |
| Markdown 编辑 | CodeMirror 6（Markdown 模式）+ remark/unified 解析 | 轻量、可编程、文档友好；不用 Monaco（过重） |
| 日期 | date-fns | 本地化友好，Tree-shakable |
| 图标 | @phosphor-icons/react（线性 1.5px 统一 stroke） | 视觉克制统一，见 design-system.md |
| 日历 ICS | 手写最小 ICS 生成/解析（~200 行）或 `ics` 库 | 格式简单，MVP 手写可控 |
| 缩略图 | 主进程用 nativeImage / sharp（可选） | 图片类缩略图；PSD/AI 仅显示类型图标，不做预览解码 |

**明确不引入**：任何 UI 组件大全家桶（不绑死某套设计系统，保持自定义视觉能力）、任何云 SDK、任何强制联网模块。

---

## 2. 进程与安全模型

```
┌─────────────────────────────────────────────────┐
│ Electron Main Process                           │
│  · 窗口管理（frameless + 自绘标题栏）            │
│  · SQLite（better-sqlite3，唯一持有者）          │
│  · 文件系统服务（只读为主 + 二次确认写操作）      │
│  · 文件索引与 fs.watch 监控                      │
│  · FTS5 搜索                                    │
│  · IPC handler 白名单                           │
│  · ICS / 导出服务                                │
└────────────────┬────────────────────────────────┘
                 │ contextBridge（只暴露白名单 API）
┌────────────────▼────────────────────────────────┐
│ Preload（sandbox: true）                        │
│  window.workdeck = { invoke, on, ... }          │
└────────────────┬────────────────────────────────┘
                 │ ipcRenderer.invoke / on
┌────────────────▼────────────────────────────────┐
│ Renderer（React）                               │
│  · UI 层：组件 + Zustand store                  │
│  · 不直接接触 Node / fs / DB                    │
│  · 所有数据访问走 window.workdeck 白名单 API    │
└─────────────────────────────────────────────────┘
```

**安全配置（硬性）**：
- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`
- 渲染进程不注入任何 Node 能力
- 打开文件一律 `shell.openPath`（系统默认程序），不自定义协议执行
- IPC channel 采用**白名单注册制**：每个 handler 在 `ipc/channels.ts` 中声明，渲染层只能调用声明过的 channel
- 渲染层无法直接访问文件系统；所有写操作由主进程服务层二次确认后执行

### 2.1 权限边界契约（钉死，不谈判）

```
Renderer（React UI）
   │ 只允许 window.workdeck.* 类型化调用
   ▼
Preload（contextBridge，sandbox）
   │ 只转发白名单 channel，不做任何业务逻辑
   ▼
Main Process（唯一可信域）
   │ 服务层统一校验 + 二次确认
   ▼
File System / SQLite / Shell
```

- `nodeIntegration = false`、`contextIsolation = true`、`sandbox = true`，已在安全配置中钉死。
- 渲染层不暴露任何 Node API（无 fs / path / process / child_process）。
- 渲染层拿不到 SQLite 连接；DB 只存在于主进程。
- 新增 IPC channel 三步闭环：channels.ts 声明 → 注册 handler → 渲染层类型导入，缺一步编译即失败。
- 代码评审红线：任何「渲染层直接 fs.readFile / require('fs')」的写法直接打回。安全模型一旦被单个页面绕过，后续页面会纷纷效仿，整个模型逐步失效。

---

## 3. 分层架构与目录结构

```
workdeck/
├── package.json
├── electron.vite.config.ts
├── src/
│   ├── main/                          # Electron 主进程
│   │   ├── index.ts                   # 启动、窗口创建、生命周期
│   │   ├── services/
│   │   │   ├── db.ts                  # SQLite 连接、迁移、备份
│   │   │   ├── fs-service.ts          # 文件系统操作（只读 + 二次确认写）
│   │   │   ├── file-index.ts          # 目录扫描、索引构建、Missing 检测
│   │   │   ├── file-watch.ts          # fs.watch 事件聚合与去抖
│   │   │   ├── search.ts              # FTS5 查询封装
│   │   │   ├── markdown.ts            # .md 读写、front matter、大纲、反向链接
│   │   │   ├── calendar.ts            # 事件 CRUD、ICS 导入导出
│   │   │   ├── project.ts             # Project 聚合服务（含导出）
│   │   │   ├── task.ts                # 任务 CRUD 与状态流转
│   │   │   ├── inbox.ts               # Desktop Inbox 新文件识别
│   │   │   └── settings.ts            # 设置读写（DB settings 表）
│   │   ├── ipc/
│   │   │   ├── channels.ts            # channel 常量与类型（唯一真源）
│   │   │   └── register.ts            # 注册所有 handler
│   │   └── lib/
│   │       ├── watcher-pool.ts        # 监控目录管理（去抖、重扫）
│   │       └── path-utils.ts          # 路径规范化、大小写处理
│   ├── preload/
│   │   ├── index.ts                   # contextBridge 暴露 window.workdeck
│   │   └── index.d.ts                 # 渲染层类型声明
│   └── renderer/
│       ├── index.html
│       └── src/
│           ├── app/                   # 应用壳：三栏布局、路由、主题
│           ├── components/            # 通用组件（Button/Input/Card/Modal/Toast）
│           ├── features/              # 按模块：home/ today/ projects/ library/
│           │   │                      #   inbox/ markdown/ calendar/ palette/ ai/ settings/
│           ├── store/                 # Zustand stores（按模块拆分）
│           ├── lib/                   # 渲染层工具（格式化、类型）
│           └── styles/                # 设计 token + 全局样式
├── resources/                         # 图标、默认壁纸、默认字体（如有）
└── docs/                              # 本系列文档
```

**依赖方向（单向）**：`renderer → preload 类型 → main`。渲染层永远不 import 主进程代码。

---

## 4. IPC 契约设计

全部 channel 集中在 `ipc/channels.ts`，每个 channel 有 `请求类型 → 响应类型`。

```ts
// 示例（非全量）
export const channels = {
  // 项目
  'project:list':        () => ProjectSummary[],
  'project:get':         (id: string) => ProjectDetail,
  'project:create':      (input: ProjectInput) => Project,
  'project:update':      (id: string, patch: ProjectPatch) => Project,
  'project:archive':     (id: string) => void,
  'project:delete':      (id: string) => void,        // 仅逻辑删除，绝不删文件
  'project:export':      (id: string) => ExportResult,

  // 任务
  'task:list':           (filter: TaskFilter) => Task[],
  'task:create':         (input: TaskInput) => Task,
  'task:update':         (id: string, patch: TaskPatch) => Task,
  'task:complete':       (id: string) => void,

  // 文件
  'file:index':          (paths: string[]) => IndexResult,       // 主动扫描
  'file:search':         (query: string, opts?) => FileHit[],
  'file:open':           (path: string) => void,                  // shell.openPath
  'file:reveal':         (path: string) => void,                  // Explorer 定位
  'file:copyPath':       (path: string) => void,
  'file:missing':        (path: string) => void,                  // 手动标记失效
  'file:move':           (path: string, dest: string) => void,    // 二次确认后执行

  // Markdown
  'md:read':             (path: string) => MdDocument,
  'md:write':            (path: string, content: string) => void,
  'md:create':           (path: string, content: string) => void,
  'md:outline':          (path: string) => Heading[],
  'md:backlinks':        (path: string) => Backlink[],

  // 日历
  'calendar:events':     (range: DateRange) => CalendarEvent[],
  'calendar:upsert':     (event: EventInput) => CalendarEvent,
  'calendar:importICS':  (path: string) => number,
  'calendar:exportICS':  (range: DateRange) => string,

  // 设置 / 系统
  'settings:get':        (key: string) => unknown,
  'settings:set':        (key: string, value: unknown) => void,
  'db:backup':           (destPath: string) => void,
  'db:restore':          (srcPath: string) => void,
  'app:version':         () => string,
} as const;
```

**事件推送（主进程 → 渲染层）**，用 `webContents.send`：
- `file:changed`（索引更新后，渲染层刷新 Library / Inbox）
- `index:progress`（扫描进度，用于启动进度条）
- `fs:conflict`（watch 事件与索引冲突，合并处理）

**类型安全**：由 `channels.ts` 反推生成 preload 的 invoke 签名类型，渲染层拿到完全类型化的 `window.workdeck`。

---

## 5. 文件系统服务（安全核心）

### 5.1 只读优先

```
fs-service 操作分级：
  R 级（无确认）：打开、Reveal、Copy Path、读取内容、读 metadata
  W 级（需二次确认）：Move、Rename、Delete、批量操作
  W 级确认弹窗必须展示：操作类型、源路径、目标路径、影响文件数
```

### 5.2 File Reference 模型

- 数据库只存**绝对路径**（Windows 大小写不敏感处理：统一 `path.normalize()` + 首字母大小写规范化）。
- 每个文件条目带 `status`：`available`（存在）/ `missing`（路径失效），**永久两态**；重定位是过程而非长期状态（previous_path / relocation_candidate_path / relocated_at 记录历史，见 data-model.md 4.2）。
- **Missing 检测**：每次增量扫描与打开时校验 `fs.existsSync`；失败即标记 `missing`，UI 显示红色 Missing 标记，**不崩溃、不删除索引**。
- **重定位**：用户手动移动文件后，索引会标记 missing；Context Panel 提供「重定位」操作（用户选择新路径后更新引用）。
- 文件属于多个 Project：通过 `file_projects` 关联表实现，**物理文件不动**。

### 5.3 防破坏清单

- 禁止递归删除、禁止批量移动、禁止通配符操作（`rm -rf` / `del /S /Q` 等价物绝不出现在产品代码中）。
- Move to Project Folder 只在用户显式触发 + 确认弹窗（含目标目录与文件数）后执行。
- 索引与 watch 都是只读行为，永不触发写操作。

---

## 6. 文件索引与监听（两个独立组件）

「文件索引」与「文件监听」不是一回事，拆成两个独立服务，各自有生命周期与故障恢复：

```
选择 / 添加监控目录
        │
        ▼
┌─────────────────────┐      ┌──────────────────────────┐
│ file-index.ts       │      │ file-watch.ts            │
│  Initial Scan       │      │  Watcher（增量）          │
│  Rescan Folder      │      │  事件聚合 + 去抖          │
│  索引构建            │      │  增删改 → 增量更新        │
└──────────┬──────────┘      └────────────┬─────────────┘
           │                              │
           ▼                              ▼
     SQLite metadata（files 表）      SQLite 增量写
```

### 6.1 索引内容

每条文件索引记录：`path`、`name`、`ext`、`type`（分类）、`size`、`mtime`、`status`（available/missing，永久两态）、`file_identity`（惰性，见 data-model.md 4.3）、`previous_path` / `relocation_candidate_path` / `relocated_at`（重定位过程记录）、`hash`（可选，lazy，默认关闭）、`tags`、`is_inbox_new`（Inbox 未处理标记）、`first_seen_at`、`last_seen_at`。

**type 分类器**（扩展名 → 类别）：Image / Design(psd,ai,fig,sketch) / Document(pdf,docx) / Video / Markdown / Archive(zip,rar) / Screenshot（文件名或目录特征） / AI Generated（目录特征，如 ComfyUI output / stable-diffusion） / Other。

### 6.2 初始扫描（Initial Scan）

- 触发时机：首次选择监控目录、启动时发现未索引目录、用户手动 Rescan。
- 行为：全量扫描 → 逐文件写索引（批量事务）→ 完成后推 `index:done`；后台 worker，UI 进度条，可随时取消。
- 幂等：以 `path` 唯一约束 + `mtime/size` 比对，重复扫描不产生脏数据。
- 启动流程：增量优先（只扫新目录/新文件），不阻塞首屏。

### 6.3 文件监听（File Watcher，增量）

- 只负责运行期增量：`fs.watch`（recursive，仅监控目录）+ 500ms 事件聚合去抖。
- 增删改事件 → 增量更新 files 表 → 推 `file:changed`。
- **可靠性兜底**：Watcher 可能丢事件（系统休眠、网络盘、杀毒软件干扰）。兜底策略：应用激活（focus）时 + 每 30 分钟一次轻量增量比对（目录 mtime 变化才扫）。
- 打开文件时校验存在性，命中 missing 即标记（与 data-model.md 状态机一致）。

### 6.4 Rescan Folder（手动重扫）

- Library 与 Inbox 均提供「重新扫描」按钮；Settings 提供「重建索引」。
- 行为：补齐新文件、将磁盘上已消失的条目标记 missing（不物理删除）、刷新全部缓存。
- 重扫后 Missing 文件保持 missing 等待重定位，不自动清理关联。

**排除规则**：`node_modules`、`.git`、`AppData`、系统隐藏目录等默认排除，可配置。

### 6.5 性能预算

- 全量扫描 5 万文件 ≤ 30 秒（worker + 并行）
- 增量更新 ≤ 2 秒
- 索引期间 UI 不卡顿（扫描不在主线程）

---

## 7. SQLite 策略

### 7.1 连接与模式

- 数据库文件：`%APPDATA%/Workdeck/workdeck.db`（用户数据目录），**可配置迁移**。
- `PRAGMA journal_mode = WAL`（读写并发友好）；`PRAGMA synchronous = NORMAL`；`PRAGMA foreign_keys = ON`。
- 唯一写者：主进程。渲染层永远不直连 DB。
- 备份：`VACUUM INTO`（在线一致快照）生成备份文件，Settings 一键触发。

### 7.2 迁移机制

- `PRAGMA user_version` 记录 schema 版本。
- `migrations/` 数组：`[{ version, up(db) }]`，启动时按序执行。
- 破坏性迁移必须保留数据副本，绝不静默丢列。

### 7.3 备份与导出

- 数据库一键备份（VACUUM INTO 快照文件）。
- 全量数据导出 JSON（所有表序列化）。
- Project 导出：JSON + Markdown 双格式（见 data-model.md）。
- 恢复：导入备份文件 → 重建 DB（当前数据先自动备份）。

---

## 8. 搜索方案（普通搜索 ≠ AI 搜索）

### 8.1 本地搜索（MVP 唯一搜索，离线可用）

**技术：SQLite FTS5，零外部依赖。不需要 Elasticsearch / Meilisearch 级别的服务。**

- 建表：`files_fts`（path、name、ext）、`projects_fts`（name、description）、`tasks_fts`（title、notes）、`notes_fts`（content），用触发器同步更新。
- 搜索范围：Project 名、Task 标题、文件名、路径、Markdown 标题与正文、Tag。
- 命令面板查询：多表并发查 + 合并排序（加权：名称命中 > 内容命中 > 正文命中）。
- 中文处理：默认 tokenizer 对中文按整串分词，MVP 接受（文件名主场景精确匹配够用）；Phase 6 若体验不足再评估 trigram，不引重依赖。
- 响应预算：命令面板 ≤ 100ms。
- 验收：完全离线、没有任何模型时 Ctrl+K 照常好用。

### 8.2 AI 语义搜索（独立路线，非 MVP）

- AI Semantic Search 是单独能力，走 embedding 管线（本地 embedding 模型或远程 API），与 FTS5 互不耦合。
- 未来接入方式：FTS5 结果与可选语义结果并排展示，语义结果标注来源。
- 禁止用 AI 搜索替代本地搜索，也禁止 AI 搜索阻塞 Ctrl+K 主路径。

---

## 9. 启动流程

```
1. 主进程启动 → 打开/迁移 DB → 读取设置
2. 创建窗口（frameless，透明，圆角，背景 = 用户壁纸或纯色）
3. preload 注入 window.workdeck
4. 渲染层加载 → 请求初始数据（项目列表、今日任务、最近文件）
5. 主进程后台：增量扫描监控目录（跳过已索引，仅新文件）→ 完成时推送 file:changed
6. 就绪状态展示（首页顶栏同步状态指示器）
```

首次冷启动目标 ≤ 3 秒可交互；增量扫描不阻塞 UI。

---

## 10. ADR 决策记录

### ADR-001：Electron vs Tauri vs 原生 C++/Win32（需用户确认）

**背景冲突**：用户既有技术禁令为「桌面项目禁用 Electron，使用 C++20 / 原生 Win32 / DX12」（该禁令来自 Desktop Widget Engine Pro：实时渲染引擎，性能硬预算 FPS≥60 / CPU≤5% / GPU≤10% / RAM≤150MB）。本次规格明确指定 Electron。

**关键判断：两个项目性质不同，禁令语境不直接迁移**。

| 维度 | Widget Engine Pro（禁令语境） | Workdeck（本项目） |
|------|------------------------------|-------------------|
| 工作负载 | 每帧实时渲染 2D/3D 画面 | 文本、列表、表单、文件元数据 |
| 性能瓶颈 | GPU 渲染管线 | 磁盘 IO、数据库查询、UI 交互 |
| 性能验收 | FPS / CPU / GPU / RAM 硬预算 | 启动时间、索引速度、搜索延迟 |
| 技术形态 | 渲染引擎 | 信息工作台 |
| Electron 适配度 | 不匹配（Chromium 渲染管线的性能与内存开销无法满足实时渲染预算） | 匹配（信息类应用，Electron 是成熟且广泛验证的方案） |

**结论**：Workdeck 采用 Electron 不违背禁令本意（禁令针对实时渲染引擎）。但为尊重既有偏好，列出完整对比供确认：

| 方案 | 优势 | 代价 |
|------|------|------|
| **Electron（规格默认）** | 生态最成熟、React 直接可用、文件系统/IPC 文档完善、招聘/示例最多、开发速度最快 | 体积大（~150MB 分发）、内存占用高于 Tauri（空闲 ~150-250MB）、渲染层隔离需自律 |
| **Tauri v2（Rust + WebView2）** | 体积小（~10MB）、内存低、系统 WebView2 复用 | 需 Rust 工具链（机器上无）、文件系统与 SQLite 桥接工作量大、生态相对薄、开发速度慢 2-3 倍 |
| **原生 C++/Win32 + DX12** | 完全贴合既有技能栈与性能哲学 | 开发成本极高（一个可用的 Markdown 编辑器 + FTS 搜索 + 日历 UI 需要数月），与本项目「信息工作台」定位不匹配 |

**推荐**：按规格采用 **Electron**。理由：信息类应用场景 Electron 是最优效率路径；性能预算（启动 3s、内存 300MB、搜索 100ms）Electron 完全可达成；唯一实质代价（分发体积）对个人工具可接受。

**如果少爷坚持维持禁 Electron**：退路是 Tauri v2（保 WebView2 + React 前端资产复用，仅换壳与桥接层）。请评审时明确此决策。

### ADR-002：better-sqlite3 而非 sql.js / knex

- sql.js 是 WASM 内存库，持久化需手动落盘，多进程写入有风险，放弃。
- knex 是查询构建器，对小型 schema 徒增抽象；直接用 better-sqlite3 同步 SQL，schema 受控，性能可预测。
- Electron 下需匹配 Node ABI：用 `electron-rebuild` 或 `@electron/rebuild` 重编译原生模块（构建脚本固化进 Phase 2）。

### ADR-003：CodeMirror 6 而非 Monaco / 自研

- Monaco（VS Code 内核）功能过重、体积大、主题定制繁琐，对个人工具不值得。
- 自研 Markdown 编辑器工作量大且质量不可控。
- CodeMirror 6 模块化、包小（~300KB gzip）、Markdown 模式 + 大纲解析（remark/unified）组合成熟，且完全离线。

### ADR-004：Zustand 而非 Redux / MobX

- 多模块 UI 状态按 store 拆分，selector 订阅避免全局重渲染。
- Redux 样板过多；MobX 响应式魔法对跨进程数据流帮助不大（数据源在主进程，渲染层只做镜像）。
- Zustand + 主进程事件推送（file:changed）足够。

### ADR-005：文件不导入数据库（铁律）

- 任何「复制进库、转存库内、自动整理」的诱惑都拒绝。
- 数据库只存引用与元数据。缩略图若缓存，存于 Workdeck 数据目录的 cache 子目录（非用户文件区），可随时重建。
- 理由：卸载零残留、用户文件永远安全、与外部工具（PS/Figma/资源管理器）共享同一真相源。

### ADR-006：AI 永远不是 Source of Truth（铁律）

**AI 可以**：建议、搜索、总结、分类建议、生成 Task 草稿、回答上下文问题。

**AI 不可以（静默）**：
- 移动文件、删除文件、批量修改文件
- 批量创建 Task（超过 1 条需用户逐个确认）
- 覆盖或改写 Markdown 内容
- 修改 Project / Task / 关联关系

**所有 AI 触发的写操作，固定四步**：

```
AI Suggests
   ↓
Preview（展示将要执行的全部变更：目标、路径、条数）
   ↓
User Confirm（明确的确认按钮，非默认勾选）
   ↓
Execute（走与用户操作相同的 W 级确认与 audit_log）
```

- 这条规则与模型无关：无论接什么模型（OpenAI 兼容、本地模型、未来任何 Provider），约束在应用层强制执行，不依赖模型自律。
- 实现落点：AI 服务的输出类型只有 `Suggestion`（含 action 描述与影响清单），**没有直接执行写操作的能力**；执行必须由用户操作触发。
- 与 data-model.md「删除语义架构级规则」一致：任何自动化不得触发物理文件删除。

**硬规则（评审批准升级）**：
- **AI 不获得高于普通 UI 操作的权限**：AI 能做的事，普通 UI 操作必须同样能做；AI 不能触达 UI 没有的能力。
- 创建 Task / Tag 等数据写入必须提供 **Undo**。
- 移动、重命名、删除、覆盖真实文件，必须显示**精确 From / To 或具体变更清单**，由用户明确确认（非默认勾选）。
- 禁止 AI 静默执行批量或破坏性文件操作。
- 任何违反上述规则的自动化行为视为产品缺陷（P0），无条件修复。

---

## 11. 风险清单

| 风险 | 等级 | 缓解 |
|------|------|------|
| fs.watch 在 Windows 上的可靠性（网络盘、大量文件） | 中 | 事件聚合 + 定时增量兜底扫描；索引幂等（mtime+size 比对） |
| better-sqlite3 与 Electron ABI 匹配 | 低 | 构建脚本固化 @electron/rebuild，CI 验证 |
| 大型目录首扫卡顿 | 中 | worker 线程 + 分批提交事务 + 可取消 |
| 文件被外部工具改名/移动导致引用失效 | 中 | missing 标记 + 重定位入口，不崩溃 |
| 中文 FTS5 搜索体验 | 低 | 文件名主场景精确匹配足够；Phase 6 再评估 |
| 用户误操作批量移动 | 高 | 全部写操作二次确认 + 操作日志（DB 内 audit 表） |
| 分发体积 | 低 | 个人工具可接受；可后续评估 asar + 压缩 |

---

## 12. 下一步（Phase 1 入口）

确认本架构后，Phase 1 施工目标：
1. electron-vite 项目骨架 + 三进程结构 + 安全配置
2. 三栏布局 App Shell（Dock / Sidebar / Workspace / Context Panel）+ 路由骨架
3. Design System token 落地（design-system.md 的实现）
4. 验证项：`npm run dev` 启动、窗口无边框玻璃效果、三栏切换正常、Ctrl+K 空实现弹窗
