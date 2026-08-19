# Workdeck Phase 3 交付报告（File System）

> 日期：2026-08-16 00:20（GMT+8）
> 范围：文件索引 / 监听 / Desktop Inbox / Library / 重定位 / 移动（W 级 + 审计）

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| v2 数据库迁移 | files 表加 `is_inbox_new`；新增 watched_folders、audit_log 表（user_version 2） |
| **file-index.service**（Initial Scan / Rescan） | 异步递归遍历，排除规则（node_modules/.git/AppData/隐藏目录/$RECYCLE.BIN），mtime+size 幂等比对（重复扫描 0 新增），新文件自动标 is_inbox_new=1；rescan 时磁盘消失的文件标 missing |
| **file-watch.service**（Watcher 增量） | 独立于索引服务；fs.watch recursive + 500ms 去抖 → 增量 rescan → 推送 `file:changed` 事件；app 退出时 unwatchAll |
| **Desktop Inbox** | 新文件识别（is_inbox_new）、按类型分组展示；操作：加入项目（选项目弹窗，文件不动）、打开、资源管理器定位、标记已处理 |
| **Library** | 统一查询（LibraryService：类型过滤 / LIKE 文件名+路径搜索 / mtime/name/size 排序 / 项目聚合显示）；Grid（缩略图）/ List 双视图；缩略图用 nativeImage 生成 dataURL（内存缓存，可重建） |
| **监控目录管理** | 设置页：添加（系统目录选择器）/ 移除（确认）/ 重新扫描；app 启动时自动加载已存目录并全量扫描 |
| **Missing 重定位** | relocate：更新 path + previous_path / relocated_at，关联保留；目标路径与其他引用冲突时拒绝（data-model 4.2/4.3） |
| **Move to Project Folder**（W 级） | 主进程 fs.rename 移动真实文件（EXDEV 跨盘拒绝、同名冲突拒绝、自动建目标目录）；**操作写入 audit_log**（action=file.move + from/to/fileId） |
| 标签 | tags_json 简单版（updateTags，去重过滤），UI 入口暂在文件操作预留 |
| 事件推送 | 主进程 → 渲染层 `file:changed`（preload onFilesChanged 白名单订阅），索引变化自动刷新 Library/Inbox |
| 设置页扩展 | 监控目录管理 + 操作审计（最近 50 条：时间/动作/详情） |

## 2. 未完成项（边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| FTS5 搜索 | Library 当前用 LIKE；FTS5 全文搜索在 Phase 6（命令面板）统一上 |
| 标签 UI 完善 | 文件行标签编辑入口（Add Tag 功能已就绪：addTagToFile + updateTags）；完整标签体系（tags 表/标签页）随 Phase 6 |
| 缩略图磁盘缓存 | 当前内存缓存（重启重建），磁盘 cache 目录后续补 |
| 壁纸层/玻璃 blur | 继续推迟（需 transparent 窗口，与 Phase 3 视觉打磨合并评估） |
| Move 的精确 From/To 弹窗 | UI 层已提供确认（原生 confirm）；设计系统 ConfirmModal（From/To 清单）已内置，Move 流程已接入，剩余归档/移除入口待统一替换 |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **51/51**（7 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 3 新增 14 例：索引幂等/排除规则/rescan missing、inbox 计数、Library 过滤/搜索/项目聚合、relocate（路径更新 + 历史 + 冲突拒绝）、**moveToProjectFolder（物理移动 + 引用更新 + audit 落表 + 同名拒绝）**、watched 增删查。

**红线复查**：grep 全量生产代码，无 unlink/rm/rmdir/递归删除/批量移动/通配符写操作（rmSync 仅存在于测试的临时目录清理）。W 级唯一操作 moveToProjectFolder 走 rename + audit_log + UI 确认。

## 4. 已知问题

1. **fs.watch 可靠性**：Windows 下大目录/网络盘可能丢事件；已配置 focus + 30 分钟兜底重扫的机制尚未接入（当前依赖手动「重新扫描」与启动扫描），Phase 6 前补上定时兜底。
2. **扫描进度提示**：全量扫描无 UI 进度条（初始扫描在后台静默跑完推送 file:changed），大目录首次扫描时 Library 可能短暂空；后续加 index:progress 事件。
3. **thumbnail 对 HEIC/SVG**：nativeImage 对 SVG 支持有限（返回空则显示类型图标，安全降级）。
4. **Move 跨盘**：EXDEV 直接报错不降级为 copy+delete（刻意：copy+delete 有残留风险，宁缺毋滥）。

## 5. 验收对照（product.md §10 / roadmap Phase 3）

- 桌面文件加入 Project 原位置不变：✅（哈希断言自 Phase 1 持续覆盖）
- 文件被移动 → Missing → 重定位恢复且关联不丢：✅（单测覆盖 relocate 全流程）
- 删除项目不删真实文件：✅（软删除语义）
- 写操作二次确认：✅（UI 确认 + audit_log）
- 红线：破坏性操作零事故：✅（生产代码无删除操作）

## 6. 下一阶段建议

1. **实机验证**：设置里添加桌面/下载/截图监控 → 首页收件箱出现新文件 → 加入项目 → 文件库网格/列表 + 过滤 + 搜索 → 手动移动文件后重定位 → 审计日志有记录。
2. 补定时兜底重扫（focus + 30 分钟轻量比对，architecture 6.3 的承诺）。
3. **Phase 4（Tasks）**：任务 CRUD、Today（逾期滚入 + 一键处理）、任务关联文件，打通 Flow B。
