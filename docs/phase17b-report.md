# Workdeck Phase 17b 修补（首页桌面化 — 移除 sidebar/context）

> 日期：2026-08-16 19:10（GMT+8）
> 范围：补 Phase 17 漏掉的 app-shell 列隐藏，让首页真正成为"桌面式工作台"

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **app-shell 列条件隐藏** | 当 `module === 'home'` 时 app-shell 加 `home-mode` class → `grid-template-columns: dock 0 1fr 0` + `.sidebar` / `.context-panel` `display:none` → workspace 占满整个工作区 |
| **dock 列保留** | home/projects/library/calendar/ai/settings 切换入口仍可用 |
| **其他模块正常** | 切换到 projects/library/calendar/ai/settings 时 home-mode 自动移除，sidebar + context-panel 重新出现 |
| **响应式断点兼容** | 与现有 `<1080 hide-context / <800 hide-sidebar` 断点叠加（home-mode 优先级最高） |
| **零功能破坏** | 仅 CSS class + App.tsx 模块订阅；侧栏/上下文功能在其他模块下完全保留 |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

（无需 smoke，CSS 改动，dev 模式即时可见）

## 3. 效果说明

**首页（桌面模式）**：仅 dock + workspace（占满）→ 用户拖拽卡片 + 自由布局全宽空间。

**其他模块**：dock + sidebar + workspace + context-panel 完整 4 列 → 保留原项目/笔记/库/日历/AI 等页面的侧栏导航 + 上下文面板。

**互斥**：同时只能一个 module active；切换瞬间 sidebar/context 显隐，无副作用。

## 4. 待实机验证

1. 重启 Workdeck → 默认进入首页 → 看 sidebar/context 是否已隐藏
2. 点击 dock 上 projects/library/calendar/ai/settings 图标 → sidebar/context 重新出现
3. 切回 home 图标 → 再次隐藏
4. 拖窗口宽度到 <800px：原本 hide sidebar + context → 仍生效（home-mode 不冲突）

dev 模式即可验证（无需重打包）：`npm run dev` 或重启已安装版本。