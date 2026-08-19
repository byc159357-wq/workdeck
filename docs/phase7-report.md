# Workdeck Phase 7 交付报告（Calendar）

> 日期：2026-08-16 11:55（GMT+8）
> 范围：日历（月/周/议程三视图）、事件 CRUD + 项目关联、任务排期入日历、ICS 导入导出

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| v6 数据库迁移 | `calendar_events` 表（data-model 2.6 原样：start_at/end_at/all_day/project_id + 区间与项目索引） |
| **CalendarService** | create（空标题/缺时间/end≤start 三重校验）/ update / remove / **listRange 区间重叠查询** / **listScheduledTasks（任务 scheduled_date 合并入日历，done 排除）** |
| **日历三视图** | 月（周一起始 6×7 网格，今天描边，事件按项目色块，任务黄标，点格子新建/点事件编辑）；周（7 天列表）；议程（未来 30 天按日期分组，事件 + 任务混合排序） |
| 事件弹窗 | 新建/编辑共用：标题、开始/结束（全天切换为日期选择）、**关联项目下拉**、删除按钮（编辑态） |
| **ICS 导入导出** | 手写 RFC 5545 子集（`services/ics.ts`）：导出走保存对话框 + audit_log；导入解析常见 ICS（Google 风格、折叠续行、全天 DATE 格式、转义处理）批量入库 + audit；**导出→导入往返一致（单测覆盖）** |
| 排期任务入口 | TaskInput 补 scheduledDate 字段（任务可在后续排期，自动出现在日历） |
| 导航 | 左/右箭头、今天按钮、月份/周步进切换 |

## 2. 未完成项（边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| 周视图时间轴（横向时刻格） | 当前周视图是 7 天事件列表；小时时间轴留视觉打磨 |
| 事件拖拽调整时间 | 未做（Phase 7 范围是 CRUD + 视图；拖拽后续补） |
| 重复事件（RRULE） | ICS 导出含 UID 但不含 RRULE；重复事件规则后续评估 |
| 时区处理 | 全按本地时间处理（无 TZID 映射）；多时区场景后续评估 |
| Density 模块默认 | 日历视觉已紧凑（小格子/微型字号），未强制切换全局 density（避免污染用户设置） |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **84/84**（11 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 7 新增 8 例（phase7-calendar.test.ts）：事件 CRUD、输入校验、**区间重叠查询**、更新、**任务排期合并**、**ICS 生成→解析往返一致**、特殊字符转义、外部 Google ICS 样例解析。

## 4. 已知问题

1. ICS 导入默认全按本地时间（忽略 TZID/Z 时区偏移换算），跨时区用户的绝对时间可能偏移数小时；当前浙江单时区使用无感。
2. 月视图事件块只显示当天开始的；跨天事件（如连续休假）只出现在开始日。Phase 7 范围可接受。
3. 事件创建后不自动提醒（无通知系统，Phase 8 AI/通知一起评估）。

## 5. 验收对照（roadmap Phase 7）

- 月/周/议程视图：✅
- 事件 CRUD + 项目关联：✅
- 任务 scheduled_date 入日历：✅（TaskInput.scheduledDate + 日历合并显示）
- ICS 导入导出：✅（往返单测 + 外部样例解析）

## 6. 下一阶段建议

1. **实机验证**：日历新建事件（关联项目看颜色块）→ 月/周/议程切换 → 给任务设排期看黄标 → 导出 ICS 到 Google 日历导入 → 导回验证。
2. **Phase 8（AI 助手）**：自然语言输入（Palette 命令动作接入）、Current Project/Document 两级上下文、Suggest→Confirm 写操作约束、反向链接面板补全。
