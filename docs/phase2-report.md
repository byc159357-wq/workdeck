# Workdeck Phase 2 交付报告（Workspace UI）

> 日期：2026-08-16 00:00（GMT+8）
> 范围：三栏布局完整化 / Home / Project 页签 / Context Panel 规则表 / Density 三档 / 设计系统全量落码 / Palette 空壳

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| 设计系统全量落码 | tokens.css 全量 rem 化（颜色/字号/圆角/间距/阴影/玻璃参数），新增 glass.css（容器级 backdrop blur + 降级 + reduced-motion）；组件：Button / Modal / Toast / EmptyState / Badge / ContextMenu / Skeleton |
| Density 三档 | comfortable / default / compact，全局默认 default；`body[data-density]` 切换 CSS 变量（行高 56/44/36px、缩略图 96/80/64px、间距联动）；选择持久化到 settings（Settings 页切换，重启保留） |
| 三栏完整化 | Dock（Home/Projects/Library/Calendar/AI/Settings，激活态 + 指示条）、Sidebar（项目列表 + 右键菜单）、Workspace、Context Panel；折叠规则：<1080px 隐藏 Context，<800px 隐藏 Sidebar；窗口最小宽度放宽到 720 使其可体验 |
| Home 页 | Continue Working（最近活跃项目）、Active Projects、Upcoming Deadlines（逾期/3 天内/远期分级）、Recent Files（当前项目引用按 mtime）、Inbox 占位卡（Phase 3） |
| Project 详情 | 页签 Overview / Tasks / Files / Notes / Timeline；Overview 显示描述 + 文件数统计 + Missing 数；Files 页签完整（添加/打开/定位/右键菜单）；Tasks/Notes/Timeline 为带 Phase 提示的空态 |
| Context Panel 规则表 | 选中项目 → 状态/截止/文件数/任务/AI 占位；选中文件 → 路径/类型/大小/修改时间/状态 + 操作按钮（打开/定位/移除），符合 product.md 5.3 |
| 文件右键菜单 | 打开 / 在资源管理器中定位 / 复制路径 / 从项目移除（**只删关联，文件不动**，data-model 3.0 语义，二次确认） |
| 项目管理 | 新建（弹窗）、改名/改色（8 色板）、归档（软删除 + 确认）、Sidebar 右键归档 |
| Missing 即时刷新 | 打开项目时调 `file:refreshProject`，磁盘消失的文件立即标 Missing 并显示红标 |
| Command Palette 空壳 | Ctrl+K 全局唤起，Esc 关闭，输入框 + Phase 6 提示 |
| Toast 体系 | success/error/info 三态，自动消失 |
| 服务层扩展 | SettingsService（settings 表 JSON 读写 + 默认值）、removeFromProject、refreshProjectFiles、project:update channel；preload/shared 同步扩展 |

## 2. 未完成项（本 Phase 边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| 自定义壁纸层 | 窗口仍是纯深色背景。真正「壁纸 + 沉浸背景」需要 transparent 窗口或壁纸资源管线 + 设置项，排到 Phase 3 视觉打磨（与玻璃 blur 一起做，需在 RTX 3060 实机验证方案） |
| 缩放四档实测 | rem 体系已建（100% 基准），125/150/175% 实测需实机截图比对（自动化环境无 GPU 截图能力） |
| Home 的 Recent Files 范围 | 目前只统计当前项目引用（Phase 1 无全局访问记录），Phase 3 索引接入后改为全工作区 |
| Today 模块 | Home 内以 Upcoming Deadlines 近似呈现；完整 Today（任务 + 逾期滚入）随 Phase 4 任务系统 |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS（node + web） |
| 单元测试 | `npm run test` | ✅ **37/37**（6 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 2 新增单测（phase2-services.test.ts，7 例）：Settings 默认值/持久化/更新；**removeFromProject 只删关联、FileReference 与磁盘文件完好**；refreshProjectFiles 批量 Missing 标记；project update 改名改色。

## 4. 已知问题

1. **右键菜单在窗口边缘可能溢出**：已做视口边界钳制，但多语言长标签下仍可能贴近边缘，Phase 3 视觉打磨优化。
2. **Palette 空壳输入无实际搜索**：符合预期（Phase 6 接 FTS5），当前是纯 UI 占位。
3. **Density 切换影响所有模块**：Library/Calendar 的"默认 Compact 可切换"策略待 Phase 3/7 落地模块级默认（当前全局三档可切，符合 6.7 决策）。
4. `confirm()` 原生弹窗暂用于二次确认（归档/移除），Phase 3 统一换成设计系统确认弹窗（含 From/To 展示）。

## 5. 验收对照（product.md §10 / design-system.md）

- 三栏折叠规则、Density 三档切换、Selected State 统一（accent-soft + border-strong）：✅ 已实现
- 全状态规范：Hover/Pressed/Selected/Focus/Disabled/Loading/Empty 已覆盖；Missing/Offline 部分覆盖（Missing ✅，Offline 随同步指示器 Phase 3）
- 动效 150-250ms + reduced-motion：✅（--dur-fast/med + glass.css 媒体查询）

## 6. 下一阶段建议

1. **请实机验证**：`npm run dev` → 三栏折叠（拖窄窗口）、Density 切换（重启保留）、Ctrl+K、文件右键菜单、项目改名改色、缩放 125%/150% 观感。
2. **Phase 3（File System）**：Initial Scan / Watcher 两服务、Desktop Inbox、Library（Grid/List + 缩略图）、Missing 重定位引导、Move to Project Folder 二次确认弹窗（含 From/To）、audit_log 落表。
3. Phase 3 前置小项：把 confirm() 换成设计系统确认弹窗（复用于 Move 操作的精确变更清单展示）。
