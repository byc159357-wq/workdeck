# Workdeck Phase 19b 修补（模块遮挡 + hover 生硬）

> 日期：2026-08-16 21:05（GMT+8）
> 范围：修复 dashboard 卡片互相遮挡 + 悬停动画平滑化

---

## 1. 问题根因

### A. 模块互相遮挡
- **根因**：响应式列数（clampCols）折叠到 4/2 列时，默认布局卡片宽度（最大 w=12）超出列数 → clamp 后卡片互相挤压重叠
- **影响**：窗口宽度 < 820px 时，时钟/任务/继续上次等卡片叠在一起

### B. 悬停动画生硬
- **根因**：DashboardCard hover 时 border-color/opacity 立即切换，无过渡；卡片无 hover 位移反馈（"僵在原地"）

## 2. 修复内容

| 项 | 修改 |
|----|------|
| **clampCols 最小列数提升** | `<560→6, <820→8, <1120→10, ≥1120→12`（原为 2/4/8/12）— 保证默认布局（max w=6）在任何宽度下不重叠 |
| **默认布局全量 w≤6** | continue 8→6、recent-files 12→6；全部卡片最大 6 列宽，任何列数（6-12）下无冲突 |
| **新增卡片找空位用当前列数** | handleAdd 的 findFreePosition 改用 `clampCols(window.innerWidth)`（原固定 12） |
| **渲染防线** | DashboardCanvas 渲染前对每个 item 做 `clampBounds` — 旧 layout 数据（宽屏保存）在窄屏下也不会越界 |
| **hover 平滑化** | DashboardCard 卡片加统一 transition（transform/box-shadow/border-color/background 220ms ease-out）+ hover 时 `translateY(-2px)` + 阴影增强 — 微上浮反馈，不生硬 |
| **拖拽/缩放中禁用 hover 位移** | hover 位移仅在非拖拽/缩放时生效（避免拖拽时误抖动） |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

## 4. 待实机验证

1. **遮挡修复**：重启 → 拖动窗口宽度到 <820px → 卡片应不再重叠（6 列起）
2. **旧布局兼容**：如果之前保存过旧 layout（宽屏数据），渲染时自动 clamp 不越界
3. **hover 平滑**：悬停任意卡片 → 微上浮 + 阴影增强 + 边框过渡，200ms 平滑过渡
4. **拖拽体验**：拖拽中无 hover 位移干扰，释放 spring 吸附