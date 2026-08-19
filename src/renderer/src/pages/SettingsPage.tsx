import { useEffect, useState } from 'react'
import type { AiConfig, AiProviderKind, Density, UpdateStatus, Wallpaper, WatchedFolder } from '../../../shared/types'
import { LLM_PROVIDERS, findProvider, matchProviderByBaseUrl } from '../../../shared/llm-providers'
import { useAppStore } from '../store'
import { Badge, Button, EmptyState } from '../components/ui'
import { Plus, Trash, FileArrowUp, ArrowClockwise, DownloadSimple, Play, Sparkle, FloppyDisk, TestTube, XCircle } from '@phosphor-icons/react'

const WALLPAPERS: Array<{ id: Wallpaper; label: string; desc: string }> = [
  { id: 'none', label: '无（纯深色）', desc: '默认背景，最克制' },
  { id: 'aurora', label: '极光', desc: '紫绿光晕，玻璃感最佳' },
  { id: 'dusk', label: '暮色', desc: '金橙紫暮光' },
  { id: 'midnight', label: '午夜', desc: '蓝黑渐变，最低调' },
  { id: 'porcelain', label: '瓷白（浅色系）', desc: '粉彩蓝紫白，明亮干净' },
  { id: 'dawn', label: '晨光（浅色系）', desc: '暖金粉与天蓝，柔和清新' },
  { id: 'spring', label: '春色（浅色系）', desc: '薄荷绿与浅蓝，轻快自然' }
]

const DENSITIES: Array<{ id: Density; label: string; desc: string }> = [
  { id: 'comfortable', label: '宽松（Comfortable）', desc: '宽敞：首页欢迎区、首次引导' },
  { id: 'default', label: '默认（Default）', desc: '标准：项目 / 首页 / Markdown' },
  { id: 'compact', label: '紧凑（Compact）', desc: '密集：文件库 / 日历 / 命令面板' }
]

const KIND_LABELS: Record<string, string> = {
  desktop: '桌面',
  downloads: '下载',
  screenshots: '截图',
  custom: '自定义'
}

export function SettingsPage() {
  const density = useAppStore((s) => s.density)
  const setDensity = useAppStore((s) => s.setDensity)
  const wallpaper = useAppStore((s) => s.wallpaper)
  const setWallpaper = useAppStore((s) => s.setWallpaper)
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const watchedFolders = useAppStore((s) => s.watchedFolders)
  const auditRows = useAppStore((s) => s.auditRows)
  const loadWatched = useAppStore((s) => s.loadWatched)
  const addWatched = useAppStore((s) => s.addWatched)
  const removeWatched = useAppStore((s) => s.removeWatched)
  const scanWatched = useAppStore((s) => s.scanWatched)
  const loadAudit = useAppStore((s) => s.loadAudit)
  const updateStatus = useAppStore((s) => s.updateStatus)
  const checkForUpdates = useAppStore((s) => s.checkForUpdates)
  const downloadUpdate = useAppStore((s) => s.downloadUpdate)
  const installUpdate = useAppStore((s) => s.installUpdate)
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.workdeck.app.version().then(setVersion)
    void loadWatched()
    void loadAudit()
  }, [loadWatched, loadAudit])

  const addFolder = async () => {
    const folder = await window.workdeck.file.pickFolder()
    if (!folder) return
    await addWatched(folder, 'custom')
  }

  return (
    <main className="workspace">
      <h1>设置</h1>
      <div className="sub">监控目录、显示密度、操作审计</div>

      <div className="card">
        <div className="card-head">
          <h3>监控目录</h3>
          <button className="btn btn-secondary btn-sm" onClick={() => void addFolder()}>
            <Plus size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
            添加目录
          </button>
        </div>
        {watchedFolders.length === 0 ? (
          <EmptyState
            icon={<FileArrowUp size={40} weight="thin" />}
            title="还没有监控目录"
            hint="添加后，目录里的新文件会自动进入收件箱"
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {watchedFolders.map((w: WatchedFolder) => (
              <div key={w.id} className="file-row">
                <span className="file-icon">
                  {w.kind === 'desktop' ? '桌' : w.kind === 'downloads' ? '载' : w.kind === 'screenshots' ? '截' : '自'}
                </span>
                <span className="file-main">
                  <div className="file-name">{w.path}</div>
                  <div className="file-meta">{KIND_LABELS[w.kind]}</div>
                </span>
                <span className="file-actions">
                  <button className="mini-btn" onClick={() => void scanWatched(w.path)}>
                    重新扫描
                  </button>
                  <button
                    className="mini-btn danger"
                    title="移除监控（不删除文件）"
                    onClick={() => {
                      if (confirm(`移除监控目录「${w.path}」？只停止监控，不删除任何文件。`)) {
                        void removeWatched(w.id)
                      }
                    }}
                  >
                    <Trash size={13} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>显示密度</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {DENSITIES.map((d) => (
            <div
              key={d.id}
              className={`file-row ${density === d.id ? 'selected' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => void setDensity(d.id)}
            >
              <span className="file-main">
                <div className="file-name">{d.label}</div>
                <div className="file-meta">{d.desc}</div>
              </span>
              {density === d.id && <Badge kind="accent">当前</Badge>}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>主题</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(
            [
              { id: 'dark', label: '深色', desc: '默认玻璃深色，低光环境舒适' },
              { id: 'light', label: '浅色', desc: '明亮浅色，适合日间' }
            ] as const
          ).map((t) => (
            <div
              key={t.id}
              className={`file-row ${theme === t.id ? 'selected' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => void setTheme(t.id)}
            >
              <span className="file-main">
                <div className="file-name">{t.label}</div>
                <div className="file-meta">{t.desc}</div>
              </span>
              {theme === t.id && <Badge kind="accent">当前</Badge>}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>壁纸背景</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {WALLPAPERS.map((w) => (
            <div
              key={w.id}
              className={`file-row ${wallpaper === w.id ? 'selected' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => void setWallpaper(w.id)}
            >
              <span className="file-main">
                <div className="file-name">{w.label}</div>
                <div className="file-meta">{w.desc}</div>
              </span>
              {wallpaper === w.id && <Badge kind="accent">当前</Badge>}
            </div>
          ))}
          <div className="file-meta">应用内壁纸层（渐变光晕），透过半透明玻璃卡片透出</div>
        </div>
      </div>

      <AiSettingsCard />

      <div className="card">
        <div className="card-head">
          <h3>操作审计（最近 50 条）</h3>
        </div>        {auditRows.length === 0 ? (
          <div className="file-meta" style={{ padding: 'var(--space-2) 0' }}>
            暂无记录。移动文件等写操作会自动记录到这里。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {auditRows.map((a) => (
              <div key={a.id} className="file-row" style={{ minHeight: 0, padding: 'var(--space-1) var(--space-2)' }}>
                <span className="file-meta" style={{ minWidth: 130 }}>{a.ts}</span>
                <span className="file-name" style={{ minWidth: 90 }}>{a.action}</span>
                <span className="file-meta" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {a.detail}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>关于与更新</h3>
          <button className="btn btn-secondary btn-sm" onClick={() => void checkForUpdates()}>
            <ArrowClockwise size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
            检查更新
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="file-meta">Workdeck v{version} · Windows 本地优先个人工作台 · MVP 0.2</div>
          <div className="file-row" style={{ minHeight: 0, padding: '0.5rem 0.5rem' }}>
            <span className="file-main">
              <div className="file-name">{updateLabel(updateStatus)}</div>
              <div className="file-meta">{updateHint(updateStatus)}</div>
            </span>
            <span className="file-actions">
              {updateStatus.state === 'available' && (
                <button className="mini-btn" onClick={() => void downloadUpdate()}>
                  <DownloadSimple size={13} style={{ marginRight: 2, verticalAlign: -2 }} />
                  下载
                </button>
              )}
              {updateStatus.state === 'downloaded' && (
                <button className="mini-btn" onClick={() => void installUpdate()}>
                  <Play size={13} style={{ marginRight: 2, verticalAlign: -2 }} />
                  重启安装
                </button>
              )}
            </span>
          </div>
        </div>
      </div>
    </main>
  )
}

function updateLabel(s: UpdateStatus): string {
  switch (s.state) {
    case 'idle':
      return '更新：未检查'
    case 'checking':
      return '正在检查更新…'
    case 'available':
      return `发现新版本 v${s.version}`
    case 'not-available':
      return '已是最新版本'
    case 'downloading':
      return `正在下载更新… ${s.percent}%`
    case 'downloaded':
      return `更新已就绪（v${s.version}）`
    case 'error':
      return '检查更新失败'
  }
}

function updateHint(s: UpdateStatus): string {
  switch (s.state) {
    case 'idle':
    case 'not-available':
      return '发布源未配置时检查会静默失败，不影响使用'
    case 'error':
      return s.message
    case 'available':
      return '下载后将在退出时自动安装'
    default:
      return '自动更新（electron-updater）'
  }
}

/* ============ AI provider configuration ============ */
const PROVIDER_OPTIONS: Array<{ id: AiProviderKind; label: string; hint: string }> = [
  { id: 'off', label: '关闭（规则解析，离线）', hint: '本地规则引擎，无需网络' },
  { id: 'openai-compat', label: 'OpenAI 兼容 API', hint: 'OpenAI / DeepSeek / 各类中转，需 API Key' },
  { id: 'ollama', label: '本地 Ollama', hint: 'http://localhost:11434/v1，无需 Key' }
]

function AiSettingsCard() {
  const pushToast = useAppStore((s) => s.pushToast)
  const [provider, setProvider] = useState<AiProviderKind>('off')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)
  /** Provider preset id (glm / deepseek / openai / moonshot / qwen / siliconflow / ollama / custom).
   *  Drives Base URL + model dropdown. Not persisted — a fresh match is derived
   *  from the saved Base URL on load. */
  const [providerId, setProviderId] = useState<string>('custom')

  useEffect(() => {
    void window.workdeck.ai.configGet().then((cfg: AiConfig) => {
      setProvider(cfg.provider)
      setBaseUrl(cfg.baseUrl)
      setModel(cfg.model)
      // Derive provider preset from saved baseUrl so the UI re-matches on load.
      const matched =
        cfg.provider === 'ollama'
          ? 'ollama'
          : matchProviderByBaseUrl(cfg.baseUrl)?.id ?? 'custom'
      setProviderId(matched)
      setHasKey(cfg.hasApiKey)
    })
  }, [])

  const save = async () => {
    await window.workdeck.ai.configSave({
      provider,
      baseUrl,
      model,
      apiKey: apiKey.trim() ? apiKey.trim() : undefined
    })
    setApiKey('')
    setHasKey(true)
    pushToast('success', 'AI 配置已保存')
  }

  const clearKey = async () => {
    await window.workdeck.ai.configSave({ provider, baseUrl, model, apiKey: null })
    setHasKey(false)
    pushToast('info', 'API Key 已清除')
  }

  const test = async () => {
    // Pre-check: OpenAI-compatible providers must have a key (saved or just typed)
    if (provider === 'openai-compat' && !apiKey.trim() && !hasKey) {
      setTestResult('请先填入 API Key，再测试连接')
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const r = await window.workdeck.ai.test({
        provider,
        baseUrl,
        model,
        apiKey: apiKey.trim() || undefined
      })
      if (r.ok) setTestResult(`连接成功：${r.reply}`)
      else {
        // HTTP 401 = auth failed. Add an actionable hint about provider/key mismatch.
        const errText = r.error ?? '未知错误'
        const is401 = /401/.test(errText)
        setTestResult(
          is401
            ? `${errText}\n\n排查：① Base URL 与 API Key 必须属于同一平台；② Key 是否复制完整（前后无空格/换行）；③ Key 是否已过期或被禁用`
            : errText
        )
      }
    } catch (err) {
      setTestResult(`连接失败：${String(err)}`)
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>
          <Sparkle size={15} style={{ marginRight: 4, verticalAlign: -2 }} />
          AI 智能解析（LLM）
        </h3>
        <span className="file-meta">未配置时自动使用本地规则引擎</span>
      </div>

      <div className="field">
        <span className="label">解析引擎</span>
        <div className="color-row">
          {PROVIDER_OPTIONS.map((o) => (
            <button
              key={o.id}
              className={`tab ${provider === o.id ? 'active' : ''}`}
              style={{ borderBottom: 'none', borderRadius: 'var(--radius-pill)', padding: '0.25rem 0.75rem' }}
              onClick={() => setProvider(o.id)}
              title={o.hint}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {provider !== 'off' && (
        <>
          <div className="field">
            <span className="label">提供商</span>
            <select
              className="input"
              value={providerId}
              onChange={(e) => {
                const id = e.target.value
                setProviderId(id)
                const p = findProvider(id)
                if (p) {
                  if (p.id === 'ollama') {
                    setProvider('ollama')
                    if (p.baseUrl) setBaseUrl(p.baseUrl)
                  } else {
                    setProvider('openai-compat')
                    if (p.baseUrl) setBaseUrl(p.baseUrl)
                  }
                  if (p.models.length && !p.models.includes(model)) {
                    setModel(p.models[0])
                  }
                }
              }}
            >
              {LLM_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {(() => {
              const p = findProvider(providerId)
              return p?.note ? (
                <div className="file-meta" style={{ marginTop: 4 }}>{p.note}</div>
              ) : null
            })()}
          </div>

          <div className="field">
            <span className="label">Base URL</span>
            <input
              className="input"
              value={baseUrl}
              placeholder="https://api.openai.com/v1 或 http://localhost:11434/v1"
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>
          <div className="field">
            <span className="label">模型</span>
            {(() => {
              const p = findProvider(providerId)
              const hasList = !!p && p.models.length > 0
              if (!hasList) {
                return (
                  <input
                    className="input"
                    value={model}
                    placeholder={provider === 'ollama' ? 'llama3.1' : 'gpt-4o-mini'}
                    onChange={(e) => setModel(e.target.value)}
                  />
                )
              }
              const known = p!.models.includes(model)
              return (
                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <select
                    className="input"
                    style={{ flex: 1, minWidth: 0 }}
                    value={known ? model : '__custom'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom') setModel(e.target.value)
                    }}
                  >
                    {p!.models.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                    <option value="__custom">自定义…</option>
                  </select>
                  {!known && (
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 0 }}
                      value={model}
                      placeholder="输入自定义模型名"
                      onChange={(e) => setModel(e.target.value)}
                    />
                  )}
                </div>
              )
            })()}
          </div>
          {provider === 'openai-compat' && (
            <div className="field">
              <span className="label">API Key（safeStorage 加密存储）</span>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <input
                  className="input"
                  type="password"
                  style={{ flex: 1, minWidth: 0 }}
                  value={apiKey}
                  placeholder={hasKey ? '••••••••（已保存，留空则不修改）' : '粘贴 API Key（不限格式）'}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                {hasKey && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void clearKey()}
                    style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  >
                    <XCircle size={13} style={{ marginRight: 2, verticalAlign: -2 }} />
                    清除
                  </Button>
                )}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 'var(--space-2)' }}>
            <Button variant="primary" size="sm" onClick={() => void save()}>
              <FloppyDisk size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
              保存配置
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void test()} disabled={testing}>
              <TestTube size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
              {testing ? '测试中…' : '测试连接'}
            </Button>
          </div>
          {testResult && (
            <div className="file-meta" style={{ marginTop: 8 }}>{testResult}</div>
          )}
        </>
      )}
    </div>
  )
}
