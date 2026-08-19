# Workdeck Phase 8 交付报告（AI 助手）— MVP 收官

> 日期：2026-08-16 12:10（GMT+8）
> 范围：自然语言意图解析 / 两级上下文 / Suggest→Confirm 写约束 / 反向链接面板
> **里程碑：roadmap Phase 0–8 全部完成，MVP（0.2）收官**

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **ai.service（规则式意图解析）** | 中文自然语言 → 结构化意图：create_task / create_event / create_note / move_file / summarize / search；置信度排序；**相对日期解析**（今天/明天/后天/周X/显式日期）；自然语言任务兜底（"明天交报告"→ 任务"交报告"截止明天）；纯规则、离线可用、纯函数可单测 |
| **Suggest→Confirm 写约束**（产品 §8 硬规则） | 写操作（创建任务/事件/笔记、归入项目）**永不直接执行**：AI 页先出解析卡片 → 「预览并确认…」→ ConfirmModal 展示动作/参数明细 → 用户确认才调 IPC；**全程无删除文件的写路径** |
| 读操作直接执行 | search → 自动打开 Ctrl+K 并预填关键词；summarize → 实时生成项目概览（任务/逾期/笔记/文件统计） |
| **两级上下文** | 当前项目（store.currentProjectId）+ 当前文档（新增 currentNoteId，笔记打开/切换/关闭自动同步）在 AI 页展示 |
| **反向链接面板** | note_links 反查：NoteService.backlinks；笔记详情底部显示「被 N 篇笔记引用」列表，点击跳转 |
| provider 抽象 | parseIntent 纯函数 + IPC ai:parse；未来接 LLM 后端只换 provider，确认流程不动 |

## 2. 未完成项（AI 深化，随真实需求推进）

| 项 | 说明 |
|----|------|
| LLM 后端接入 | 规则引擎是本地优先 MVP；接大模型需 API key 配置 + 网络，且要过 Suggest→Confirm 与数据隐私评审，单独排期 |
| 意图覆盖扩展 | 当前 6 类意图；多轮对话、复杂条件（"把 X 和 Y 归档"）待 LLM 化时统一处理 |
| 项目级 AI 摘要持久化 | summarize 当前即时生成展示，不落库 |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **95/95**（12 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 8 新增 11 例（phase8-ai.test.ts）：显式/自然语言任务解析、相对与显式日期、事件/笔记/移动/总结、搜索兜底、空输入、**backlinks 反向查询**。

## 4. 已知问题

1. 规则解析对"动词 + 日期"自然语言有 70% 置信度兜底，可能误判搜索词为任务（界面会展示解析结果与置信度，用户可取消）。
2. "移动"动作当前实现为**归入项目（addReference）不移动物理文件**——物理 Move 需要项目文件夹概念，暂以安全近似替代（UI 明示）。
3. AI 上下文里的"当前文档"依赖在项目 Notes 页签打开笔记；Home/Library 打开的文档暂不计入（Phase 8 范围可接受）。

## 5. MVP（0.2）总览 — roadmap Phase 0-8 全绿

| Phase | 内容 | 测试 |
|-------|------|------|
| 0 | 文档冻结（product/data-model/design-system） | ✅ |
| 1 | Vertical Slice（项目 + 文件引用 + 持久化） | ✅ |
| 2 | Workspace UI（三栏/Density/Home/页签） | ✅ |
| 3 | File System（索引/Watcher/Inbox/Library/重定位/Move+审计） | ✅ |
| 4 | Tasks（CRUD/Today 逾期滚入/关联文件） | ✅ |
| 5 | Notes & Markdown（编辑/预览/外部修改检测） | ✅ |
| 6 | Command Palette & Search（FTS5 trigram 中文搜索/Wiki 双链/兜底重扫） | ✅ |
| 7 | Calendar（三视图/ICS 导入导出/任务排期） | ✅ |
| 8 | AI（意图解析/Suggest→Confirm/反向链接） | ✅ |

**累计**：12 个测试文件 95 个用例全绿；v6 schema（12 张表 + FTS5）；生产代码零删除操作；所有写操作过确认 + audit_log。

## 6. 下一阶段建议

1. **全量实机验收**：按 product.md §10 验收清单走一遍 8 个 Phase 的实机流（尤其：真实桌面监控 → Inbox → 重定位；ICS 与 Google 日历互通；AI 写操作确认流）。
2. 后续路线选择：**LLM 增强**（AI 真后端）/ **打包发布**（electron-builder + 自动更新）/ **视觉打磨**（壁纸层、玻璃 blur、动画）三选一排期。
