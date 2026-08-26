import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Plus, MagnifyingGlass, PushPin, ChatDots, TerminalWindow, Robot, CircleNotch,
  PaperPlaneTilt, X, CheckCircle, Wrench, CaretDown, ArrowRight
} from '@phosphor-icons/react'
import type { HermesStreamEvent } from '../../../shared/types'

const SESSION_KEY = 'wd_agent_sessions_v1'
const MODEL_LABEL = 'Longcat 2.0 Free'
const RELOAD_HINT = '未检测到 Hermes，请确认已安装本地 Agent.'

type StepTag = 'tool' | 'text' | 'error'
interface Step { id: string; tag: StepTag; text: string }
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

function sessionTitle(first: string): string {
  const t = first.trim()
  return t.length > 22 ? t.slice(0, 22) + '…' : t
}

export function AIPage() {
  const [sessions, setSessions] = useState<Session[]>(loadSessions)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [input, setInput] = useState('')
  const [hermesOk, setHermesOk] = useState<boolean | null>(null)
  const [tab, setTab] = useState<'sessions' | 'tools'>('sessions')

  const activeIdRef = useRef<string | null>(null)
  activeIdRef.current = activeId
  // Always-current view of sessions so async handlers never read a stale closure.
  const sessionsRef = useRef<Session[]>(sessions)
  sessionsRef.current = sessions
  const runIdRef = useRef<string | null>(null)
  const busyRef = useRef(false)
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
    const hermes = window.workdeck?.hermes
    if (!hermes) {
      setHermesOk(false)
      return () => { alive = false }
    }
    ;(async () => {
      try {
        const r = await hermes.check()
        if (alive) setHermesOk(r.available)
      } catch {
        if (alive) setHermesOk(false)
      }
    })()
    const off = hermes.onEvent((ev: HermesStreamEvent) => {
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
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        startNew()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
    setInput('')

    try {
      const finalText = await hermes.send(text)
      mutateRun(runId, (m) => ({
        ...m,
        status: '完成',
        steps: [...(m.steps ?? []), { id: nid(), tag: 'text', text: finalText }]
      }))
    } catch (err) {
      mutateRun(runId, (m) => ({
        ...m,
        status: '出错了',
        steps: [...(m.steps ?? []), { id: nid(), tag: 'error', text: String(err) }]
      }))
    } finally {
      busyRef.current = false
      runIdRef.current = null
    }
  }

  const removeSession = (id: string) => {
    commit((prev) => prev.filter((s) => s.id !== id))
    if (id === activeId) setActiveId(null)
  }
  const togglePin = (id: string) => {
    commit((prev) => prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)))
  }

  const active = sessions.find((s) => s.id === activeId) ?? null
  const q = query.trim().toLowerCase()
  const shown = sessions.filter(
    (s) => !q || s.title.toLowerCase().includes(q) || s.msgs.some((m) => m.text?.toLowerCase().includes(q))
  )
  const pinned = shown.filter((s) => s.pinned)
  const normal = shown.filter((s) => !s.pinned)

  return (
    <main className="workspace ai-agent">
      <div className="ai-agent-shell">
        {/* ---------- 左：会话 / 技能 ---------- */}
        <aside className="ai-agent-side">
          <div className="ai-agent-side-head">
            <span className={`ai-tab ${tab === 'sessions' ? 'active' : ''}`} onClick={() => setTab('sessions')}>
              <ChatDots size={13} /> 会话
            </span>
            <span className={`ai-tab ${tab === 'tools' ? 'active' : ''}`} onClick={() => setTab('tools')}>
              <Wrench size={13} /> 技能
            </span>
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
                    <SessionRow key={s.id} s={s} active={s.id === activeId} onOpen={() => setActiveId(s.id)} onPin={() => togglePin(s.id)} onDel={() => removeSession(s.id)} />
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
                  <SessionRow key={s.id} s={s} active={s.id === activeId} onOpen={() => setActiveId(s.id)} onPin={() => togglePin(s.id)} onDel={() => removeSession(s.id)} />
                ))}
              </div>
            </>
          ) : (
            <div className="ai-tools-panel">
              <div className="file-meta" style={{ padding: '0 2px 8px' }}>
                本地 Agent 已就绪后可在此查看可用能力。
              </div>
              <div className="ai-tool-item"><TerminalWindow size={14} /> 文件读取</div>
              <div className="ai-tool-item"><TerminalWindow size={14} /> 终端执行 <span className="file-meta">（待桥接）</span></div>
              <div className="ai-tool-item"><Wrench size={14} /> Workdeck 业务</div>
            </div>
          )}
        </aside>

        {/* ---------- 中：对话线程 ---------- */}
        <section className="ai-agent-main">
          {!active ? (
            <EmptyState ok={hermesOk} onPick={startNew} />
          ) : (
            <div className="ai-thread">
              <div className="ai-thread-title">
                {active.title}
                <span className="file-meta" style={{ marginLeft: 8 }}>· {active.msgs.length} 条消息</span>
              </div>
              <div className="ai-thread-scroll" ref={scrollRef}>
                {active.msgs.map((m) =>
                  m.role === 'user' ? (
                    <div key={m.id} className="ai-msg ai-msg-user">
                      <span className="ai-msg-tag">我</span>
                      <span className="ai-msg-body">{m.text}</span>
                    </div>
                  ) : (
                    <AgentRun key={m.id} msg={m} busy={m.id === runIdRef.current} />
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
              {busyRef.current && (
                <CircleNotch size={15} className="spin ai-send-busy" />
              )}
            </div>
            <div className="ai-inputbar-foot">
              <span className="ai-model">
                {MODEL_LABEL}
                <CaretDown size={12} />
              </span>
              {hermesOk === false && <span className="file-meta">{RELOAD_HINT}</span>}
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

function SessionRow({ s, active, onOpen, onPin, onDel }: {
  s: Session; active: boolean; onOpen: () => void; onPin: () => void; onDel: () => void
}) {
  const ago = relTime(s.ts)
  return (
    <button className={`ai-session-row ${active ? 'active' : ''}`} onClick={onOpen}>
      <ChatDots size={14} className="ai-session-ico" />
      <span className="ai-session-main">
        <span className="ai-session-title">{s.title}</span>
        <span className="file-meta">
          {MODEL_LABEL} · {s.msgs.length}条消息 · {ago}
        </span>
      </span>
      <span className="ai-session-actions">
        <span
          className={`ai-sess-act ${s.pinned ? 'on' : ''}`}
          title={s.pinned ? '取消置顶' : '置顶'}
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

function AgentRun({ msg, busy }: { msg: Msg; busy: boolean }) {
  const status = msg.status ?? '执行中…'
  return (
    <div className={`ai-msg ai-msg-agent ${busy ? 'is-busy' : ''}`}>
      <span className="ai-msg-tag"><Robot size={13} color="var(--accent)" /></span>
      <span className="ai-msg-body">
        <div className="ai-run-head">
          <span className="ai-run-status">
            {busy && <CircleNotch size={12} className="spin" />}
            {status}
          </span>
        </div>
        {msg.steps && msg.steps.length > 0 && (
          <div className="ai-run-steps">
            {msg.steps.map((st) => (
              <div key={st.id} className="ai-run-step">
                {st.tag === 'tool' && <CheckCircle size={12} color="var(--success)" />}
                {st.tag === 'text' && <span className="ai-run-dot" />}
                {st.tag === 'error' && <X size={12} color="var(--danger)" />}
                <span className={st.tag === 'text' ? 'ai-run-text' : ''}>{st.text}</span>
              </div>
            ))}
          </div>
        )}
      </span>
    </div>
  )
}

function EmptyState({ ok, onPick }: { ok: boolean | null; onPick: (t: string) => void }) {
  const samples = [
    '读取项目说明，并总结成三点',
    '把这个项目的标题改成渔文化馆',
    '调研竞品并生成一份对比报告'
  ]
  return (
    <div className="ai-empty">
      <div className="ai-brand">HERMES AGENT</div>
      <div className="ai-brand-sub">输入一个目标，我会拆解任务、调用工具并校验收成，执行过程实时展示。</div>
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