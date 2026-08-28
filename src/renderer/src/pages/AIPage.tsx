import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import {
  Plus, MagnifyingGlass, PushPin, ChatDots, Robot, CircleNotch,
  PaperPlaneTilt, X, CheckCircle, Wrench, ArrowRight, ChatCircleDots,
  Package, Clock, Gear, Play, GitBranch, Globe, Files, Stop, Copy, Trash, ShieldCheck
} from '@phosphor-icons/react'
import type { HermesStreamEvent, AgentProviderInfo } from '../../../shared/types'
import { Select, type SelectOption } from '../components/ui'
import { useAppStore } from '../store'

const SESSION_KEY = 'wd_agent_sessions_v1'
const MODEL_KEY = 'wd_agent_model'
const TOOL_KEY = 'wd_agent_tool'
const RELOAD_HINT = '未检测到 Hermes，请确认已安装本地 Agent.'

/** 兜底模型清单：未连上所选 AI 软件/离线时用，避免下拉为空。真正可选
 *  模型以主进程 agent.modelList() 返回的实时清单为准并覆盖之。 */
const FALLBACK_MODELS: SelectOption[] = [
  { value: 'longcat-2.0-free', label: 'Longcat 2.0 Free' },
  { value: 'longcat-2.0-ultra', label: 'Longcat 2.0 Ultra' },
  { value: 'default', label: '默认模型' }
]

/** 可接入的外部 AI 软件。真正的清单由主进程 agent.listProviders 提供；
 *  这里仅作兜底（未拿到后端前/离线时），避免切换器空白。 */
const FALLBACK_TOOLS: AgentProviderInfo[] = [
  { id: 'hermes', name: 'Hermes', kind: 'external', detail: '本地自主 Agent · 多步执行 / 工具调用 / 权限确认', available: true },
  { id: 'trae', name: 'Trae', kind: 'pending', detail: 'AI 编程 / UI 生成', available: false, note: '待接入' },
  { id: 'workbuddy', name: 'WorkBuddy', kind: 'pending', detail: 'AI 助手', available: false, note: '待接入' }
]
const toolName = (id: string, list: AgentProviderInfo[]) =>
  (list.find((t) => t.id === id) ?? FALLBACK_TOOLS.find((t) => t.id === id))?.name ?? 'Hermes'

/** 本地技能项：点按即把对应能力的目标填进问答框并发起新会话。 */
const SKILLS: { id: string; icon: ReactNode; name: string; desc: string; prompt: string }[] = [
  { id: 'multi-edit', icon: <Files size={14} />, name: '多文件编辑', desc: '同时修改项目中的多个文件', prompt: '请对当前项目做多文件编辑：' },
  { id: 'run-tests', icon: <Play size={14} />, name: '测试运行', desc: '在项目内运行测试并汇总结果', prompt: '请在当前项目运行测试：' },
  { id: 'git-ops', icon: <GitBranch size={14} />, name: 'Git 操作', desc: '执行提交、分支、日志等 Git 命令', prompt: '请在当前项目执行 Git 操作：' },
  { id: 'web-fetch', icon: <Globe size={14} />, name: 'Web 抓取', desc: '抓取网页并提炼要点', prompt: '请抓取并总结这个网页的内容：' }
]

type StepTag = 'tool' | 'text' | 'error' | 'permission'
interface Step {
  id: string
  tag: StepTag
  text: string
  requestId?: string
}
interface Msg {
  id: string
  role: 'user' | 'agent'
  text?: string
  status?: string
  steps?: Step[]
  ts: number
}
interface Session {
  id: string
  title: string
  pinned?: boolean
  msgs: Msg[]
  ts: number
}

let uid = 0
const nid = () => `m${Date.now().toString(36)}_${++uid}`
const snid = () => `s${Date.now().toString(36)}_${++uid}`

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    const arr = raw ? (JSON.parse(raw) as Session[]) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}
function saveSessions(list: Session[]) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(list))
  } catch {
    /* ignore quota errors */
  }
}
function loadModel(): string {
  try {
    // Keep whatever was stored — real model ids come from the connected
    // software (e.g. "nous:meituan/longcat-2.0:free") and must survive reloads;
    // the roster effect re-aligns if the id no longer exists.
    return localStorage.getItem(MODEL_KEY) || FALLBACK_MODELS[0].value
  } catch {
    return FALLBACK_MODELS[0].value
  }
}
function loadTool(): string {
  try {
    const v = localStorage.getItem(TOOL_KEY)
    // Keep whatever was selected (built-in ids or user-registered agent-* ids).
    return v && v !== 'undefined' ? v : 'hermes'
  } catch {
    return 'hermes'
  }
}
function saveTool(v: string) {
  try {
    localStorage.setItem(TOOL_KEY, v)
  } catch {
    /* ignore quota errors */
  }
}

function sessionTitle(first: string): string {
  const t = first.trim()
  return t.length > 22 ? t.slice(0, 22) + '…' : t
}
const modelLabel = (id: string, opts: SelectOption[]) => {
  const m = opts.find((o) => o.value === id)
  return (m?.shortLabel ?? m?.label) ?? id
}

export function AIPage() {
  const setModule = useAppStore((s) => s.setModule)

  const [sessions, setSessions] = useState<Session[]>(loadSessions)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [input, setInput] = useState('')
  const [hermesOk, setHermesOk] = useState<boolean | null>(null)
  const [tab, setTab] = useState<'sessions' | 'skills'>('sessions')
  const [modelId, setModelId] = useState<string>(loadModel)
  const [modelOptions, setModelOptions] = useState<SelectOption[]>(FALLBACK_MODELS)
  const [toolId, setToolId] = useState<string>(loadTool)
  const [tools, setTools] = useState<AgentProviderInfo[]>(FALLBACK_TOOLS)
  const [dragId, setDragId] = useState<string | null>(null)

  const activeIdRef = useRef<string | null>(null)
  activeIdRef.current = activeId
  // Always-current view of sessions so async handlers never read a stale closure.
  const sessionsRef = useRef<Session[]>(sessions)
  sessionsRef.current = sessions
  const runIdRef = useRef<string | null>(null)
  const busyRef = useRef(false)
  const stoppedRef = useRef(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // Start a fresh (or prefilled) session and focus the composer.
  const startNew = useCallback((t = '') => {
    setActiveId(null)
    setInput(t)
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [])

  // commit: mutate sessions via a functional updater and persist atomically.
  const commit = useCallback((fn: (prev: Session[]) => Session[]) => {
    setSessions((prev) => {
      const next = fn(prev)
      saveSessions(next)
      return next
    })
  }, [])

  const mutateActive = useCallback(
    (fn: (s: Session) => Session) => {
      commit((prev) => prev.map((s) => (s.id === activeIdRef.current ? fn(s) : s)))
    },
    [commit]
  )
  const mutateRun = useCallback(
    (runId: string, fn: (m: Msg) => Msg) => {
      mutateActive((s) => ({
        ...s,
        msgs: s.msgs.map((m) => (m.id === runId ? fn(m) : m))
      }))
    },
    [mutateActive]
  )

  // Hermes availability + streaming bridge.
  useEffect(() => {
    let alive = true
    const agent = window.workdeck?.agent
    const hermes = window.workdeck?.hermes
    if (!agent) {
      setHermesOk(false)
      return () => { alive = false }
    }
    ;(async () => {
      try {
        const r = await hermes?.check?.()
        if (alive) setHermesOk(r?.available ?? true)
      } catch {
        if (alive) setHermesOk(false)
      }
    })()
    const off = (agent?.onEvent ?? hermes?.onEvent)?.((ev: HermesStreamEvent) => {
      if (!alive) return
      const runId = runIdRef.current
      if (!runId) return
      mutateRun(runId, (m) => {
        const steps = [...(m.steps ?? [])]
        let status: string | undefined = m.status
        switch (ev.type) {
          case 'status':
            status = ev.status
            break
          case 'tool_call':
            steps.push({ id: nid(), tag: 'tool', text: `正在调用 ${ev.name}…` })
            break
          case 'tool_result':
            steps.push({ id: nid(), tag: 'tool', text: `完成 ${ev.name}` })
            break
          case 'permission':
            steps.push({ id: nid(), tag: 'permission', text: ev.message, requestId: ev.requestId })
            break
          case 'text':
            steps.push({ id: nid(), tag: 'text', text: ev.text })
            break
          case 'error':
            status = '出错了'
            steps.push({ id: nid(), tag: 'error', text: ev.message })
            break
          case 'done':
            status = '完成'
            steps.push({ id: nid(), tag: 'text', text: ev.finalText })
            break
          default:
            break
        }
        return { ...m, status, steps }
      })
    })
    return () => {
      alive = false
      off?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load the connectable AI-software roster from the main process.
  useEffect(() => {
    let alive = true
    const list = window.workdeck?.agent?.listProviders
    if (list) {
      list()
        .then((l: AgentProviderInfo[]) => { if (alive && l?.length) setTools(l) })
        .catch(() => { /* keep fallback roster */ })
    }
    return () => { alive = false }
  }, [])

  // Pull the real model roster from the currently selected software (e.g.
  // Hermes ACP) and surface it in the picker, replacing the static fallback.
  useEffect(() => {
    let alive = true
    const ml = window.workdeck?.agent?.modelList
    if (!ml) return () => { alive = false }
    ml({ provider: toolId })
      .then((r: { models?: { id: string; name?: string }[]; currentModelId?: string | null }) => {
        if (!alive) return
        const items: SelectOption[] = (r?.models ?? [])
          .map((m) => {
            const name = m.name || m.id
            // "Nous Portal · anthropic/claude-fable-5" → menu keeps the full
            // name, trigger shows the model part after the separator.
            const sep = name.indexOf(' · ')
            return {
              value: m.id,
              label: name,
              shortLabel: sep > 0 ? name.slice(sep + 3) : name
            }
          })
        if (!items.length) return // keep fallback models
        setModelOptions(items)
        // The selection must always be one of the real options — align it
        // with the software's current model (or the first available one).
        const cur = r?.currentModelId ? String(r.currentModelId) : ''
        setModelId((prev) => {
          if (items.some((o) => o.value === prev)) return prev
          if (cur && items.some((o) => o.value === cur)) return cur
          return items[0].value
        })
      })
      .catch(() => { /* keep fallback models */ })
    return () => { alive = false }
  }, [toolId])

  // Persist the selection whenever it changes (manual pick or roster alignment).
  useEffect(() => {
    try {
      localStorage.setItem(MODEL_KEY, modelId)
    } catch {
      /* ignore */
    }
  }, [modelId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        startNew()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [startNew])

  // Auto-scroll the thread to the latest message as it streams in.
  const msgCount = sessions.find((s) => s.id === activeId)?.msgs.length ?? 0
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [msgCount, activeId])

  const send = async () => {
    const text = input.trim()
    if (!text || busyRef.current) return

    const hermes = window.workdeck?.hermes
    const agent = window.workdeck?.agent
    if (!hermes) {
      setHermesOk(false)
      return
    }

    // Decide the target session from the CURRENT state (no stale closure).
    const hasActive =
      !!activeIdRef.current &&
      sessionsRef.current.some((s) => s.id === activeIdRef.current)
    const sid = hasActive ? activeIdRef.current! : snid()

    const userMsg: Msg = { id: nid(), role: 'user', text, ts: Date.now() }
    const runId = nid()
    const agentMsg: Msg = {
      id: runId,
      role: 'agent',
      status: '思考中…',
      steps: [],
      ts: Date.now()
    }

    commit((prev) => {
      const target = prev.find((s) => s.id === sid)
      if (target) {
        return prev.map((s) =>
          s.id === sid
            ? {
                ...s,
                title: s.msgs.length ? s.title : sessionTitle(text),
                ts: Date.now(),
                msgs: [...s.msgs, userMsg, agentMsg]
              }
            : s
        )
      }
      return [
        ...prev,
        { id: sid, title: sessionTitle(text), msgs: [userMsg, agentMsg], ts: Date.now() }
      ]
    })
    if (!hasActive) setActiveId(sid)

    runIdRef.current = runId
    busyRef.current = true
    stoppedRef.current = false
    setInput('')

    try {
      const finalText = await (agent?.send
        ? agent.send(text, { provider: toolId, model: modelId })
        : hermes.send(text))
      if (stoppedRef.current) return
      mutateRun(runId, (m) => ({
        ...m,
        status: '完成',
        steps: [...(m.steps ?? []), { id: nid(), tag: 'text', text: finalText }]
      }))
    } catch (err) {
      if (stoppedRef.current || !busyRef.current) return
      // Strip Electron's "Error invoking remote method" boilerplate so the
      // bubble shows the actionable message, not the IPC plumbing.
      const clean = String(err).replace(
        /^Error:\s*Error invoking remote method '[^']+':\s*(?:Error:\s*)?/,
        ''
      )
      mutateRun(runId, (m) => ({
        ...m,
        status: '出错了',
        steps: [...(m.steps ?? []), { id: nid(), tag: 'error', text: clean || String(err) }]
      }))
    } finally {
      busyRef.current = false
      runIdRef.current = null
    }
  }

  const stopRun = async (runId: string | null) => {
    stoppedRef.current = true
    busyRef.current = false
    if (runId) mutateRun(runId, (m) => ({ ...m, status: '已停止' }))
    try {
      const agent = window.workdeck?.agent
      if (agent?.stop) await agent.stop({ provider: toolId })
      else await window.workdeck?.hermes?.stop()
    } catch {
      /* ignore */
    }
    runIdRef.current = null
  }

  const removeSession = (id: string) => {
    commit((prev) => prev.filter((s) => s.id !== id))
    if (id === activeId) setActiveId(null)
  }
  const deleteMsg = (msgId: string) => {
    mutateActive((s) => ({ ...s, msgs: s.msgs.filter((m) => m.id !== msgId) }))
  }
  const copyText = async (text?: string) => {
    const t = (text ?? '').trim()
    if (!t) return
    try {
      await navigator.clipboard.writeText(t)
    } catch {
      /* ignore */
    }
  }
  const togglePin = (id: string) => {
    commit((prev) => prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)))
  }
  const reorder = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null)
      return
    }
    commit((prev) => {
      const from = prev.findIndex((s) => s.id === dragId)
      const to = prev.findIndex((s) => s.id === targetId)
      if (from < 0 || to < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
    setDragId(null)
  }
  const pickModel = (v: string) => setModelId(v)
  const pickTool = (v: string) => {
    setToolId(v)
    saveTool(v)
  }

  const active = sessions.find((s) => s.id === activeId) ?? null
  const q = query.trim().toLowerCase()
  const shown = sessions.filter(
    (s) => !q || s.title.toLowerCase().includes(q) || s.msgs.some((m) => m.text?.toLowerCase().includes(q))
  )
  const pinned = shown.filter((s) => s.pinned)
  const normal = shown.filter((s) => !s.pinned)

  const toolOptions: SelectOption[] = tools.map((t) => ({
    value: t.id,
    label: t.kind === 'external' ? t.name : `${t.name} · 待接入`,
    disabled: t.kind !== 'external'
  }))
  const activeTool = tools.find((t) => t.id === toolId) ?? FALLBACK_TOOLS.find((t) => t.id === toolId)
  const activeToolNote = activeTool?.kind === 'external' && !activeTool?.available ? activeTool.note : null

  return (
    <main className="workspace ai-agent">
      <div className="ai-agent-shell">
        {/* ---------- 左：会话 / 技能 / 机器人 ---------- */}
        <aside className="ai-agent-side">
          <div className="ai-agent-side-head">
            <span className={`ai-tab ${tab === 'sessions' ? 'active' : ''}`} onClick={() => setTab('sessions')}>
              <ChatDots size={13} /> 会话
            </span>
            <span className={`ai-tab ${tab === 'skills' ? 'active' : ''}`} onClick={() => setTab('skills')}>
              <Wrench size={13} /> 技能
            </span>
          </div>

          {/* 快捷入口 */}
          <div className="ai-nav">
            <NavItem icon={<ChatCircleDots size={14} />} label="消息平台" onClick={() => setModule('home')} />
            <NavItem icon={<Package size={14} />} label="产物" onClick={() => setModule('library')} />
            <NavItem icon={<Clock size={14} />} label="定时任务" onClick={() => setModule('scenarios')} />
          </div>

          {tab === 'sessions' ? (
            <>
              <button className="ai-new-session" onClick={() => startNew()}>
                <Plus size={15} /> 新建会话
                <span className="ai-new-hint">Ctrl N</span>
              </button>

              <div className="ai-search">
                <MagnifyingGlass size={13} className="ai-search-ico" />
                <input
                  className="palette-input"
                  placeholder="搜索会话…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              {pinned.length > 0 && (
                <div className="ai-side-group">
                  <div className="ai-side-group-title">
                    <PushPin size={11} weight="fill" /> 已置顶
                  </div>
                  {pinned.map((s) => (
                    <SessionRow
                      key={s.id} s={s} active={s.id === activeId}
                      model={modelLabel(modelId, modelOptions)}
                      onOpen={() => setActiveId(s.id)} onPin={() => togglePin(s.id)}
                      onDel={() => removeSession(s.id)} onDragStart={() => setDragId(s.id)} onDrop={reorder}
                    />
                  ))}
                </div>
              )}
              <div className="ai-side-group">
                <div className="ai-side-group-title">会话</div>
                {normal.length === 0 && (
                  <div className="file-meta" style={{ padding: '6px 2px' }}>
                    {sessions.length === 0 ? '还没有会话，新建一个开始吧' : '无匹配结果'}
                  </div>
                )}
                {normal.map((s) => (
                  <SessionRow
                    key={s.id} s={s} active={s.id === activeId}
                    model={modelLabel(modelId, modelOptions)}
                    onOpen={() => setActiveId(s.id)} onPin={() => togglePin(s.id)}
                    onDel={() => removeSession(s.id)} onDragStart={() => setDragId(s.id)} onDrop={reorder}
                  />
                ))}
              </div>
            </>
          ) : (
            <SkillsPanel hermesOk={hermesOk} onUse={(p) => startNew(p)} />
          )}
        </aside>

        {/* ---------- 中：对话线程 ---------- */}
        <section className="ai-agent-main">
          {!active ? (
            <EmptyState ok={hermesOk} tool={toolName(toolId, tools)} onPick={startNew} />
          ) : (
            <div className="ai-thread">
              <div className="ai-thread-title">
                {active.title}
                <span className="file-meta">· {active.msgs.length} 条消息</span>
              </div>
              <div className="ai-thread-scroll" ref={scrollRef}>
                {active.msgs.map((m) =>
                  m.role === 'user' ? (
                    <MessageRow key={m.id} msg={m} onCopy={copyText} onDelete={deleteMsg} />
                  ) : (
                    <AgentRun
                      key={m.id}
                      msg={m}
                      busy={m.id === runIdRef.current}
                      onCopy={copyText}
                      onDelete={deleteMsg}
                      onStop={() => void stopRun(m.id)}
                    />
                  )
                )}
              </div>
            </div>
          )}

          {/* ---------- 底部输入 ---------- */}
          <div className="ai-agent-inputbar">
            <div className="ai-agent-input">
              <input
                ref={inputRef}
                className="palette-input"
                placeholder="输入任务，描述你的目标…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) void send()
                }}
              />
              {!busyRef.current && input.trim() && (
                <button className="ai-send" onClick={() => void send()} aria-label="发送">
                  <PaperPlaneTilt size={15} />
                </button>
              )}
              {!busyRef.current && !input.trim() && (
                <span className="ai-send-busy"><PaperPlaneTilt size={15} /></span>
              )}
              {busyRef.current && (
                <button className="ai-send ai-stop" onClick={() => void stopRun(runIdRef.current)} aria-label="停止">
                  <Stop size={15} weight="fill" />
                </button>
              )}
            </div>
            <div className="ai-inputbar-foot">
              <Select
                value={toolId}
                onChange={pickTool}
                options={toolOptions}
                className="ai-tool-select"
              />
              <Select
                value={modelId}
                onChange={pickModel}
                options={modelOptions}
                className="ai-model-select"
                menuMinWidth={300}
              />
              {(activeToolNote ?? (hermesOk === false ? RELOAD_HINT : null)) && (
                <span className="file-meta">{activeToolNote ?? RELOAD_HINT}</span>
              )}
              <span className="ai-inputbar-actions">
                <button className="ai-ico-btn" title="技能" onClick={() => setTab('skills')}>
                  <Wrench size={14} />
                </button>
                <button className="ai-ico-btn" title="设置" onClick={() => setModule('settings')}>
                  <Gear size={14} />
                </button>
              </span>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

function NavItem({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" className="ai-nav-item" onClick={onClick}>
      <span className="ai-nav-ico">{icon}</span>
      {label}
    </button>
  )
}

function SessionRow({ s, active, model, onOpen, onPin, onDel, onDragStart, onDrop }: {
  s: Session; active: boolean; model: string
  onOpen: () => void; onPin: () => void; onDel: () => void
  onDragStart: () => void; onDrop: (id: string) => void
}) {
  const ago = relTime(s.ts)
  return (
    <button
      className={`ai-session-row ${active ? 'active' : ''} ${s.pinned ? 'pinned' : ''}`}
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart() }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); onDrop(s.id) }}
      onClick={(e) => {
        // Shift+单击：置顶/取消，其余正常打开（参照参考界面交互）
        if (e.shiftKey) { e.preventDefault(); onPin() } else onOpen()
      }}
    >
      <ChatDots size={14} className="ai-session-ico" />
      <span className="ai-session-main">
        <span className="ai-session-title">{s.title}</span>
        <span className="file-meta">
          {model} · {s.msgs.length}条消息 · {ago}
        </span>
      </span>
      <span className="ai-session-actions">
        <span
          className={`ai-sess-act ${s.pinned ? 'on' : ''}`}
          title={s.pinned ? '取消置顶 (Shift+单击)' : '置顶 (Shift+单击)'}
          onClick={(e) => { e.stopPropagation(); onPin(); }}
        >
          <PushPin size={12} weight={s.pinned ? 'fill' : 'regular'} />
        </span>
        <span
          className="ai-sess-act"
          title="删除"
          onClick={(e) => { e.stopPropagation(); onDel(); }}
        >
          <X size={12} />
        </span>
      </span>
    </button>
  )
}

function SkillsPanel({ hermesOk, onUse }: { hermesOk: boolean | null; onUse: (p: string) => void }) {
  return (
    <div className="ai-tools-panel">
      <div className="file-meta" style={{ padding: '0 2px 8px' }}>
        本地技能项由当前 AI 软件执行，点按即把目标发到问答框。
        {hermesOk === false && <span style={{ color: 'var(--danger)' }}>（未检测到 Hermes）</span>}
      </div>
      {SKILLS.map((sk) => (
        <button key={sk.id} type="button" className="ai-tool-card" onClick={() => onUse(sk.prompt)}>
          <span className="ai-tool-ico">{sk.icon}</span>
          <span className="ai-tool-main">
            <span className="ai-tool-name">{sk.name}</span>
            <span className="file-meta">{sk.desc}</span>
          </span>
          <ArrowRight size={14} className="ai-tool-arrow" />
        </button>
      ))}
    </div>
  )
}

function MessageRow({ msg, onCopy, onDelete }: {
  msg: Msg; onCopy: (t?: string) => void; onDelete: (id: string) => void
}) {
  return (
    <div className="ai-msg ai-msg-user">
      <span className="ai-msg-tag">我</span>
      <span className="ai-msg-body">
        {msg.text}
        <span className="ai-msg-actions">
          <button className="ai-msg-act" title="复制" onClick={() => onCopy(msg.text)}>
            <Copy size={12} />
          </button>
          <button className="ai-msg-act" title="删除" onClick={() => onDelete(msg.id)}>
            <Trash size={12} />
          </button>
        </span>
      </span>
    </div>
  )
}

function AgentRun({ msg, busy, onCopy, onDelete, onStop }: {
  msg: Msg; busy: boolean
  onCopy: (t?: string) => void; onDelete: (id: string) => void; onStop: () => void
}) {
  const status = msg.status ?? '执行中…'
  const text = msg.steps?.filter((s) => s.tag === 'text').map((s) => s.text).join('\n')
  const [answered, setAnswered] = useState<Record<string, boolean>>({})
  const answer = async (requestId: string, allow: boolean) => {
    setAnswered((prev) => ({ ...prev, [requestId]: true }))
    try {
      await window.workdeck?.hermes?.respondPermission(requestId, allow)
    } catch {
      /* ignore */
    }
  }
  return (
    <div className={`ai-msg ai-msg-agent ${busy ? 'is-busy' : ''}`}>
      <span className="ai-msg-tag"><Robot size={13} color="var(--accent)" /></span>
      <span className="ai-msg-body">
        <div className="ai-run-head">
          <span className="ai-run-status">
            {busy && <CircleNotch size={12} className="spin" />}
            {status}
          </span>
          <span className="ai-msg-actions">
            {busy && (
              <button className="ai-msg-act" title="停止生成" onClick={onStop}>
                <Stop size={12} weight="fill" />
              </button>
            )}
            <button className="ai-msg-act" title="复制" onClick={() => onCopy(text || `（${status}）`)}>
              <Copy size={12} />
            </button>
            <button className="ai-msg-act" title="删除" onClick={() => onDelete(msg.id)}>
              <Trash size={12} />
            </button>
          </span>
        </div>
        {msg.steps && msg.steps.length > 0 && (
          <div className="ai-run-steps">
            {msg.steps.map((st) => (
              <div
                key={st.id}
                className={`ai-run-step${st.tag === 'error' ? ' is-error' : ''}`}
                role={st.tag === 'error' ? 'alert' : undefined}
              >
                {st.tag === 'tool' && <CheckCircle size={12} color="var(--success)" />}
                {st.tag === 'text' && <span className="ai-run-dot" />}
                {st.tag === 'error' && <X size={12} color="var(--danger)" />}
                {st.tag === 'permission' && <ShieldCheck size={12} color="var(--accent)" />}
                {st.tag === 'permission' && st.requestId && !answered[st.requestId] ? (
                  <span className="ai-perm-wrap">
                    <span className="ai-perm-msg">{st.text}</span>
                    <span className="ai-perm-actions">
                      <button className="btn btn-primary btn-sm" onClick={() => void answer(st.requestId!, false)}>拒绝</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => void answer(st.requestId!, true)}>允许</button>
                    </span>
                  </span>
                ) : (
                  <span className={st.tag === 'text' ? 'ai-run-text' : ''}>{st.text}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </span>
    </div>
  )
}

function EmptyState({ ok, tool, onPick }: { ok: boolean | null; tool: string; onPick: (t: string) => void }) {
  const samples = [
    '读取项目说明，并总结成三点',
    '把这个项目的标题改成渔文化馆',
    '调研竞品并生成一份对比报告'
  ]
  return (
    <div className="ai-empty">
      <div className="ai-brand">WORKDECK AI</div>
      <div className="ai-brand-sub">
        当前接入「{tool}」。可接入更多外部 AI 软件并在底部自由切换。输入一个目标，我会拆解任务、调用工具并校验收成，执行过程实时展示。
      </div>
      {ok === false && (
        <div className="ai-brand-warn" style={{ color: 'var(--danger)' }}>{RELOAD_HINT}</div>
      )}
      <button className="ai-empty-cta" onClick={() => onPick('')}>
        <Plus size={15} weight="bold" /> 开始新对话
      </button>
      <div className="ai-sample-box">
        <div className="ai-sample-cap">例如，你可以让我</div>
        {samples.map((t) => (
          <button key={t} className="ai-sample-card" onClick={() => onPick(t)}>
            <span>{t}</span>
            <ArrowRight size={14} className="ai-sample-arrow" />
          </button>
        ))}
      </div>
    </div>
  )
}

function relTime(ts: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins}分`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}时`
  return `${Math.floor(h / 24)}天`
}