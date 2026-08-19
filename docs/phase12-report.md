# Workdeck Phase 12 交付报告（LLM 接入框架）

> 日期：2026-08-16 15:00（GMT+8）
> 范围：OpenAI 兼容 Provider、safeStorage 加密配置、智能解析（LLM 优先规则兜底）

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **OpenAiCompatClient**（ai-provider.ts） | OpenAI 兼容 chat/completions 客户端（fetch 可注入 mock）：**意图 JSON 解析**（system prompt 约束输出动作 JSON + 日期规则）、**项目总结**、错误处理（HTTP 非 2xx 抛错）、非法 action 兜底 search、置信度钳制 0-1、代码块/散文包裹剥离（extractJson）；**兼容本地 Ollama**（/v1 端点、免 Key） |
| **AiConfigService**（ai-config.service.ts） | 配置存 settings 表：provider（off/openai-compat/ollama）/ baseUrl / model；**API Key 用 Electron safeStorage（Windows DPAPI）加密存储**（base64 落库，明文永不落库）；加密器可注入（headless/测试环境可用）；显式清 Key（apiKey: null）；buildClient 装配（off→null、openai 无 Key→null、ollama→免 Key client） |
| IPC | ai:query（**LLM 优先 → 失败自动回退规则引擎**，返回 source 标记）、ai:configGet/configSave、ai:test（测试连接） |
| **设置页 AI 配置卡** | 引擎三选（关闭/OpenAI 兼容/本地 Ollama）+ Base URL + 模型 + Key（password 输入，显示"已保存"占位）+ **测试连接** + 保存/清除 Key |
| **AI 页智能解析** | 改用 ai.query：解析来源徽标（「LLM 解析」/「规则解析（离线）」）；未配置引擎时完全退化为 Phase 8 离线行为 |

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **108/108**（13 文件，新增 13 例） |
| 构建 + 冒烟 | `npm run smoke` | ✅ `[WORKDECK-SMOKE] OK` |

Phase 12 新增单测：extractJson（纯 JSON/代码块/散文/垃圾）、parseIntent（请求体/Auth 头/响应解析/Ollama 免 Key/HTTP 401/非法 action 兜底/置信度钳制）、summarize、AiConfigService（默认值/加解密往返/**明文不落库**/清 Key/buildClient 三种装配）。

## 3. 已知问题 / 边界

1. **真 LLM 未实机验证**：客户端逻辑全 mock 单测覆盖，但未连真实 API 跑通（无 Key）。少爷在设置页填入 Key + 「测试连接」即可验证端到端。
2. safeStorage 不可用环境的降级：直接 base64 存储（可读性差，但非加密）——仅极端环境，Windows 正常 DPAPI。
3. 意图解析 prompt 依赖模型遵循 JSON 指令；弱模型可能输出解析失败 → 自动回退规则引擎（source 会显示「规则解析」），不会崩溃。
4. 项目总结（summarize 的 LLM 版）尚未接入 AI 页的「总结」动作（当前仍用本地统计拼接）；后续可切 LLM 生成。

## 4. 下一步建议

1. **实机验证 LLM**：设置页选 OpenAI 兼容 → 填 Key/Base URL/模型 → 测试连接 → AI 页输入自然语言看「LLM 解析」徽标 + 更高意图准确性。
2. 后续可做：LLM 项目总结接入、多轮对话面板、AI 上下文压缩（把两级上下文打包进 prompt）。
3. 长期路线不变：视觉打磨 / 实机验收 / 发布落地。
