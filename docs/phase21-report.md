# Workdeck Phase 21 交付报告（LLM 多提供商支持）

> 日期：2026-08-16 23:05（GMT+8）
> 范围：扩展 AI 设置页模型列表，覆盖 GLM / DeepSeek / OpenAI / Moonshot / Qwen / SiliconFlow / Ollama / 自定义 8 种主流提供商

---

## 1. 实际完成项

### A. 提供商配置（`src/shared/llm-providers.ts`）

新增 8 种 OpenAI 兼容提供商配置：

| 提供商 | Base URL | 模型清单 |
|--------|----------|----------|
| **智谱 GLM** | `https://open.bigmodel.cn/api/paas/v4` | GLM-4.7-Flash / 4.6 / 4.5 / 4.5-Air / 4.5-Flash / 4-Plus / 4-Flash / 4-Air / Z1-Flash |
| **DeepSeek** | `https://api.deepseek.com/v1` | deepseek-chat / deepseek-reasoner / deepseek-coder |
| **OpenAI** | `https://api.openai.com/v1` | gpt-4o / 4o-mini / 4-turbo / 3.5-turbo / o1 / o1-mini / o3-mini |
| **Moonshot（Kimi）** | `https://api.moonshot.cn/v1` | moonshot-v1-8k / 32k / 128k / auto |
| **通义千问 Qwen** | `https://dashscope.aliyuncs.com/compatible-mode/v1` | qwen-plus / turbo / max / coder-plus / vl-max |
| **SiliconFlow** | `https://api.siliconflow.cn/v1` | Qwen2.5-72B / DeepSeek-V3 / glm-4-9b |
| **本地 Ollama** | `http://localhost:11434/v1` | llama3.2 / qwen2.5 / mistral-nemo / gemma2 / deepseek-r1 / llava |
| **自定义** | （手动填） | （手动填） |

每个 provider 带 `note` 简短说明（适用场景/特点）。

辅助函数：
- `findProvider(id)` — 按 id 查找
- `matchProviderByBaseUrl(url)` — 按 Base URL 推断（重启时反推 UI 状态）

### B. SettingsPage UI 升级

- 新增**提供商下拉**（`providerId` state）：选提供商自动填 Base URL + 切换解析引擎（openai-compat 或 ollama）+ 选预设模型
- **模型下拉**：当提供商有模型清单时显示为 `<select>`（含"自定义…"选项）；选中未知模型自动切换为输入框
- 加载时**智能匹配**：用 `matchProviderByBaseUrl` 反推历史保存的 Base URL 对应的提供商

## 2. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | vitest | ✅ **131/131**（16 文件） |

## 3. 兼容性 / 改动说明

- **接口完全不变**（`AiConfig` 仍只存 baseUrl/model/apiKey/provider，不新增字段）
- `providerId` 仅 UI 临时 state，**不持久化**
- 现有用户配置 GLM（截图中的 `https://open.bigmodel.cn/api/paas/v4` + `GLM-4.7-Flash`）重新打开 → 自动识别为 `glm` 提供商，UI 重置为匹配状态
- 切换 Ollama 时 `provider` 自动设为 `'ollama'`；其他 openai-compat 提供商设为 `'openai-compat'`（架构不变）

## 4. 实机验证

1. 设置 → AI 智能解析 → 解析引擎选"OpenAI 兼容 API"
2. **提供商**下拉选"智谱 GLM" → Base URL 自动填入 GLM 端点 + 模型下拉出现 GLM 全系列
3. 切到"DeepSeek" → Base URL 换为 deepseek 端点 + 模型下拉换
4. 切"自定义" → 模型字段变回输入框
5. 现有配置（`https://open.bigmodel.cn/...`）→ 重启应用 → UI 自动识别为 GLM 提供商