# Workdeck Phase 5 交付报告（Notes & Markdown）

> 日期：2026-08-16 11:30（GMT+8）
> 范围：Markdown 笔记（文件级引用 + 编辑写回 + 外部修改检测）、零依赖 Markdown 渲染器、任务编辑补全

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| v4 数据库迁移 | `notes` 表 + `note_links` 表（data-model 2.5 原样：path UNIQUE / title 缓存 / content_hash / outline_json / project_id ON DELETE SET NULL） |
| **NoteService** | add（仅 .md，不碰文件）、listByProject、**getWithContent（读真实文件 + content_hash 检测外部编辑 + 自动刷新缓存）**、save（W 级写回 + audit_log）、remove（只删引用，.md 文件永不动） |
| **标题提取** | front matter `title:` → 首行 H1 → 文件名 三级回退（extractTitle） |
| **零依赖 Markdown 渲染器** | `lib/markdown.ts`：先转义后渲染（**源 HTML 永不进 DOM**）；支持标题/粗斜体/删除线/行内代码/围栏代码块/单层列表/引用/分隔线/链接 |
| **Project Notes 页签真实化** | 左列表右编辑器双栏：添加已有 .md（文件选择器）/ 新建（保存对话框 + 自动建文件）；编辑 ↔ 预览切换；未保存标记；外部修改红标（自动刷新缓存）；右键移除引用（确认，文件不动） |
| **任务编辑补全** | EditTaskModal：改标题 / 优先级 / 截止日期 + **关联文件勾选**（与项目文件差量 add/remove）；TaskRow 加编辑按钮 |
| 样式 | markdown-body 渲染样式（标题/列表/代码块/引用/链接）落入 app.css |

## 2. 未完成项（边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| Wiki 双链 [[note]] | note_links 表已建，解析与反向链接 UI 留 Phase 6（与全局搜索一起） |
| outline_json 标题树缓存 | 字段已建；提取与大纲侧栏留 Phase 6 |
| 富文本/所见即所得 | 维持 Markdown 源码 + 预览双模式（符合产品定位） |
| 笔记移动/重定位 | Missing 检测与重定位链路后续接入（notes.path 与 files 表同源，Phase 6 索引联动） |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **68/68**（9 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 5 新增 9 例（phase5-notes.test.ts）：标题三级提取、非 .md 拒绝、项目关联、**外部编辑检测 + 缓存刷新**、save 写回 + audit、remove 不删文件、文件消失报错。

## 4. 已知问题

1. Markdown 渲染器是手写子集：不支持表格/嵌套列表/图片语法。够 Phase 5 用；若后续需要完整 GFM，评估引入 marked（白名单依赖）替换。
2. 预览不渲染图片（img 语法未实现），图片笔记留 Phase 6 缩略图体系一起处理。
3. 新建笔记默认内容为 `# 新笔记`，front matter 模板（tags/date 等）Phase 6 补。

## 5. 验收对照（product.md §10 / roadmap Phase 5）

- Markdown 编辑（文件级 + 项目 Notes 页签）：✅
- 外部修改（VS Code 编辑后）检测并刷新：✅（hash 单测覆盖）
- 写回真实文件：✅（save + audit）
- 任务编辑 + 关联文件：✅
- 删除笔记/任务均不触碰真实文件：✅

## 6. 下一阶段建议

1. **实机验证**：项目 → 笔记页签 → 新建/添加 .md → 写内容 → 保存 → 用 VS Code 改文件 → 回到 Workdeck 看到外部修改红标自动刷新 → 预览模式渲染。
2. **Phase 6（Command Palette & Search）**：FTS5 全文搜索（notes + files + tasks）、命令面板真搜索、Wiki 双链解析、定时兜底重扫（focus + 30min，Phase 3 遗留承诺）。
