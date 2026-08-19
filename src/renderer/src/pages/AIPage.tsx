import { useState } from 'react'
import { Sparkle, FolderSimple, FileText, CheckCircle, PaperPlaneTilt } from '@phosphor-icons/react'
import { useAppStore } from '../store'
import { Button, ConfirmModal } from '../components/ui'
import type { AiIntent, ChatMsg } from '../../../shared/types'

const ACTION_LABEL: Record<string, string> = {
  create_task: '创建任务',
  create_event: '新建事件',
  create_note: '新建笔记',
  move_file: '归入项目',
  summarize: '总结',
  search: '搜索'
}

const ACTION_READONLY = new Set(['search', 'summarize'])

export function AIPage() {
  const projects = useAppStore((s) => s.projects)
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  const projectNotes = useAppStore((s) => s.projectNotes)
  const currentNoteId = useAppStore((s) => s.currentNoteId)
  const createTask = useAppStore((s) => s.createTask)
  const pushToast = useAppStore((s) => s.pushToast)
  const openPalette = useAppStore((s) => s.openPalette)
  const selectProject = useAppStore((s) => s.selectProject)

  const [input, setInput] = useState('')
  const [intent, setIntent] = useState<AiIntent | null>(null)
  const [source, setSource] = useState<'llm' | 'rules'>('rules')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const [chatMsgs, setChatMsgs] = useState<ChatMsg[]>([])
  const [chatText, setChatText] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [chatSource, setChatSource] = useState<'llm' | 'rules'>('rules')

  const currentProject = projects.find((p) => p.id === currentProjectId) ?? null
  const currentNote = projectNotes.find((n) => n.id === currentNoteId) ?? null

  const parse = async (text: string) => {
    if (!text.trim()) return
    setBusy(true)
    setSummary(null)
    const r = await window.workdeck.ai.query(text)
    setIntent(r.intent)
    setSource(r.source)
    setBusy(false)
  }

  /** Execute a WRITE intent only through the confirm flow; read intents run directly. */
  const execute = async (i: AiIntent) => {
    if (ACTION_READONLY.has(i.action)) {
      if (i.action === 'search') {
        openPalette(i.params.query ?? '')
      } else {
        await buildSummary(i)
      }
      return
    }
    setConfirming(true) // Suggest → user confirms in the modal
  }

  const buildSummary = async (i: AiIntent) => {
    const name = i.params.target
    const project = name
      ? projects.find((p) => p.name.includes(name))
      : currentProject
    if (!project) {
      setSummary(`未找到项目${name ? `「${name}」` : ''}。请先在左侧选择项目。`)
      return
    }
    const r = await window.workdeck.ai.summarize(project.id)
    setSummary(r.source === 'llm' ? `（LLM 生成）${r.text}` : r.text)
  }

  /** The user confirmed the suggested write action. */
  const confirmWrite = async (i: AiIntent) => {
    const pid = currentProjectId
    if (i.action === 'create_task') {
      await createTask({
        projectId: pid,
        title: i.params.title ?? '未命名任务',
        dueDate: i.params.date ?? null
      })
    } else if (i.action === 'create_event') {
      const date = i.params.date ?? new Date().toISOString().slice(0, 10)
      await window.workdeck.calendar.create({
        title: i.params.title ?? '未命名事件',
        startAt: `${date}T09:00:00`,
        endAt: `${date}T10:00:00`,
        projectId: pid
      })
      pushToast('success', '事件已创建')
    } else if (i.action === 'create_note') {
      const created = await window.workdeck.note.create(pid)
      if (created) pushToast('success', `已新建笔记：${created.title}`)
    } else if (i.action === 'move_file') {
      await moveIntoProject(i)
    }
  }

  const moveIntoProject = async (i: AiIntent) => {    const fileQuery = i.params.fileName
    const projectName = i.params.projectName
    if (!fileQuery || !projectName) return
    const target = projects.find((p) => p.name.includes(projectName))
    if (!target) {
      pushToast('error', `未找到项目「${projectName}」`)
      return
    }
    const hits = await window.workdeck.library.list({ query: fileQuery, limit: 5 })
    if (hits.length === 0) {
      pushToast('error', `未找到文件「${fileQuery}」`)
      return
    }
    const file = hits[0]
    await window.workdeck.file.addReference(target.id, file.path)
    await window.workdeck.inbox.markHandled(file.id)
    await selectProject(target.id)
    pushToast('success', `已将「${file.name}」归入「${target.name}」（文件未移动）`)
  }

  /** Multi-turn chat grounded in the current project/document context. */
  const sendChat = async () => {
    const text = chatText.trim()
    if (!text || chatBusy) return
    const next = [...chatMsgs, { role: 'user' as const, content: text }]
    setChatMsgs(next)
    setChatText('')
    setChatBusy(true)
    try {
      const r = await window.workdeck.ai.chat({
        messages: chatMsgs,
        text,
        projectId: currentProjectId,
        noteId: currentNoteId
      })
      setChatSource(r.source)
      setChatMsgs((prev) => [...prev, { role: 'assistant', content: r.text }])
    } catch (err) {
      setChatMsgs((prev) => [...prev, { role: 'assistant', content: `出错：${String(err)}` }])
    } finally {
      setChatBusy(false)
    }
  }

  const confirmDetails = (i: AiIntent) => {
    if (i.action === 'create_task') {
      return [
        { label: '动作', value: '创建任务（写操作）' },
        { label: '标题', value: i.params.title ?? '—' },
        { label: '截止', value: i.params.date ?? '无' }
      ]
    }
    if (i.action === 'create_event') {
      return [
        { label: '动作', value: '新建事件（写操作）' },
        { label: '标题', value: i.params.title ?? '—' },
        { label: '日期', value: i.params.date ?? '今天' }
      ]
    }
    if (i.action === 'create_note') {
      return [{ label: '动作', value: '新建笔记（写操作，需选择保存位置）' }]
    }
    if (i.action === 'move_file') {
      return [
        { label: '动作', value: '将文件归入项目（不移动物理文件）' },
        { label: '文件', value: i.params.fileName ?? '—' },
        { label: '目标项目', value: i.params.projectName ?? '—' }
      ]
    }
    return []
  }

  return (
    <main className="workspace">
      <h1>AI</h1>
      <div className="sub">自然语言 → 意图 → 确认执行（本地规则解析，离线可用；写操作永远先确认）</div>

      <div className="card">
        <div className="card-head">
          <h3>当前上下文（两级权限）</h3>
        </div>
        <div className="home-grid">
          <div className="card" style={{ margin: 0 }}>
            <div className="file-name" style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderSimple size={15} /> 当前项目
            </div>
            <div className="file-meta" style={{ marginTop: 4 }}>
              {currentProject ? `${currentProject.name} · ${currentProject.status}` : '未选择（创建任务将不带项目归属）'}
            </div>
          </div>
          <div className="card" style={{ margin: 0 }}>
            <div className="file-name" style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={15} /> 当前文档
            </div>
            <div className="file-meta" style={{ marginTop: 4 }}>
              {currentNote ? currentNote.title : '未打开笔记（在项目笔记页签打开一篇）'}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>对话助手</h3>
          <span className="badge badge-neutral">{chatSource === 'llm' ? 'LLM 回答' : '离线引导'}</span>
        </div>
        <div
          style={{
            maxHeight: 320,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
            padding: 'var(--space-2) 0',
            marginBottom: 'var(--space-3)'
          }}
        >
          {chatMsgs.length === 0 && (
            <div className="file-meta" style={{ padding: 'var(--space-2) 0' }}>
              基于当前项目与文档上下文提问，例如：「这个项目有哪些逾期风险？」「帮我总结 Brand 项目」。配置 LLM 后生效；未配置时给出引导。
            </div>
          )}
          {chatMsgs.map((m, i) => (
            <div
              key={i}
              className="file-row motion-stagger-enter"
              style={{
                alignItems: 'flex-start',
                minHeight: 0,
                background: m.role === 'assistant' ? 'var(--chat-ai-bg)' : 'var(--chat-user-bg)',
                animationDelay: `${Math.min(i, 8) * 35}ms`
              }}
            >
              <span className="file-meta" style={{ minWidth: 44, paddingTop: 2 }}>
                {m.role === 'user' ? '我' : 'AI'}
              </span>
              <span className="file-main" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: 'var(--fs-body-sm)' }}>
                {m.content}
              </span>
            </div>
          ))}
          {chatBusy && <div className="skeleton" style={{ height: 48 }} />}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 0 }}
            placeholder="输入问题，Enter 发送…"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void sendChat()
            }}
          />
          <Button
            size="sm"
            variant="primary"
            onClick={() => void sendChat()}
            disabled={chatBusy || !chatText.trim()}
            style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
          >
            <PaperPlaneTilt size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
            发送
          </Button>
        </div>
      </div>

      <div className="card">
        <div className="palette-input-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem' }}>
          <Sparkle size={16} color="var(--accent)" />
          <input
            className="palette-input"
            placeholder='试试："明天交报告"、"新建任务 整理素材 周五"、"移动 logo.png 到 Brand"、"总结"'
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void parse(input)
            }}
          />
          <Button size="sm" variant="primary" onClick={() => void parse(input)} disabled={busy || !input.trim()}>
            解析
          </Button>
        </div>
        <div className="file-meta" style={{ marginTop: 8 }}>
          写操作（创建/归入）会先展示预览，确认后才执行；总结与搜索直接执行。
        </div>
      </div>

      {busy && <div className="card"><div className="skeleton" /></div>}

      {!busy && intent && (
        <div className="card">
          <div className="card-head">
            <h3>解析结果</h3>
            <span className="badge badge-neutral">
              {source === 'llm' ? 'LLM 解析' : '规则解析（离线）'}
            </span>
            <span className="badge badge-neutral">置信度 {(intent.confidence * 100).toFixed(0)}%</span>
          </div>
          <div className="file-row">
            <span className="badge badge-available" style={{ minWidth: 64, textAlign: 'center' }}>
              {ACTION_LABEL[intent.action]}
            </span>
            <span className="file-main">
              <div className="file-name">{intent.explanation}</div>
              <div className="file-meta">
                {Object.entries(intent.params)
                  .filter(([, v]) => v)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(' · ')}
              </div>
            </span>
          </div>
          <div style={{ marginTop: 'var(--space-3)' }}>
            <Button
              variant={ACTION_READONLY.has(intent.action) ? 'secondary' : 'primary'}
              onClick={() => void execute(intent)}
            >
              {ACTION_READONLY.has(intent.action)
                ? '执行'
                : '预览并确认…'}
            </Button>
          </div>
        </div>
      )}

      {summary && (
        <div className="card">
          <div className="card-head">
            <h3>总结</h3>
            <CheckCircle size={16} color="var(--success)" />
          </div>
          <div style={{ fontSize: 'var(--fs-body-sm)', lineHeight: 1.7 }}>{summary}</div>
        </div>
      )}

      {confirming && intent && (
        <ConfirmModal
          title="确认执行"
          message="这是一个写操作。Workdeck 只在确认后执行，且从不删除任何文件。"
          details={confirmDetails(intent)}
          confirmLabel="确认执行"
          danger={intent.action === 'move_file'}
          onConfirm={() => void confirmWrite(intent)}
          onClose={() => setConfirming(false)}
        />
      )}
    </main>
  )
}
