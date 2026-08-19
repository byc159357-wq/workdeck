# Workdeck 设计系统文档（Phase 0）

> 版本：0.1（Phase 0 评审稿）
> 定位：桌面应用设计语言，不是网页营销页。现代、克制、高级，设计工具感，Windows 桌面感。

---

## 1. 设计读（Design Read）

**阅读判定**：这是一个面向设计师与 AI 重度用户的桌面工具，采用「克制玻璃 + 中性深灰」语言，倾向自建设计系统（非套用现成 UI 框架），动效受控。

**三刻度**：

| 刻度 | 值 | 说明 |
|------|----|------|
| DESIGN_VARIANCE | 5 | 规整为主，仅 Context Panel 与卡片层允许轻微不对称 |
| MOTION_INTENSITY | 4 | 150-250ms 状态过渡，无装饰性循环动画 |
| VISUAL_DENSITY | 5 | 工具密度，信息紧凑但不压人 |

**风格对照**：参考 DoStack 截图（左侧 Dock、半透明 Glass、沉浸背景、大圆角、中央 Workspace、右侧 Context Panel、卡片层级），但**去除全屏高饱和紫色**。最终气质介于 DoStack 与 Linear / Arc 之间：玻璃材质 + 中性底色 + 单一紫蓝强调。

---

## 2. 视觉原则（铁律）

1. **玻璃只用于容器**：Dock、Sidebar、Context Panel、卡片使用半透明 + backdrop blur；**工作区内容区保持高可读性**，不铺玻璃。
2. **单一声强调色**：全应用只有一个 accent（紫蓝），只用于选中态、主操作、链接、焦点。其余全部中性。
3. **表面靠层级不靠阴影**：深度用「透明度 + 边框 + 亮度」表达，阴影仅用于浮层（Modal / Command Palette / Toast）。
4. **无纯黑纯白**：基底是带灰度的中性深色。
5. **克制渐变**：最多允许背景极淡的 radial 渐变（模拟光照），禁止彩色渐变、禁止 glow。
6. **无统计卡墙**：Home 用「任务块 + 行动项」，不用「指标大数字卡」填满首屏。
7. **动效只动 transform / opacity**，一律 150-250ms，支持 reduced-motion。
8. **圆角单一体系**：12 / 14 / 16 三档，容器 16、控件 12、小元素 8（徽章类全圆角例外）。

---

## 3. 颜色 Token

### 3.1 语义 token（深色为主，默认深色）

| Token | 值 | 用途 |
|-------|-----|------|
| `--bg` | `#14151A` | 最底层画布（壁纸之上的基色） |
| `--surface-0` | `rgba(28,29,35,0.55)` | 玻璃容器底（Dock / Sidebar / 卡片） |
| `--surface-1` | `rgba(38,39,47,0.72)` | 悬浮层（Modal / Palette） |
| `--surface-2` | `rgba(48,50,60,0.85)` | 输入框 / 弹出层 |
| `--border` | `rgba(255,255,255,0.08)` | 通用 hairline 边框 |
| `--border-strong` | `rgba(255,255,255,0.14)` | 强调边框（选中卡片） |
| `--text-1` | `#F2F3F5` | 主文本 |
| `--text-2` | `#A6A8B2` | 次文本 |
| `--text-3` | `#6E707C` | 弱文本 / 占位 |
| `--accent` | `#7C6FF0` | 紫蓝主强调（选中、主按钮、链接） |
| `--accent-hover` | `#8F83F5` | hover 态 |
| `--accent-soft` | `rgba(124,111,240,0.16)` | 选中背景（列表项 / tab） |
| `--danger` | `#E5484D` | 逾期、删除、错误 |
| `--danger-soft` | `rgba(229,72,77,0.14)` | 逾期条背景 |
| `--success` | `#30A46C` | 完成、同步成功 |
| `--warning` | `#F5A524` | 即将截止提醒 |
| `--missing` | `#E5484D` | Missing 文件标记（复用 danger 语义） |

### 3.2 使用纪律

- accent 三种形态各有职责：`--accent` 填充（主按钮、选中）、`--accent-hover` 交互反馈、`--accent-soft` 选中背景。**accent 不做纯文字颜色**（链接用 accent，正文禁用）。
- 状态色仅传达真实语义：逾期红、完成绿、将截止黄。**不在列表每行加装饰性色点**。
- 项目色板（项目标记色）从 8 个低饱和色中选，不是自由取色。

### 3.3 壁纸与沉浸背景

- 默认内置 2-3 张深色渐变/抽象壁纸（资源内置，离线可用）。
- 用户可指定自定义图片作为窗口背景。
- 壁纸层之上盖一层 `--bg`（`#14151A`）半透明遮罩（约 55-65% 不透明），保证内容区对比度。
- 玻璃容器 `backdrop-filter: blur(20px) saturate(1.4)`，仅在有壁纸时启用；纯色模式下降级为半透明无 blur。

### 3.4 浅色模式（可选，Phase 8）

- 反转亮度：`--bg` 变 `#F3F4F6`，text 反转为深灰系，accent 变深一档 `#6C5CE7`（保证对比度）。
- 玻璃参数同步反转（blur 保持，边框 `rgba(0,0,0,0.08)`）。

---

## 4. 字体

| 角色 | 字体栈 | 说明 |
|------|--------|------|
| 界面 | `"Segoe UI Variable", "Segoe UI", system-ui, sans-serif` | Windows 原生，零依赖 |
| 数字/代码 | `"Cascadia Code", "JetBrains Mono", Consolas, monospace` | 版本号、路径、快捷键 |
| 中文 | 跟随系统（微软雅黑 / 等线） | 不打包字体，保持轻量 |

### 字号阶梯

| 层级 | 大小 | 字重 | 用法 |
|------|------|------|------|
| Display | 28px / 1.2 | 600 | 模块标题（Projects 页、项目详情头） |
| Title | 20px / 1.3 | 600 | 卡片标题、区块标题 |
| Body | 14px / 1.5 | 400 | 正文 |
| Body-sm | 13px / 1.45 | 400 | 次要信息 |
| Caption | 12px / 1.4 | 400 | 路径、时间、标签 |
| Micro | 11px | 500 | 快捷键提示、角标 |

**字距**：标题负字距 `-0.01em` 起，随字号增大收紧（Apple 风格做法）。正文保持默认。

---

## 5. 形状与空间

### 5.1 圆角（唯一体系）

| 档位 | 值 | 应用 |
|------|-----|------|
| radius-lg | 16px | 主卡片、Modal、面板 |
| radius-md | 12px | 按钮、输入框、列表项、缩略图 |
| radius-sm | 8px | 小标签、进度条、角标 |
| radius-pill | 999px | 仅徽章/胶囊类（状态胶囊、同步指示） |

### 5.2 间距（4px 基准）

`4 / 8 / 12 / 16 / 24 / 32 / 48`

- 卡片内边距：16px
- 区块间距：24px
- 三栏间隙：12px
- 列表行高：40px（触控区 44px）

### 5.3 阴影（仅浮层）

| 名称 | 值 |
|------|-----|
| --shadow-modal | `0 24px 64px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)` |
| --shadow-pop | `0 8px 24px rgba(0,0,0,0.35)` |

普通容器**不用阴影**，用 border + 亮度表达层级。

---

## 6. 布局规范

### 6.1 三栏骨架

```
┌──────┬──────────┬──────────────────────────┬─────────────┐
│ Dock │ Sidebar  │       Workspace          │ Context     │
│ 64px │ 232px    │       flexible           │ 300px       │
│      │(可折叠)  │                          │(可折叠)     │
└──────┴──────────┴──────────────────────────┴─────────────┘
```

- 窗口最小宽度 1080px；低于此宽度自动折叠 Context Panel；低于 800px 折叠 Sidebar。
- 顶部自绘标题栏（frameless 窗口）：高 40px，含应用名、同步状态指示器、窗口控制按钮（最小化/最大化/关闭，macOS 风格圆点或 Windows 风格图标，待定）。
- 内容区顶部为模块 Toolbar（面包屑 + 视图切换 + 操作按钮）。

### 6.2 App Dock（最左）

- 宽 64px，全高玻璃容器，垂直排列 7 个主导航图标 + 底部设置。
- 图标 22px，线性 1.5px stroke；选中态 = accent-soft 圆角背景 + accent 图标。
- hover：背景 + 图标变色，150ms。
- 工具提示（tooltip）在 Dock 右侧浮现，含快捷键。

### 6.3 Sidebar（模块列表）

- 宽 232px，玻璃容器，随模块变化：
  - Projects：项目列表（状态分组）+「新建项目」按钮
  - Library：Smart Collections + 标签列表 + 类型过滤
  - Calendar：月历缩略
- 列表项：名称 + 右侧轻量计数；选中态 accent-soft。

### 6.4 Workspace（中央）

- 不透明内容区（对比度优先），卡片层级堆叠。
- 内容类型：列表（行卡片）/ 网格（缩略图卡）/ 编辑器（Markdown）/ 日历 / 表单。
- 空态必须有引导：图标 + 一句话 + 主操作按钮。

### 6.5 Context Panel（右侧）

- 宽 300px，玻璃容器，随选中对象变化（规则见 product.md 5.3）。
- 顶部为对象类型 + 操作按钮（Open / Reveal / Copy Path 等）。
- 分区用 hairline 分隔，分区标题 12px 弱文本。
- 可折叠：顶栏收起按钮，收起后主区自动扩展。

### 6.6 Command Palette（Ctrl+K）

- 全屏遮罩（rgba 0.55 黑）+ 居中 640px 玻璃弹窗。
- 输入框 + 分组结果列表（FILES / PROJECT / TASK / NOTE / COMMAND）。
- 键盘导航：↑↓ 选择、Enter 打开、Esc 关闭。
- 打开动画：120ms scale 0.98→1 + fade（总计 200ms 内）。

### 6.7 信息密度（Density）

这是每天工作 8 小时的桌面软件，不是营销网站。定义三档密度，**全局默认 Default；Library 与 Calendar 默认 Compact 但允许用户切换（选择持久化到 settings），不做硬编码**：

| 档位 | 间距基准 | 行高 | 缩略图网格 | 用途 |
|------|---------|------|-----------|------|
| Comfortable | 24px 区块 / 16px 卡片 | 56px | 96px | Home 欢迎区、首次引导 |
| Default（全局默认） | 16px / 12px | 44px | 80px | Home、Project、Today、Markdown |
| Compact | 12px / 8px | 36px | 64px | Library（默认）、Calendar（默认）、Context Panel（偏 Compact）、Command Palette |

默认分配：
- **Home / Project / Today / Markdown**：Default
- **Library**：默认 Compact，用户可切换 Compact / Default / Comfortable
- **Calendar**：默认 Compact
- **Context Panel**：偏 Compact（信息密度优先）
- **Command Palette**：结果行 36px，只留名称与元数据，不做卡片

- 密度选择通过 Settings 或模块视图切换器调整，写入 settings 持久化，重启保留。
- 密度只改变间距 / 字号 / 行高 / 缩略图尺寸，不改变语义与组件结构；切换密度不丢任何信息。

### 6.8 Windows Display Scaling（缩放规范）

必须覆盖 Windows 常见缩放档位，发布前逐档人工验收：

| 缩放 | 关注点 |
|------|--------|
| 100% | 基线设计 |
| 125% | 最常见，最容易出现文字截断 / 布局挤压 |
| 150% | 大屏笔记本常见，检查三栏是否过宽 |
| 175% | 高 DPI 小屏，检查最小宽度与触控目标 |

实现规则：
- 布局尺寸全部用相对单位（rem / em），不写死 px；px 仅用于 1px 描边等微调。
- 三栏折叠断点（1080 / 800）以 100% 为基准，按实际视口宽度触发。
- 触控目标用 `clamp()` 或 rem 定义，保证任何缩放下 ≥ 44px 物理尺寸。
- 验收：四档缩放下截图比对，无截断、无重叠、无错位；玻璃 blur 渲染正常。

---

## 7. 组件规范

### 7.1 按钮

| 变体 | 样式 | 用途 |
|------|------|------|
| Primary | accent 填充，白字，radius-md | 唯一主操作（新建、确认） |
| Secondary | 透明底 + border，text-1 | 次操作 |
| Ghost | 无边框，hover 背景 | 行内操作 |
| Danger | danger 填充或描边 | 删除类（永远配确认弹窗） |

- 最小高度 36px（桌面）；关键路径 44px。
- 文案单行不换行；同一意图全局统一措辞（如「加入项目」不出现「添加到项目」）。
- 按压反馈：`transform: translateY(1px)` + 150ms。

### 7.2 输入框

- 背景 surface-2，边框 border，聚焦边框 accent，焦点环 2px accent-soft。
- 最小高度 36px，字号 14px（不小于 13px，避免 Windows 缩放模糊）。
- 标签在输入框上方（不用 placeholder 当标签）；错误文本在下方红色。
- 文件路径类输入提供「浏览…」按钮。

### 7.3 卡片

- 玻璃容器：`background: var(--surface-0); border: 1px solid var(--border); border-radius: var(--radius-lg);`
- 卡片头部：Title 20px + 右侧操作区。
- 选中态：border-strong + accent-soft 背景。

### 7.4 列表行（任务 / 文件）

- 高 40px（移动触控 44px+），hover 背景 rgba 白 4%。
- 任务行：状态复选框 + 标题 + 优先级胶囊 + 截止日期 + 右侧操作。
- 逾期：标题或日期变 danger 红，行背景 danger-soft 淡染。
- 文件行：类型图标 + 名称 + 元数据（12px text-3）+ 右侧省略菜单。
- Missing：名称红色 + 「Missing」标签，点击弹重定位引导。

### 7.5 弹窗（Modal）

- 居中 560px（宽变体 720px），surface-1 玻璃，radius-lg，shadow-modal。
- 遮罩 rgba(0,0,0,0.5) + blur 4px。
- 标题 + 正文 + 操作区（右对齐：Secondary + Primary / Danger）。
- 二次确认弹窗固定模板：操作类型、源路径、目标路径、影响文件数，逐项列出。

### 7.6 Toast

- 右下角堆叠，surface-1 玻璃，radius-md，内边距 12px 16px。
- 类型：success（绿点）/ error（红点）/ info（accent 点）。
- 自动消失 4s，可手动关闭；错误类不自动消失。

### 7.7 Empty State

- 居中：图标（phosphor 48px text-3）+ 一句话说明（14px text-2）+ 主操作按钮。
- 例：Library 空 =「还没有索引文件，去设置里添加监控目录」。

### 7.8 同步状态指示器（顶栏）

- 胶囊：绿点「已同步」/ 旋转「同步中」/ 红点「离线模式」。
- 离线模式：数据照常写入本地缓存，恢复后自动同步（见 architecture.md 事件推送）。

### 7.9 状态规范（States）

所有可交互组件必须覆盖以下状态，缺一不可：`Hover / Pressed / Selected / Focus / Disabled / Loading / Empty / Error / Missing File / Offline`。

| 状态 | 视觉定义 |
|------|---------|
| Hover | 背景 rgba(255,255,255,0.05)，120ms |
| Pressed | `transform: translateY(1px)` + 背景加深一档 |
| Selected | **统一规范，见下** |
| Focus | 2px 焦点环 `--accent-soft` + 1px accent 边框（键盘导航可见） |
| Disabled | 不透明度 0.4，禁点击，不响应 hover |
| Loading | 骨架屏（surface 脉动，禁 shimmer 彩条）或行内 spinner |
| Empty | 空态组件（图标 + 一句话 + 主操作），见 7.7 |
| Error | danger 红文本 + 图标；输入类红边框；错误文案写人话，不堆 error code |
| Missing File | 名称 danger 红 + 「Missing」胶囊；点击弹出重定位引导（文件仍在索引，见 data-model.md） |
| Offline | 顶栏同步指示器红点「离线模式」，本地操作照常，不弹错误 |

**统一 Selected State（核心交互）**：Workdeck 的高频模式是「选中对象 → 右侧 Context Panel 变化」，因此 Selected 必须全局一致：

- 列表行 / 卡片 / 网格项统一：`background: var(--accent-soft); border: 1px solid var(--border-strong)`；图标与主文本保持原色，不整体染色。
- 选中后右侧 Context Panel 与顶部 Toolbar 同步刷新（对象类型 + 操作按钮）。
- 单选为主；多选（Library / Inbox）用复选框，不混淆「选中」与「勾选」两种视觉。
- Selected 与 Hover 可叠加（hover 提供额外亮度），但 Selected 视觉优先级最高。

---

## 8. 动效规范

| 场景 | 时长 | 曲线 |
|------|------|------|
| hover / active | 120ms | ease-out |
| 面板开合 | 200ms | cubic-bezier(0.2, 0, 0, 1) |
| Modal / Palette 出现 | 200ms | scale 0.98→1 + fade |
| 列表项插入/删除 | 200ms | height + opacity（Layout 动画） |
| 路由切换 | 150ms | fade（不滑动） |
| 进度/同步 | 线性 1s loop（仅指示器） | |

**铁律**：
- 只动 `transform` 和 `opacity`。
- 全部支持 `prefers-reduced-motion`：一律切换为 0ms 或 120ms 内的淡入。
- 无循环装饰动画、无视差、无磁吸物理。
- 动效必须有动机：层级（选中态）、反馈（按压）、状态转换（开合）。没有理由就不动。

---

## 9. 图标

- 库：`@phosphor-icons/react`，统一 `weight="regular"`（线性 1.5px 视觉）。
- 尺寸：导航 22px、行内 16px、空态 48px。
- 类型图标映射（文件类型 → 图标）在 lib 中统一维护：image / design / document / video / markdown / archive / screenshot / ai / audio / other。
- 不用 emoji 当图标（任何位置都不行）。

---

## 10. 无障碍

- 全键盘可达：Tab 顺序、焦点环（accent 2px）、Esc 关闭浮层、Ctrl+K 全局。
- 文本对比度：正文 ≥ 4.5:1，大文本 ≥ 3:1（对表面色实测）。
- 触控目标 ≥ 44px（Windows 触屏场景）。
- 动效受 reduced-motion 约束（见第 8 节）。
- 窗口支持系统缩放（100-200% DPI）不糊。

---

## 11. 设计红线（Do / Don't）

**Do**
- 玻璃容器统一 blur(20px) saturate(1.4) + 1px 内高光描边（inset 0 1px 0 rgba(255,255,255,0.06)）。
- 强调色只出现在「选中 / 主操作 / 链接 / 焦点」四处。
- 列表行 hover 有反馈，卡片层级用亮度和边框区分。
- 空态、加载态（骨架屏）、错误态三态齐全。

**Don't**
- 不要全屏高饱和紫、霓虹 glow、彩色渐变背景。
- 不要用一堆指标大卡填 Home（第一屏是「今天做什么」，不是「本月统计」）。
- 不要给每行加装饰性彩色圆点（只保留语义状态）。
- 不要引入非系统字体依赖、不引外部 CDN（桌面应用完全离线）。
- 不要套用 SaaS 风格的大圆角渐变 CTA 按钮。
- 不要做浏览器式标签页/工作区皮肤，保持 Windows 原生工具感。

---

## 12. 实现落点（Phase 1）

- `src/renderer/src/styles/tokens.css`：全部 CSS 变量（颜色/字号/圆角/间距/阴影）。
- `src/renderer/src/styles/glass.css`：玻璃材质混入（blur、高光、降级）。
- `src/renderer/src/components/`：Button / Input / Card / ListRow / Modal / Toast / EmptyState / SyncIndicator 基础组件。
- 三栏骨架组件：AppDock / Sidebar / Workspace / ContextPanel / TitleBar。
- 验证项：窗口玻璃效果在壁纸下正确、三栏折叠规则生效、reduced-motion 下动效消失、对比度抽查通过。
