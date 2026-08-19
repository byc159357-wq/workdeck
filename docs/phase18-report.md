# Workdeck Phase 18 修补（文件库点击打开）

> 日期：2026-08-16 19:55（GMT+8）
> 范围：LibraryPage 卡片点击 → 系统默认程序打开

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **LibraryGridItem 点击打开** | grid 视图下文件/图片卡片点击 → `window.workdeck.file.open(fileId)` → main 侧 `FileReferenceService.open` → `shell.openPath(file.path)`（系统默认程序打开：图片 → 照片应用，视频 → 播放器，Markdown → 编辑器等） |
| **LibraryListRow 点击打开** | list 视图下文件行同样点击打开 |
| **缺失文件处理** | `status === 'missing'` 时点击无效（cursor: not-allowed、opacity 0.55、title 提示"文件已缺失"）；避免触发不必要错误 |
| **零新 IPC** | 复用既有的 `FILE_OPEN` 通道（register.ts 132 行早已存在）+ `file.open` preload 暴露；仅前端补上 onClick 接线 |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

## 3. 已知边界

1. 缺失文件点击无效（保护性），如需打开须先**右键 → 在文件夹中显示**手动查找。
2. **应用内预览**未做：图片/Markdown 不会在 Workdeck 内渲染，而是交由系统默认应用。这符合"打开"字面语义；如需"快速预览不离开"体验可后续加 modal 预览层。

## 4. 待实机验证

1. 重启/刷新应用 → 进入文件库 → 点击任一文件/图片
2. 期望：系统默认程序打开（图片 → 照片应用；.md → 编辑器；.pdf → 阅读器等）
3. grid 与 list 两种视图都试
4. 缺失文件（已删除的）点击应不响应（cursor 变为 not-allowed）