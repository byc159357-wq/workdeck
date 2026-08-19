# Workdeck Phase 6 交付报告（Command Palette & Search）

> 日期：2026-08-16 11:45（GMT+8）
> 范围：FTS5 本地全文搜索 / 命令面板真搜索 / Wiki 双链 / 定时兜底重扫

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| v5 数据库迁移 | `search_fts` FTS5 虚拟表，**trigram tokenizer**（中文子串搜索的关键；unicode61 对中文是整句分词、单字无效，已实测验证） |
| **SearchService** | 全量重建式 sync（files/notes/tasks/projects 四类，几千行 <1s）；`search()`：**≥3 字符走 FTS5 trigram 短语匹配 + 命中上下文片段截取**，<3 字符自动降级 LIKE 兜底（同样排除 done 任务 / archived 项目） |
| 索引新鲜度 | 文件变更事件 → 增量 rescan → 自动 sync；打开命令面板前先 sync；**focus 防抖 5s 重扫 + 30 分钟定时兜底重扫**（兑现 Phase 3 遗留的 architecture §6.3 承诺） |
| **Command Palette 真搜索** | Ctrl+K：输入 250ms 防抖 → 四类结果分组（文件/笔记/任务/项目，中文标签）；**↑↓ 键盘导航 + Enter 执行 + Esc 关闭**；动作：文件→默认程序打开、笔记→打开 .md、任务→跳到所属项目任务页签、项目→进入项目 |
| **Wiki 双链 [[note]]** | 索引时解析笔记内容中的 `[[标题]]` → 写入 note_links（按标题匹配已有笔记）；预览渲染为高亮链接，**点击在同项目笔记间跳转**（事件委托，安全） |
| IPC | search:query / search:sync / file:openPath（笔记结果打开用），全部入白名单 |

## 2. 未完成项（边界 / 明确推迟）

| 项 | 说明 |
|----|------|
| 反向链接面板 | note_links 已落数据；笔记详情显示「谁链接了我」的 UI 留 Phase 8（AI 上下文）一起做 |
| 搜索结果的丰富展示 | 当前为单行列表（kind 徽标 + 标题 + 片段）；缩略图/时间列待 UI 打磨 |
| 全局命令（新建项目/任务等） | Palette 目前是纯搜索；命令动作（如「新建项目」）Phase 8 AI 输入一并接入 |
| 笔记 outline 侧栏 | outline_json 字段已建，标题树侧栏 UI 留后续 |

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **76/76**（10 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 启动冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 6 新增 8 例（phase6-search.test.ts）：Wiki 链接提取、**中文 trigram 子串搜索**（2/4 字查询）、四类结果命中、LIKE 兜底、done 任务/archived 项目排除、note_links 落表、sync 幂等。

## 4. 已知问题

1. **trigram 索引体积**：中文 trigram 索引膨胀约 3-5 倍（每 3 字符一个 token）。当前库规模无感；若监控目录增长到十万级文件，评估 content= 外部内容表方案。
2. `renderer 全局类型` 在个别 `.then` 参数处需显式标注（workdeck.d.ts 类型解析的环境怪癖，不影响运行时）。
3. 搜索命中片段对超长单行截断为 60 字符，长段内容预览体验一般（够用）。

## 5. 验收对照（roadmap Phase 6）

- 命令面板真搜索（四类 + 键盘操作）：✅
- 离线可用：✅（FTS5 本地索引，无网络依赖）
- 中文可搜：✅（trigram 实测）
- 兜底重扫（focus + 30min）：✅（Phase 3 承诺兑现）
- Wiki 双链：✅（解析 + 落表 + 预览跳转）

## 6. 下一阶段建议

1. **实机验证**：Ctrl+K → 搜中文词（笔记/任务/文件）→ ↑↓ 导航 Enter 执行；笔记里写 `[[另一篇笔记标题]]` → 预览点击跳转；等 30 分钟或重开窗口确认兜底重扫无异常。
2. **Phase 7（Calendar）**：日历排期（scheduled_date 落地）、月/周/议程视图、事件关联项目、ICS 导入导出；同时补 Density 在日历的 Compact 默认策略。
