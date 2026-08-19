# Workdeck Phase 11 交付报告（体验打磨）

> 日期：2026-08-16 14:30（GMT+8）
> 范围：笔记大纲侧栏 / 日历周视图时间轴 / 微交互动画 / 构建脚本修复

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **笔记大纲侧栏** | `lib/outline.ts` 从 Markdown 源码提取 ATX 标题树（含行号）；NoteEditor 右侧大纲栏（≥2 个标题时显示，按级别缩进）；**点击跳转**：编辑模式按行高滚动 textarea，预览模式 scrollIntoView 对应标题；补上 Phase 5/6 推迟的 outline 承诺（outline_json 字段配套） |
| **日历周视图时间轴** | 从 7 天事件列表升级为 **24h 时间轴**：左侧时间刻度（00:00–23:00）、小时网格线（3 小时主刻度）、**事件块按开始时间绝对定位、高度按时长**（最小 20px）、全天任务钉在顶部、今日列描边、横向可滚动 |
| **微交互动画** | palette/modal 已有入场动画基础上补齐：file-row / tab / icon-btn（含按压缩放）/ mini-btn / outline-item / context-menu-item 的快速过渡；icon-btn `:active` scale 反馈 |
| **构建脚本修复**（重要） | build 脚本加 `rmdir /s /q out` 预清理——修复 Windows Defender 实时扫描与 vite `emptyOutDir` 的 EPERM 竞态（out 存在时删除旧产物被锁导致构建偶发失败）；smoke/pack 一并受益 |
| 顺带验证 | electron-updater 在 dev 模式优雅降级：`Skip checkForUpdates because application is not packed`（静默，不打扰） |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck`（web/node 无源码错误） | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **95/95** |
| 构建 | `npm run build`（含 rmdir 预清理） | ✅ PASS（5.4s） |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

## 3. 已知问题 / 边界

1. 大纲跳转的编辑模式用固定行高（24px）估算，自定义字号/行高下位置有偏差（预览模式精确）。
2. 周视图事件块对重叠时间段不自动错位（后渲染覆盖先渲染），多事件同时段时只显示最上层；时间轴视图主要用于单事件查看。
3. Defender 竞态的根治需把 workdeck 目录加入 Windows Defender 排除列表（管理员权限）；当前 rmdir 预清理已消除大部分偶发失败。

## 4. 下一阶段建议

1. **实机验收**：打开长笔记看大纲侧栏跳转；日历周视图看事件在时间轴上定位；按钮/列表 hover 动画。
2. 三选一长期方向不变：**LLM 真后端**（接 API key）/ **视觉打磨**（壁纸层、玻璃 blur——需实机验证 transparent 窗口方案）/ **实机打磨**（按 product.md §10 走全流程验收）。
3. 可选技术债：Defender 排除项配置（写一份 setup 说明）。
