# Workdeck Phase 14 交付报告（AI 多轮对话）

> 日期：2026-08-16 16:30（GMT+8）
> 范围：AI 页对话助手（基于当前项目/文档上下文的连续问答）

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **ai-chat.ts**（纯函数可测） | `buildChatSystem`：系统提示注入**两级上下文**（项目事实 + 当前文档标题），并内置安全约束（"写操作必须由用户确认，不得声称已执行"）；`buildChatMessages`：system + 最近 8 条历史 + 当前消息组装；`LLM_REQUIRED_HINT`：未配置 LLM 时的离线引导文本 |
| **IPC ai:chat** | payload { messages, text, projectId?, noteId? }；main 侧动态构造项目上下文（复用 buildProjectContextInput：进行中/逾期/3 天截止任务/笔记/文件）+ 当前文档标题 → LLM 多轮回复；**未配置 LLM → 返回引导**；请求失败 → 带诊断信息的提示 |
| **AI 页对话面板** | 上下文卡下方新增对话卡：消息列表（我/AI 气泡 + 来源徽标「LLM 回答/离线引导」）、输入框 Enter 发送、忙碌骨架屏；对话自动携带当前项目与文档上下文 |
| OpenAiCompatClient | 增加 `chatRaw`（多轮消息直通），summarize/parse 复用底层 chat |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `node node_modules/vitest/vitest.mjs run` | ✅ **119/119**（15 文件，Phase 14 新增 6 例） |
| 构建 + 冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 14 新增单测：buildChatSystem（上下文嵌入/写操作约束/空上下文）、buildChatMessages（组装/截断至 8 条/空历史）、LLM_REQUIRED_HINT 引导文案。

## 3. 已知问题 / 边界

1. 对话的上下文是**数量级事实**（任务数/逾期/近期截止标题/文档标题），不包含文件内容与笔记正文——隐私优先，回答深度受限。
2. 无 LLM 配置时对话面板只给引导（离线规则引擎不做聊天）；意图解析卡（下方）保持离线可用。
3. 会话历史仅内存（刷新即失）；需要持久化 + 会话管理可后续加。

## 4. 下一步建议

1. **实机验证对话全链路**：配置 LLM → AI 页输入「这个项目有哪些逾期风险？」→ LLM 基于本地上下文回答；切换项目后问题答案随之变化。
2. 后续可选：对话持久化/会话列表、把对话中的写意图识别接回 Suggest→Confirm（LLM 建议 → 用户确认 → 执行）、一键周报。
3. 长期：视觉打磨 / 实机验收 / 发布落地。
