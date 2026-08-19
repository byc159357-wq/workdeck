# Workdeck Phase 13 交付报告（LLM 项目总结）

> 日期：2026-08-16 16:05（GMT+8）
> 范围：AI 页「总结」动作升级为 LLM 生成（配置了时），上下文打包进 prompt，本地统计兜底

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **ai-summary.ts**（纯函数，可单测） | `buildLocalSummary`：本地统计兜底文本（任务/逾期/近期截止/笔记/文件）；`buildPromptContext`：结构化事实行（给 LLM 的上下文，含 3 天内截止任务标题） |
| **IPC ai:summarize** | main 侧收集项目上下文（进行中/逾期/3 天内截止任务、笔记数、文件数）→ 已配 LLM 则 `client.summarize(prompt)` 生成（失败自动回退）；未配 → 本地统计兜底；返回 `{ text, source: 'llm' | 'rules' }` |
| **AI 页「总结」接入** | summarize 动作改走 ai:summarize；LLM 生成时前缀「（LLM 生成）」；渲染层不再自己拼统计（逻辑收口 main，双路径一致） |
| 上下文设计 | prompt 只喂结构化事实（不喂原始文件），保证数据最小化 + 可追溯 |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npx vitest run` | ✅ **113/113**（14 文件，Phase 13 新增 5 例） |
| 构建 + 冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 13 新增单测：buildLocalSummary（统计项/逾期警告/近期截止/零逾期优雅）、buildPromptContext（每行一个事实/空截止省略）。

## 3. 已知问题 / 边界

1. **本环境 npm run test 异常**：npm scripts 的 cmd 包装偶发无输出失败（与 npm install 被文件系统层拦属同类环境问题）；用 `npx vitest run` 或 system node 直跑 `node_modules/vitest/vitest.mjs run` 均正常（113/113 稳定）。
2. LLM 总结质量依赖模型；弱模型/长上下文时可能啰嗦，但失败会自动回退本地统计，不影响使用。
3. 总结上下文目前只含任务/笔记/文件的数量级 + 近期截止标题，不含文件内容（隐私优先）。

## 4. 下一步建议

1. **实机验证 LLM 全链路**：设置页填 Key → 测试连接 → AI 页输入"总结"看 LLM 生成的叙事性摘要（带「LLM 生成」标记）。
2. 后续可选：AI 面板多轮对话（基于当前项目上下文）、一键生成周报、智能任务建议。
3. 长期：视觉打磨 / 实机验收 / 发布落地。
