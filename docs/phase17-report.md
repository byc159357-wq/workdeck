# Workdeck Phase 17 交付报告（自由布局桌面式工作台）

> 日期：2026-08-16 18:30（GMT+8）
> 范围：首页改造为可自由拖拽 + 缩放的桌面式工作台（圆角卡片 · 类 DoStack）

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **首页彻底重构** | 移除原固定"今日 / 继续上次 / 活跃项目 / 即将截止"段落模块；改为 **DashboardCanvas 自由布局网格**——卡片可在画布上任意拖拽定位、右下角调整大小（1×2、2×2 等任意组合） |
| **拖拽 + 缩放系统** | 自实现（不依赖 react-grid-layout，避开 npm install 写入受限）：`useGridDragResize` hook + HTML5 mouse 事件 + `clampCols` 响应式断点；window 级 mousemove/mouseup 防抖，body cursor 切换，吸附到整数 cell |
| **响应式列数** | clampCols（<560=2, <820=4, <1120=8, ≥1120=12）；ResizeObserver 实时重算 grid px；卡片位置/大小按 grid 坐标持久化 |
| **持久化布局** | settings 表 'home.layout' key 存 JSON（version: 1，items[]）；**HomeLayoutService** main 侧读写 + IPC `home:layoutGet/SaveLayout`；用户拖动/缩放/增删后 **debounced 500ms 自动保存** |
| **6 个 widget** | **今日**（逾期+今日任务 · 一键完成）/ **时钟**（实时秒级）/ **任务速览**（首个项目 + Enter 快速创建）/ **继续上次**（最近项目+最近文件）/ **收件箱**（待处理数+一键全清）/ **最近文件**（文件库前 8） |
| **添加卡片** | 顶部「+ 添加卡片」按钮 → 弹卡片选择器（6 种 widget + 默认尺寸）→ 智能找空位（`findFreePosition`） |
| **移除卡片** | 卡片悬停时顶栏显示 × 按钮，点击即移除 |
| **卡片视觉** | 圆角 + 玻璃表面（半透明 + 阴影 + 边框）+ 顶栏拖拽手柄（DotsSix 图标 + grab cursor）+ 右下 resize 手柄（se-resize cursor + 三角形指示） |
| **网格背景** | 虚线网格线（透明度 0.35）作为视觉锚点，拖拽时定位参考 |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件，Phase 17 新增 12 例） |
| 构建 + 冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 17 新增单测：clampBounds（x/y/w/h 四向边界）、findFreePosition（空网格 / 跳过重叠 / 行满找下行 / 无空位返回 null）、layoutExtent（最大 y+h / 空布局返回 0）、newId（前缀 + 唯一性）。

## 3. 已知问题 / 边界

1. **响应式换列时卡片会重新换算大小**（grid px 随宽度变化）—— 视觉上偶有"跳格"，可在 X 断点之间多拖几次校准；后续可加 grid-stack 风格单元格避让。
2. **打包仍受文件系统锁偶发卡住**（之前已记录）—— 当前产物是源代码 + dev 模式（`npm run dev`），可绿色版运行验证。
3. 高度拖拽支持（h 任意值），宽度支持；新增卡片尺寸取决于 widget defaultSize，用户可拖拽 resize 调整。
4. 移动端 < 560px 自动 2 列，卡片内容在小宽度下可能溢出（widget 自身 scroll 兜底）。

## 4. 下一阶段建议

1. **实机验证桌面布局**：重启应用看新首页；拖动 + resize + 添加/删除卡片；重启验证持久化。
2. 后续可加：碰撞检测自动避让（拖动时其他卡片让位）、widget 配置面板（每种 widget 自带设置）、全局快捷键（Cmd+E 进入编辑模式）。
3. 长期方向不变（LLM 增强 / 视觉打磨 / 发布落地）。