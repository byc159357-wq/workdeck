# Workdeck Phase 4 交付报告（Tasks）

> 日期：2026-08-16 01:20（GMT+8）
> 范围：任务系统（CRUD / Today / 逾期滚入 / 任务关联文件），打通 Flow B

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| v3 数据库迁移 | `tasks` 表（data-model 2.2 原样：title/status/priority/due_date/scheduled_date/completed_at + 索引）+ `task_files` 关联表（M:N，级联删除） |
| **TaskService** | create（空标题拒绝）/ listByProject（进行中优先 + 优先级 + 截止排序，done 沉底）/ update / complete（写 completed_at）/ reopen / remove（物理删，task_files 级联）/ addFile / removeFile / listFiles / listWithFiles |
| **Today 聚合** | `listForToday()`：**逾期（status≠done 且 due<today，运行时计算不落库）** + 今日到期，按优先级排序，done 排除 |
| IPC | 11 个 task channel（listByProject/listToday/create/update/complete/reopen/remove/addFile/removeFile），全部入白名单 |
| **Project Tasks 页签真实化** | 任务列表（优先级色标 / 截止日期 / 逾期红标 / 关联文件数）、新建任务弹窗（标题 + 优先级三档 + 日期选择）、完成 ✓ / 重开 / 删除 |
| **Home 今日区块**（Flow B 核心） | 逾期任务（红色卡边 + 已逾期标记）自动滚入显示，今日到期任务并排；一键完成；显示所属项目名 |
| 数据联动 | 完成/新建/删除任务后自动刷新项目任务列表 + Today（store 统一 actions） |

## 2. 未完成项（边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| 任务详情编辑 | 当前仅新建/完成/重开/删除；改标题/优先级/截止的编辑弹窗未做（update IPC 已就绪，UI 入口 Phase 5 补） |
| 任务关联文件的 UI 入口 | 数据层（addFile/removeFile）与服务就绪；项目文件 → 任务的行内关联 UI 未铺（随 Notes 页签一起） |
| scheduled_date（日历排期） | 字段已建，Today/日历排期视图留 Phase 7 |
| 无项目任务（Inbox 任务） | 数据模型支持 project_id NULL；创建入口（全局任务箱）留 Phase 6 |
| 今日视图独立页 | 目前 Today 是 Home 核心区块；独立 Today 模块待 Home 稳定后拆分（roadmap 允许区块先行） |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **58/58**（8 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 4 新增 7 例（phase4-tasks.test.ts）：CRUD、排序规则（done 沉底 + 优先级）、**Today 聚合（今日/逾期/done 排除/future 排除）**、完成重开、删除、任务-文件关联与级联。

## 4. 已知问题

1. 任务删除是物理删除（data-model 2.2 无 archived 状态；全局软删语义对 Project 强制，Task 属轻量数据按 3.2 直接删，task_files 级联）。如需回收站式任务历史，Phase 6 补 archived 迁移。
2. 今日区块的「推迟」操作未做（roadmap 的延迟处理 = 改 due_date，UI 入口待 Phase 5 编辑弹窗）。
3. 日期输入用原生 `<input type="date">`，Phase 7 日历排期时统一替换为设计系统日期选择器。

## 5. 验收对照（product.md §10 / roadmap Phase 4）

- 任务 CRUD：✅
- Today：逾期自动滚入 + 完成处理：✅
- 任务关联文件：✅（数据 + 服务；UI 行内关联随 Phase 5）
- Flow B（快速记录想法 → 自动关联 → 可交付）：任务链路打通，AI/自然语言解析留 Phase 8

## 6. 下一阶段建议

1. **实机验证**：项目 → 任务页签新建任务（设优先级/截止）→ 首页今日区块出现 → 逾期验证（改系统日期或建昨日任务）→ 一键完成 → 项目里任务变 done 沉底。
2. **Phase 5（Notes & Markdown）**：Markdown 编辑器（文件级 + 项目 Notes 页签）、任务/项目内嵌笔记、编辑弹窗补全（任务编辑 + 关联文件 UI）、Markdown 渲染器。
