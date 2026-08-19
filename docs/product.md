# Workdeck 产品需求文档（Phase 0）

> 版本：0.1（Phase 0 评审稿）
> 目标读者：决策确认用，非实现细节稿

---

## 1. 一句话定位

**Workdeck 是一个 Windows 本地优先的个人工作空间**，把「项目、任务、文件、Markdown、日历、AI 上下文」放进同一个三栏界面里。文件永远留在电脑原位置，Workdeck 只建立索引与引用，不导入、不复制、不挪动。

它不是网页 Dashboard，不是 Todo App，而是给「设计师 + AI 重度用户」的日常操作系统入口。

---

## 2. 问题背景

用户的电脑里每天产生并堆积：

- 项目文件夹（多项目并行）
- 设计源文件：PSD / AI / Figma 导出物
- 位图素材：PNG / JPG / WebP
- AI 生成图片（ComfyUI 等输出目录）
- 截图、下载文件、项目素材
- Markdown 文档、PDF

结果：**桌面、Downloads、项目文件夹互相纠缠，文件散落在各处，信息和文件的关系断裂**。工具越多，上下文越碎：任务在 A 软件里，文件在 B 目录里，笔记在 C 文档里，AI 对话在 D 网站里。每个项目都要靠记忆把五样东西拼起来。

Workdeck 的答案：**以 Project 为锚点，把散落的信息重新聚合，但绝不把用户从原有文件系统里"绑架"出来。**

---

## 3. 目标用户

| 维度 | 画像 |
|------|------|
| 人群 | 设计师、AI 重度创作者、副业多项目并行者 |
| 场景 | 每天在多个软件（PS / Figma / VS Code / ComfyUI / 浏览器）之间切换 |
| 痛点 | 文件散落、任务无归属、项目上下文碎片化、桌面混乱 |
| 行为 | 接受键盘驱动（快捷键），愿意为"本地优先"付出一次性配置成本 |
| 反画像 | 需要多人协作、需要移动端实时同步、需要云端全家桶的用户（本产品不做） |

---

## 4. 五大核心原则

这五条是产品的宪法，任何功能决策冲突时以这五条为准。

### 4.1 Local First（本地优先）

**定义**：基础功能完全离线可用。

**落地规则**：
- 断网状态下：打开软件、查看项目、管理任务、搜索已索引文件、编辑 Markdown、使用 Library，全部可用。
- SQLite 数据库、索引、设置全部存本地。
- AI 是唯一可能依赖网络的能力，且必须是可选的（见 4.5）。
- 软件不得在启动或操作时强制要求网络握手。

**验收**：断网 + 首次冷启动后，上面列出的功能逐项可用。

### 4.2 File First（文件优先）

**定义**：用户的文件继续存在于 Windows 原目录，Workdeck 不拥有、不复制、不迁移文件本体。

**落地规则**：
- 数据库只存：路径引用、元数据（名称/类型/大小/修改时间）、标签、关联关系。
- 「把文件加入项目」的默认行为是**创建 Reference**，文件原地不动。
- 所有对真实文件系统的写操作（移动、重命名、删除、覆盖、批量操作）**必须二次确认**，且默认不提供一键"整理桌面"式批量行为。
- 用户卸载 Workdeck 后：自己的文件、文件夹、Markdown 全部原样存在，一个都不会少。

**验收**：将一个桌面文件加入 Project 后，检查原路径文件未变；卸载软件后文件完整。

### 4.3 Open Format（开放格式）

**定义**：所有内容格式是开放的、可被其他工具读写的。

**落地规则**：
- Markdown：真实 `.md` 文件，标准语法，VS Code / Obsidian 可直接打开编辑。
- 日历：可导出 `.ics`，可被 Outlook / Google Calendar 导入。
- 任务与项目：可导出标准 JSON + Markdown。
- 数据库本身可备份、可迁移。

**验收**：用 Workdeck 创建的 `.md` 文件能被 VS Code 正常打开且格式无损；导出 `.ics` 能被外部日历导入。

### 4.4 Context First（上下文优先）

**定义**：核心价值不是"功能多"，而是**把属于同一个项目的所有东西聚合在一起**。

**落地规则**：
- Project 是系统一等公民（见第 6 节），聚合：任务、文件、Notes、日历、AI 上下文。
- 右侧 Context Panel 随当前内容变化，永远展示"这个东西和什么有关"。
- 一个文件可属于多个 Project（多对多），不强制物理归属。

**验收**：打开一个 Project，能看到其全部任务、关联文件、Notes、日程活动；打开一个文件，能看到它属于哪些项目、关联哪些任务。

### 4.5 AI Optional（AI 可选）

**定义**：AI 是增强功能，不是基础功能依赖。

**落地规则**：
- 没有配置任何 AI 的情况下，软件 100% 功能完整。
- AI 仅两种模式：Global AI（询问整个工作区）与 Project AI（仅限当前项目授权内容）。
- AI 权限必须在 UI 中清晰展示，默认不给 Entire Workspace 权限。
- AI 不参与任何数据写入，只读取上下文并回答。

**验收**：不配置 AI Key 时全部非 AI 功能可用；AI 的回答范围严格受权限限制。

---

## 5. 信息架构

### 5.1 主导航

```
Home         今日总览（我应该现在做什么）
Today        今天任务 + 逾期 + 今日日历
Projects     项目列表 / 单个项目工作区
Library      本地文件库（统一浏览 + 过滤）
Calendar     月 / 周 / 议程
AI           AI 对话入口（Global / Project 两级）
Settings     设置
```

辅助层（不是主导航）：
- **Desktop Inbox**：作为 Home 的一个核心区块 + 独立可访问视图
- **Command Palette**：Ctrl+K 全局命令入口，不占导航位
- **Smart Collections**：Library 内的查询视图，不占主导航

### 5.2 三栏布局

```
┌─────┬─────────┬──────────────────────┬──────────────┐
│ Dock │ 模块列表 │      主工作区          │ Context Panel│
│ 44px │ 220px   │      自适应           │ 300px        │
└─────┴─────────┴──────────────────────┴──────────────┘
```

| 栏 | 内容 | 行为 |
|----|------|------|
| App Dock | 主导航图标（Home / Today / Projects / Library / Calendar / AI / Settings） | 固定常驻，半透明玻璃，hover 高亮 |
| 模块列表 | 随当前模块变化：Projects 下列出项目；Library 下列出智能集合与标签 | 可折叠（窄窗口自动隐藏） |
| 主工作区 | 当前模块的主体内容 | 自适应宽度 |
| Context Panel | 随当前选中对象变化（见 5.3） | 可折叠，窄屏自动收起 |

### 5.3 Context Panel 规则表

| 当前对象 | Context Panel 显示内容 |
|---------|------------------------|
| 项目 | 项目状态、进度、任务数、关联文件、Notes、最近活动、AI（Project AI 入口） |
| 文件 | 完整路径、类型、大小、修改时间、所属项目、关联任务、标签、操作（Open / Reveal in Explorer / Copy Path） |
| Markdown | 大纲（标题树）、反向链接、所属项目、AI（当前文档上下文） |
| 任务 | Deadline、所属项目、关联文件、Notes、子任务 |

---

## 6. 核心对象：Project

Project 是整个系统最重要的对象，也是 Context First 的载体。

**关键特性**：
- Project **不强制拥有物理文件夹**，可引用电脑任何位置的文件。
- 一个 Project 可关联：多个任务、多个文件（引用）、多个 Notes、多个日历事件、多个标签。
- 项目页面包含 7 个页签：Overview / Tasks / Files / Notes / Timeline / AI / Focus。

**Overview 页签内容**：
- 项目名称、描述、状态、Deadline
- Next Actions（下一步行动，取未完成且优先级的任务）
- 最近文件、最近 Notes、日历活动
- 项目健康度：逾期任务数、本周完成数

**Focus 模式**（第十四节扩展，Phase 8 做）：
- 进入后隐藏 Dock 与导航，只显示：当前项目 Next Tasks、相关文件、相关 Notes、快速启动（Explorer 文件夹 / Photoshop / Figma / VS Code / 浏览器 / 自定义程序）。
- 目标：把"进入这个项目该干什么"压缩到一次点击。

---

## 7. Golden Flow（三条核心路径）

三条路径是产品的骨架，比任何功能清单都重要。之后每开发一个功能，先问：它有没有让这三条路径中的至少一条变得更好？没有，MVP 大概率不需要它。

**Flow A：桌面文件 → 项目**

```
Desktop 出现 concept.png
  → Workdeck Inbox 发现它
  → Add to Project
  → 文件原位置不变（只创建引用，见 data-model.md）
  → Project Files 出现引用
  → 双击用默认程序打开
```

**Flow B：项目 → 今天工作**

```
打开 Workdeck → Today
  → 看见 Project A 的任务
  → 点击任务
  → 看到相关 Markdown + PSD + Deadline（Context Panel）
  → 开始工作
```

**Flow C：Markdown → AI → Task**

```
打开项目中的 research.md
  → 右侧 AI 读取当前文档（权限：Current Document，见 ADR-006）
  → 「帮我整理成下一步任务」
  → AI 给出 Task 草稿（Suggestion）
  → 用户确认
  → 创建 Tasks
```

三条 flow 各锚定一条核心原则：Flow A 验证「File First + 引用模型」，Flow B 验证「Context First + Today」，Flow C 验证「AI Optional + 权限 + 写操作确认」。

## 8. 模块规格（MVP 范围）

### 7.1 Home（今日总览）

定位：不回答"我的数据有多少"，回答**"我现在应该做什么"**。

| 区块 | 内容 |
|------|------|
| Today | 今天的任务（Today 模块的精简版） |
| Calendar | 今天的事件（当日时间线） |
| Active Projects | 最近活跃项目（按最近更新时间排序，显示每个项目 Next Action） |
| Recent Files | 最近访问文件（时间倒序，点击打开） |
| Inbox | Desktop / Downloads 新出现未整理的内容（去重、只显示新项） |
| Continue Working | 继续上一次工作（最近打开的 Project / 文件 / Note） |

### 7.2 Today

集中显示：今天任务、逾期任务、今日日历、即将截止项目、最近工作项目。

任务模型：
- 状态：Todo / Doing / Done
- 优先级：Low / Medium / High
- 任务可关联：Project、File、Markdown、Calendar Event

**逾期任务红色标注 + 一键处理按钮**（标记完成 / 推迟到今天 / 改期）。昨天没做完的自动滚到今天，不凭空消失。

### 7.3 Projects

项目列表页 + 项目详情页（7 个页签，见第 6 节）。

项目字段：名称、描述、状态（Active / Paused / Archived / Completed）、Deadline、颜色标记、创建/更新时间。

项目列表支持：按状态过滤、按最近活动排序、搜索。

### 7.4 Desktop Inbox（核心特色）

**允许用户选择监控目录**：Desktop、Downloads、Screenshots（截图目录）、自定义目录（可多选）。

**索引行为**：
- 只读扫描监控目录，识别新出现的文件。
- 按类型分组展示：图片 / 截图 / PSD / AI / PDF / Markdown / ZIP / 视频 / 其他。
- 已处理过的文件标记为"已整理"，不再出现在新内容区。

**每个文件的可用操作**：
- Add to Project（选择或新建 Project，创建引用，文件不动）
- Add Tag
- Open
- Reveal in Explorer
- Copy Path
- Move to Project Folder（**必须明确确认**，默认不提供；二次确认弹窗写明目标路径）

**红线**：禁止应用未经用户允许自动整理真实文件。Inbox 永远只做"展示 + 用户主动操作"。

### 7.5 Library（本地文件库）

统一的本地文件浏览：
- 视图：Grid（缩略图）/ List（表格行）
- 展示：缩略图、文件名、类型、路径、修改时间、所属项目、标签
- 过滤：Image / Design / Document / Video / Markdown / AI Generated / Screenshot / Recent
- 排序：修改时间、名称、大小
- 搜索：文件名模糊搜索（FTS 见架构文档）
- 已删除/移动的文件显示 **Missing** 状态（红色标记，不崩溃）

### 7.6 Smart Collection（智能集合）

定义：**不改变真实文件目录的查询视图**。

规则示例：
- `extension = psd AND modified < 7 days`
- `path contains "ComfyUI"`
- `type = screenshot AND modified < 30 days`

Smart Collection 只是规则集合（存于数据库），执行时实时查询索引。**永不移动文件。**

### 7.7 Markdown

内置 Markdown 编辑器，**文档必须是真实 `.md` 文件**。

支持语法：标题、粗斜体、列表、复选框（`- [ ]`）、代码块、图片、文件链接、Wiki 链接（`[[note]]`）、Front Matter（YAML）。

功能：
- 创建 Markdown（选择保存位置，或从项目内创建）
- 打开已有 Markdown
- Reveal in Explorer
- 反向链接：统计其他文档中引用本文的链接，显示在 Context Panel

技术约束：编辑器选型见架构文档（CodeMirror 6），**不创建封闭文档格式**，存储即原样 `.md` 文本。

### 7.8 Calendar

MVP 视图：Month / Week / Agenda。
- Calendar Event 可关联 Project。
- 任务可设置：Due Date（截止）、Scheduled Date（排期）。
- 支持导入 / 导出 `.ics`。
- 后续（非 MVP）：任务拖入日历生成 Time Block。

### 7.9 Command Palette（Ctrl+K）

全局搜索：Projects / Tasks / Files / Markdown / Commands。

示例：输入 `logo` 返回：
```
FILES      logo-final.ai
PROJECT    Brand Design
TASK       Export Logo
NOTE       logo-research.md
```

结果分组成组显示，Enter 打开。搜索基于 FTS5 + 文件名 + 项目名 + 任务名。

### 7.10 AI（两种模式）

- **Global AI**：询问整个工作区（显式授权后）。
- **Project AI**：仅使用当前 Project 中用户允许的内容：Tasks、Markdown 文件、文件 metadata、用户主动选择的文件。

权限设置（Settings 中）：
- Current Document（仅当前文档）
- Current Project（仅当前项目）
- Entire Workspace（整个工作区，**默认不勾选**）

UI 要求：AI 回答时显示"本次使用了哪些上下文"；权限变更立即生效。

### 7.11 Settings

- 监控目录管理（Desktop / Downloads / Screenshots / 自定义）
- 数据库备份 / 恢复（一键导出 db 文件，含 WAL checkpoint）
- 数据导出（全量 JSON）
- AI 配置（Provider、Key、默认权限）
- 外观（壁纸选择、主题、accent 色）
- 关于

---

## 9. 非目标（第一版明确不做）

以下内容第一版明确不做。之后任何「加个聪明功能」的提议先对照此表；新增内容必须先通过 Golden Flow 测试（第 7 节）。

- 云同步、账号体系、团队协作
- 邮件、CRM、聊天（IM）
- 浏览器、密码管理
- 财务
- 习惯打卡、音乐、天气
- 自动帮用户整理硬盘（自动归档 / 自动移动 / 一键整理桌面）
- 全电脑 AI 扫描（只索引用户显式选择的监控目录，绝不全盘扫描）
- 复杂 AI Agent、自动化工作流编排
- 浏览器通知 / 系统推送（靠"打开就看见"的 Today 置顶区等价提醒）
- 视频 / 大文件存储管理（只索引不管理）
- 管理后台（个人工具，用户即管理员，设置抽屉即可）

**红线**：AI 与任何自动化都不得主动移动、删除、批量修改真实文件；所有写操作只能由用户显式触发并确认（见 architecture.md ADR-006）。

---

## 10. 验收标准（可测清单）

对应第四节原则，逐条可验证：

| # | 验收项 | 验证方法 |
|---|--------|---------|
| 1 | 关闭重开后数据仍然存在 | 创建项目/任务 → 退出 → 重启 → 数据在 |
| 2 | 断网可用 | 断网 → 打开软件、查看项目、管理任务、搜索已索引文件、打开 Markdown、使用 Library |
| 3 | 桌面文件加入 Project 后原位置不变 | 加入前后对比文件路径与内容哈希 |
| 4 | Reveal in Explorer 定位文件 | 点击后在 Explorer 中高亮目标文件 |
| 5 | 原文件被手动移动后显示 Missing | 移动文件 → 刷新 → 条目变 Missing 状态，软件无异常 |
| 6 | 删除 Project 不删真实文件 | 删除项目 → 原文件完好 |
| 7 | Markdown 可被 VS Code / Obsidian 读取 | 用 Workdeck 创建/编辑 `.md` → 外部工具打开格式正常 |
| 8 | 导出标准 JSON + Markdown | 导出后检查格式可被其他工具解析 |
| 9 | 日历导出 `.ics` 可导入外部日历 | 导出 → 导入 Outlook / Google Calendar 成功 |
| 10 | 所有删除/覆盖/批量移动二次确认 | 逐一触发，确认弹窗出现且含目标路径说明 |
| 11 | 无 AI 配置时功能完整 | 全新环境不配置 AI → 全部非 AI 功能可用 |

---

## 11. 功能评审准则：每条路径是否更好

每个待开发功能必须回答：有没有让 Golden Flow A / B / C 中至少一条变得更好？

| 改进方向 | 示例 |
|---------|------|
| 更短：少一步 | Flow A：Inbox 里直接选目标 Project，不再先开项目再加文件 |
| 更可靠：少出错 | Flow B：任务关联文件失效时给 Missing 提示而不是空白 |
| 更可见：更容易发现下一步 | Flow C：AI 建议落成 Task 草稿时，Context Panel 直接给「创建任务」按钮 |

答不上来，或让某条路径变差的功能，不进 MVP。这是防止范围蔓延的闸门，也用于功能排期时的优先级仲裁。

---

## 12. 成功指标（软件自身）

- 冷启动 ≤ 3 秒（首屏可交互）
- 索引 5 万文件全量扫描 ≤ 30 秒，增量更新 ≤ 2 秒
- 命令面板搜索响应 ≤ 100ms
- 运行时内存 ≤ 300MB
- 索引过程中 UI 不卡顿（扫描在独立 worker）

---

## 13. 决策记录（Phase 0 已确认）

1. **技术栈（ADR-001）**：✅ 确认 Electron + React + TypeScript + SQLite；暂不迁移 Tauri；Renderer 禁直接访问 Node / 文件系统，typed IPC / preload 白名单。
2. **FileReference 状态机**：✅ 永久两态 available / missing；relocated 为过程 / 历史信息（previous_path / relocated_at / relocation_candidate_path）；身份识别惰性，禁止启动 / 首扫对大文件全量 hash（data-model.md 4.2 / 4.3）。
3. **信息密度**：✅ 全局默认 Default；Home / Project / Today / Markdown 默认 Default；Library / Calendar 默认 Compact 但允许用户切换（持久化）；Context Panel 偏 Compact（design-system.md 6.7）。
4. **AI 写操作约束**：✅ Suggest → Preview → Confirm → Execute 升级为硬规则；AI 权限不高于普通 UI；数据写入带 Undo；文件操作显示精确 From / To（architecture.md ADR-006）。

**遗留（后续 Phase 再定）**：Project 物理文件夹（Phase 9）、Inbox 自定义目录（Phase 3）、AI Provider 细节（Phase 8）。
