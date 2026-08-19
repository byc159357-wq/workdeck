# Workdeck 开发路线图（Phase 0 修订版 0.2）

> 版本：0.2（按评审意见修订：Phase 1 改为 Vertical Slice，先打通心脏再长血肉）
> 施工原则：每个 Phase 先实现、再运行、检查错误、修复，最后报告具体改了什么。不留 mock 数据、不留不可运行代码。

---

## 0. 总览

```
Phase 1  Core Slice    App Shell + SQLite + Project + FileReference + Persistence
Phase 2  Workspace UI  Home / Today / Project / Context Panel
Phase 3  File System   Inbox / Watcher / Library / Thumbnail / Missing
Phase 4  Tasks         Task / Today / Project Tasks
Phase 5  Markdown      真实 .md + 编辑器 + Project Note
Phase 6  Search        FTS5 + Ctrl+K
Phase 7  Calendar      Local Event + ICS
Phase 8  AI            Current Document / Current Project / Permission
Phase 9+ 打磨          按需，每次只加一项
```

**为什么先做 Core Slice 而不是先画 UI**：先画完界面再接 Windows 文件系统，容易在最后发现架构不适配而推倒重来。Vertical Slice 在第一个 Phase 就把「文件引用 + 持久化」这条最危险的链路打通，先验证架构地基，再逐层长血肉。

每个 Phase 出口都过一遍 Golden Flow 测试（product.md 第 7 节）：有没有让三条路径至少一条变得更好。

---

## 1. Phase 1：Core Slice（Vertical Slice）

**目标**：跑通产品心脏。一条完整路径：

```
启动 Workdeck
  → 创建 Project
  → 选择电脑里的一个文件
  → Add Reference（文件原地不动）
  → Project 显示文件引用
  → 关闭软件
  → 重新打开
  → Project 与 File 仍然存在
  → Open / Reveal in Explorer 正常
```

**交付物**：
- electron-vite 骨架（main / preload / renderer）+ 安全配置（contextIsolation / sandbox / 白名单 IPC，architecture.md 2.1）
- better-sqlite3 + WAL + 迁移机制（data-model.md 表 2.1 / 2.2 / 2.3 / 2.4）
- Project CRUD（软删除）+ FileReference 引用（project_files 关联）
- 最小 IPC：project:create / project:list / file:addReference / file:open / file:reveal
- 最小 UI：AppShell 壳 + Projects 列表 + 单项目视图（文件引用区）+ 文件选择对话框（主进程 dialog）
- 无边框玻璃窗口 + 壁纸层（design-system.md 最小子集）
- 防破坏底线：Add Reference 只写库不碰文件；file:open 走 shell.openPath

**验证**（自动/半自动）：
- `npm run dev` 启动无报错
- 端到端手工流：上面 9 步全过（含重启恢复）
- 断言脚本：Add Reference 前后原文件哈希不变
- `npm run typecheck` 通过

**出口标准**：文件引用 + 持久化链路打通，这是整个项目的地基验证。运行确认后进 Phase 2。

---

## 2. Phase 2：Workspace UI

**目标**：把壳变成可用的工作空间。

**交付物**：
- 三栏布局完整化（Dock / Sidebar / Workspace / Context Panel，折叠规则生效）
- Home：Today 摘要 + Active Projects + Recent Files + Continue Working + Inbox 占位
- Today：今天任务（Phase 4 前先显示项目截止信息占位）
- Project 详情页：Overview / Tasks / Files / Notes / Timeline 页签（未实现页签给空态）
- Context Panel 规则表落地（选中项目 / 文件时变化，统一 Selected State）
- design-system.md 全量落码：tokens.css、glass.css、基础组件、Density 三档、全状态规范
- Command Palette 空壳（Ctrl+K 弹出，Phase 6 接搜索）

**验证**：
- 窗口缩放 100 / 125 / 150 / 175% 四档截图比对（design-system.md 6.8）
- Density 三档切换正常；Library / Calendar 强制 Compact 生效
- `npm run typecheck` 通过

**出口标准**：壳完整、交互可用、视觉符合设计系统。确认后进 Phase 3。

---

## 3. Phase 3：File System（Inbox / Watcher / Library / Missing）

**目标**：文件系统能力上线。**重点验证：绝不破坏文件。**

**交付物**：
- file-index.ts（Initial Scan + Rescan Folder）与 file-watch.ts（Watcher 增量）两个独立服务（architecture.md 第 6 节）
- 监控目录：Desktop / Downloads / Screenshots + 自定义
- Desktop Inbox：新文件识别、类型分组、Add to Project / Add Tag / Open / Reveal / Copy Path
- Move to Project Folder：二次确认弹窗 + audit_log（W 级）
- Library：Grid/List、类型过滤、排序、LIKE 搜索（FTS5 在 Phase 6）
- Missing / relocated 状态机 + 重定位引导 + file_identity 惰性识别（data-model.md 4.2 / 4.3）
- 缩略图：图片类生成（cache 目录可重建），非图片用类型图标

**验证（关键）**：
- `npm run test`：path 规范化、分类器、增量比对、missing 检测单测 PASS
- 桌面文件 Add to Project 前后哈希不变（断言脚本）
- 移动文件 → Missing → 重定位 → 恢复 available 且关联不丢
- 删除项目 → 物理文件完好；Remove from Project → 关联删除但索引在（data-model.md 3.0 四层语义逐项验证）
- 红线复查：代码中不存在递归删除 / 批量移动 / 通配符写操作

**出口标准**：文件能力完整、破坏性操作零事故。确认后进 Phase 4。

---

## 4. Phase 4：Tasks

**目标**：任务系统上线，Today 真正可工作（Flow B 打通）。

**交付物**：
- task 服务 + IPC：CRUD、状态 Todo/Doing/Done、优先级、Due/Scheduled
- 任务关联：Project / File / Note / Calendar Event（关联入口在 Context Panel）
- Today：今天任务 + 逾期自动滚入 + 一键处理
- Project Tasks 页签
- 任务与文件关联入口（任务行 → 添加关联文件）

**验证**：
- `npm run test`：Task CRUD 与逾期判定单测 PASS
- Flow B 手工走通：Today → 点任务 → 看到关联文件与截止
- 关开重开数据在

**出口标准**：任务闭环，Flow B 打通。确认后进 Phase 5。

---

## 5. Phase 5：Markdown

**目标**：真实 `.md` 编辑 + 大纲 + 反向链接（File First 与 Open Format 的兑现）。

**交付物**：
- CodeMirror 6 编辑器（Markdown 模式 + design token 主题）
- md 服务：读真实文件、front matter 解析、标题树、Wiki 链接（正文永不入库，data-model.md Source of Truth）
- Notes 视图：项目内创建 / 打开 / Reveal in Explorer
- 反向链接（Context Panel）
- 外部编辑检测（content_hash）

**验证**：
- `npm run test`：front matter / 大纲 / backlink 单测 PASS
- 创建 `.md` → VS Code 打开格式正常（验收 #7）
- Flow C 前半段可用（AI 在 Phase 8）

**出口标准**：Markdown 闭环。确认后进 Phase 6。

---

## 6. Phase 6：Search（FTS5 + Ctrl+K）

**目标**：本地全文搜索 + 命令面板（普通搜索 ≠ AI 搜索，architecture.md 8.1 / 8.2）。

**交付物**：
- FTS5 虚拟表 + 触发器（files / projects / tasks / notes）
- Command Palette：分组结果、键盘导航、加权排序（≤100ms）
- Library 搜索升级 FTS
- 中文体验评估（文件名主场景；不足则评估 trigram，不引重依赖）

**验证**：
- `npm run test`：FTS 查询与排序单测 PASS
- 输入 `logo` 返回 4 组结果；断网可用（验收 #2）
- Ctrl+K 全程无 AI 依赖

**出口标准**：离线搜索可用。确认后进 Phase 7。

---

## 7. Phase 7：Calendar

**目标**：本地日历 + ICS 互通。

**交付物**：
- Month / Week / Agenda 三视图（Compact 密度）
- 事件 CRUD + 关联 Project + 全天标记
- 任务 due / scheduled 在日历中呈现
- ICS 导出 / 导入
- 后续 bonus：任务拖入日历生成 Time Block

**验证**：
- `npm run test`：ICS 往返单测 PASS
- `.ics` 导入外部日历成功（验收 #9）

**出口标准**：日历完整可用。确认后进 Phase 8。

---

## 8. Phase 8：AI

**目标**：两级 AI + 权限 + ADR-006 硬约束落地（Flow C 打通）。

**交付物**：
- AI 服务（OpenAI 兼容）：baseUrl / key / model
- Project AI（项目任务 + Markdown + metadata + 用户选择文件）与 Global AI（显式授权）
- 权限：Current Document / Current Project / Entire Workspace，默认 project
- **ADR-006 落地**：AI 输出只有 Suggestion（含影响清单），执行必须 Preview → User Confirm → Execute，走 W 级确认与 audit_log
- API Key 用 safeStorage（DPAPI）
- 回答附「本次使用的上下文清单」

**验证**：
- 权限边界测试：Project AI 无法访问其他项目
- 无 AI 配置时功能完整（验收 #11）
- AI 写操作必须出现 Preview + Confirm，无法静默执行（自动化测试断言）

**出口标准**：AI 受控可用，Flow C 打通。之后进入打磨期。

---

## 9. Phase 9+：打磨（按需，每次只加一项）

1. Focus Workspace（专注模式 + 快速启动：Explorer / PS / Figma / VS Code / 浏览器 / 自定义程序）
2. Smart Collection 编辑 UI（规则构建器）
3. Project 导出完善（JSON + Markdown 双格式，验收 #8）
4. 浅色主题
5. 全量数据导出 / 导入迁移
6. 自动备份（保留最近 N 份）
7. 缩略图缓存完善

每项实施前先过 Golden Flow 测试与 Non-goals 对照表（product.md 7 / 9 节）。

---

## 10. 里程碑与验收对照

| 里程碑 | 关联 Phase | 验收标准（product.md §10） |
|--------|-----------|--------------------------|
| M1 心脏跳动 | P1 | #1 关开数据在、#4 Reveal in Explorer |
| M2 工作空间 | P2 | 三栏 / 密度 / 缩放验收 |
| M3 文件安全 | P3 | #3 #5 #6 #10 文件安全四项 |
| M4 任务闭环 | P4 | Flow B |
| M5 文档闭环 | P5 | #7 Markdown 互通 |
| M6 搜索可用 | P6 | #2 断网可用 |
| M7 日历互通 | P7 | #9 ICS |
| M8 AI 受控 | P8 | #11 无 AI 完整可用、ADR-006 |
| M9 日常化 | P9+ | #8 导出互通 + 整体体验 |

---

## 11. 施工约束（每次 Phase 交付时对照）

1. 每个 Phase 结束报告格式：**修改文件清单 / 编译与运行方法 / 验证命令与结果 / 下一步计划**。
2. 不留 mock 数据：示例数据只在「首次体验」时注入，且带「清空示例」入口。
3. 数据向后兼容：新增表 / 列走迁移，不破坏已有数据。
4. 破坏性操作零事故：Phase 3 的红线复查每个 Phase 都复跑一次。
5. 每次迭代只加一个模块或一处样式，维持可运行状态。
6. 每个 Phase 出口先过 Golden Flow 测试与 Non-goals 对照。

---

## 12. Phase 0 出口

本路线图（0.2）+ 其余 4 份文档（0.2 修订版）经少爷确认后进入 Phase 1。确认动作：批复 product.md §13 的待确认决策，尤其是 ADR-001 技术栈决策。
