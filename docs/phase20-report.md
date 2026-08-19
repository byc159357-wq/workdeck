# Workdeck Phase 20 交付报告（详情弹窗替代上下文栏）

> 日期：2026-08-16 22:15（GMT+8）
> 范围：所有"上下文"栏全部去掉，右侧改为点击触发的圆角玻璃弹窗

---

## 1. 实际完成项

### A. 全模块全宽化（彻底无 sidebar / context-panel）
- `FULL_WIDTH_MODULES` 扩展为 `['home','library','calendar','ai','projects','settings']` —— 6 个模块全统一
- 移除 App.tsx 里的 `Sidebar` / `NewProjectModal` / `ContextPanel` 组件定义 + 渲染调用
- 整体效果：dock + workspace（占满）—— 干净一致

### B. DetailPopover（圆角玻璃弹窗）
- 新组件 `components/DetailPopover.tsx`：position fixed 屏幕右侧 16px，顶部 56px（避开 titlebar），宽 320px，自适应高度
- 液态玻璃类 `lg-card` + `motion-modal-enter`（spring 弹性入场）
- 关闭：点击卡片外透明遮罩 / Esc / 关闭按钮
- 显示三种详情：
  - **项目**：name + 状态 + 截止
  - **文件**：name + 类型 + path + 大小 + 所属项目 badges + 状态
  - **笔记**：name + 更新时间 + path + 状态
- 底部操作："进入详情页"按钮（项目用）+ 关闭

### C. 触发点
- **HomePage ContinueWidget** 项目按钮：点击 → openDetail(project)
- **LibraryPage list 行**：点击 → openDetail(file)（grid 卡片仍打开系统默认程序）
- store 加 `selectedDetail` 状态 + `openDetail/closeDetail` actions

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

## 3. 已知边界 / 后续可加

1. **触发点目前 2 处**：HomePage 继续上次 + LibraryPage 列表行。其他场景（笔记、AI 提到的项目/文件）可后续加触发
2. **删除 Sidebar 后新建项目入口**：原 Sidebar 顶部 "+" 按钮已移除，目前可通过 dock 上 projects 图标 → 内部创建（ProjectPage 顶部）；或在 HomePage 顶部 toolbar 加"+ 新建项目"按钮
3. **删除 ContextPanel 后文件操作缺失**：原 ContextPanel 里有"用默认程序打开/在资源管理器中定位/从项目移除"按钮——这些操作现在通过 LibraryPage/ProjectPage 现有右键菜单完成（保留）

## 4. 待实机验证

1. 重启 Workdeck → 所有模块全宽（无 sidebar / context-panel）
2. HomePage → 点击"继续上次"项目 → 右侧弹出玻璃卡片 → 弹窗里"进入详情页"按钮
3. LibraryPage → list 视图点击文件 → 右弹窗 → grid 视图点击仍打开系统默认程序
4. 弹窗关闭：点击卡片外 / Esc / × 按钮
5. 深浅主题切换：弹窗样式自适应