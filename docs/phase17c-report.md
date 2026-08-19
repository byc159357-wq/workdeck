# Workdeck Phase 17c 修补（library / calendar / ai 全宽化）

> 日期：2026-08-16 19:18（GMT+8）
> 范围：把 Phase 17b 的 home-only `home-mode` 扩展为 `full-width-mode`，覆盖 home/library/calendar/ai 四个模块

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **app-shell 全宽模式扩展** | `FULL_WIDTH_MODULES = ['home', 'library', 'calendar', 'ai']` — 这 4 个模块下 app-shell 自动应用 `full-width-mode` class → sidebar + context-panel 隐藏，workspace 占满整个宽度（除 dock 列） |
| **CSS 重命名与合并** | 原 `home-mode` 合并为 `full-width-mode`（更准确的语义）；CSS 规则统一为 `.app-shell.full-width-mode`（grid 列宽 + `.sidebar/.context-panel` display:none） |
| **projects 保留侧栏** | projects 模块保留 sidebar（项目导航/层级仍需要侧栏列表）；settings 保留侧栏 |
| **dock 列始终可见** | 4 个模块切换入口永远在 dock |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

（CSS 改动 dev 模式即时可见）

## 3. 实际效果

| 模块 | sidebar | context-panel | workspace |
|------|---------|---------------|-----------|
| 首页（home） | ✗ 隐藏 | ✗ 隐藏 | ✓ 全宽桌面 |
| 文件库（library） | ✗ 隐藏 | ✗ 隐藏 | ✓ 全宽文件网格 |
| 日历（calendar） | ✗ 隐藏 | ✗ 隐藏 | ✓ 全宽日历 |
| AI（ai） | ✗ 隐藏 | ✗ 隐藏 | ✓ 全宽对话 |
| 项目（projects） | ✓ 显示 | ✓ 显示 | ✓ 原 4 列布局 |
| 设置（settings） | ✓ 显示 | ✓ 显示 | ✓ 原 4 列布局 |

## 4. 待实机验证

1. 重启应用 → 切到 home/library/calendar/ai → 确认 sidebar/context 已隐藏
2. 切到 projects/settings → 确认侧栏/上下文重新出现
3. 拖窗口宽度到 <1080 / <800：响应式断点叠加生效（无冲突）
4. 整体观感：dock 列左侧窄竖条 + 右侧工作区占满 → 简洁一致

dev 模式即可验证（`npm run dev` 或重启已安装版本）。