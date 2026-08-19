# Workdeck Phase 19 交付报告（交互动效系统）

> 日期：2026-08-16 20:30（GMT+8）
> 范围：完整动效系统（统一 token + 4 个典型场景 + 无障碍降级 + 性能降级）

---

## 1. 实际完成项

### A. 集中式动效 Token（tokens.css）

**时长 5 档**（50-400ms）：
- `--dur-instant` 50ms · `--dur-fast` 150ms · `--dur-base` 220ms · `--dur-slow` 320ms · `--dur-slower` 400ms

**缓动 4 曲线**（物理规律）：
- `--ease-out` 标准减速 · `--ease-in` 加速 · `--ease-in-out` 双端 · `--ease-spring` 回弹（cubic-bezier(0.34, 1.56, 0.64, 1)） · `--ease-bounce` 反弹

**距离 3 档**（位移幅度）：
- `--motion-distance-sm` 4px · `--motion-distance-md` 8px · `--motion-distance-lg` 16px

**stagger 步长**：--stagger-step 35ms

### B. 4 个 keyframes（统一动效语言）

| keyframe | 应用场景 | 时长 | 缓动 |
|----------|---------|------|------|
| `motion-page-enter` | 页面切换入场 | --dur-base | --ease-out |
| `motion-modal-enter` | 模态弹窗 | --dur-slow | --ease-spring（带回弹）|
| `motion-backdrop-enter` | 弹窗背景遮罩 | --dur-base | --ease-out |
| `motion-stagger-enter` | 列表 stagger 入场 | --dur-base | --ease-out（+ animationDelay 依次递增）|

### C. 4 个典型场景实现

1. **页面切换入场**：App.tsx Workspace 容器 `key={module}` + `motion-page-enter` — 每次切模块触发 mount → 重放淡入+微上移过渡
2. **模态弹窗 spring**：Modal 组件 `.modal.motion-modal-enter` + 背景 `.modal-overlay.motion-backdrop-enter` — ConfirmModal/添加卡片弹窗一律 spring 弹性入场
3. **列表 stagger**：AIPage 对话气泡 `motion-stagger-enter` + `animationDelay: i*35ms` — 用户/助手消息依次淡入滑入
4. **拖拽 release spring**：DashboardCard 内部 tracking dragging/resizing state — 拖拽中 `transition: none`（即时跟随光标），释放后 spring 缓动吸附到 cell（`left/top/width/height` 320ms spring ease）；`willChange` 提示 GPU 合成

### D. 性能优化

- `transform`/`opacity` 类动画（GPU 友好）优先于 `left/top` 布局变更
- 拖拽期间 `willChange: left, top, width, height` 触发合成层
- 卸载清理：`useEffect` cleanup 函数 + `window.removeEventListener`（mouseup/ResizeObserver）
- `useStaggerStyle` hook 控制最大 8 项避免长列表性能塌方

### E. 无障碍与降级

- **`prefers-reduced-motion: reduce`** 媒体查询 → 所有 dur token 强制 1ms、spring/bounce 强制 linear
- **`useReducedMotion` hook** → 同步写入 `body[data-reduced-motion]`（CSS 一处降级所有 animation/transition）
- **`useMotionLevel` hook** → 检测 `devicePixelRatio` + `navigator.deviceMemory` + `hardwareConcurrency` — 低端设备（DPR≤1 且 ≤2GB 内存或 ≤2 核）写 `body[data-motion-level='low']` → CSS 一处降级

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |
| 构建 + 冒烟 | （CSS/React 改动，无需重打安装包） | dev 即时可见 |

## 3. 文件清单

**新增**：
- `src/renderer/src/hooks/useReducedMotion.ts`（reduced motion + motion level hooks）
- `src/renderer/src/hooks/useStaggerStyle.ts`（列表 stagger 计算）

**修改**：
- `src/renderer/src/styles/tokens.css`（动效 token + keyframes + 降级 CSS）
- `src/renderer/src/App.tsx`（useReducedMotion + useMotionLevel 集成 + Workspace page-enter）
- `src/renderer/src/components/ui.tsx`（Modal spring/backdrop 入场）
- `src/renderer/src/components/DashboardCard.tsx`（拖拽 release spring）
- `src/renderer/src/pages/HomePage.tsx`（添加卡片弹窗 spring）
- `src/renderer/src/pages/AIPage.tsx`（对话气泡 stagger）

## 4. 关键动效场景示例

### 模态弹窗 spring（典型：确认弹窗/添加卡片）

```tsx
<div className="modal-overlay motion-backdrop-enter" onClick={onClose}>
  <div className="modal motion-modal-enter" role="dialog">
    {/* 内容 */}
  </div>
</div>
```

- 背景：纯 fade 220ms
- 内容：scale 0.96→1 + 8px 上移 + spring 缓动 320ms（视觉上的"轻微回弹"高级感）

### 列表 stagger（典型：AI 对话气泡）

```tsx
{items.map((it, i) => (
  <div
    className="motion-stagger-enter"
    style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
  >
    ...
  </div>
))}
```

- 35ms 步长 · 最多 8 项（防止长列表性能问题）
- 每项：opacity 0→1 + 4px 上移，220ms 减速

### 拖拽 release spring

```tsx
const [dragging, setDragging] = useState(false)
useEffect(() => {
  if (!dragging) return
  const onUp = () => setTimeout(() => setDragging(false), 30)
  window.addEventListener('mouseup', onUp, { once: true })
  return () => window.removeEventListener('mouseup', onUp)
}, [dragging])

<div
  style={{
    transition: dragging
      ? 'none'
      : 'left var(--dur-slow) var(--ease-spring), top var(--dur-slow) var(--ease-spring)',
    willChange: dragging ? 'left, top' : 'auto'
  }}
>
```

- 拖拽中：transition none 即时跟随
- 释放后：320ms spring 缓动吸附到 cell（轻微"落下感"）

## 5. 待实机验证

1. **页面切换**：切 dock 各模块 → 观察淡入上移过渡
2. **弹窗**：触发任意确认弹窗 → 看 spring 弹性入场
3. **对话**：在 AI 页发几条消息 → 气泡依次淡入（stagger）
4. **拖拽**：dashboard 拖卡片释放 → spring 吸附到 cell
5. **降级**：系统设置开"减少动态效果" → 所有动画应该几乎瞬时
6. **低性能模拟**：DevTools → Sensors → DPR=1 + CPU throttling 4x → 动画应自动降级