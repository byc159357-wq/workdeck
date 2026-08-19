import { useEffect, useState } from 'react'
import { useAppStore } from '../store'

const SHORT_WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function useTick(ms: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

export function ClockWidget() {
  const now = useTick(1000)
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  const wd = SHORT_WEEKDAYS[now.getDay()]
  const date = `${now.getMonth() + 1}月${now.getDate()}日 周${wd}`
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        alignItems: 'flex-start',
        height: '100%',
        textAlign: 'left'
      }}
    >
      <div style={{ fontSize: '2.5rem', fontWeight: 600, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
        {hh}
        <span style={{ opacity: 0.5 }}>:</span>
        {mm}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, color: 'var(--text-2)', marginTop: '0.25rem' }}>
        <span style={{ fontSize: 'var(--fs-body-sm)' }}>{date}</span>
        <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>{ss}</span>
      </div>
    </div>
  )
}

export function TodayWidget() {
  const todayTasks = useAppStore((s) => s.todayTasks)
  const completeTask = useAppStore((s) => s.completeTask)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="file-meta">
        逾期 {todayTasks.overdue.length} · 今日 {todayTasks.today.length}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {todayTasks.overdue.map((t) => (
          <div key={t.id} className="file-row" style={{ minHeight: 0, padding: '0.25rem 0.5rem' }}>
            <span className="file-name" style={{ fontSize: 'var(--fs-caption)' }}>{t.title}</span>
            <span className="badge badge-warn" style={{ fontSize: 'var(--fs-micro)' }}>逾期</span>
          </div>
        ))}
        {todayTasks.today.map((t) => (
          <div key={t.id} className="file-row" style={{ minHeight: 0, padding: '0.25rem 0.5rem' }}>
            <button
              onClick={() => void completeTask(t.id)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--text-1)', fontSize: 'var(--fs-caption)' }}
            >
              {t.title}
            </button>
          </div>
        ))}
        {todayTasks.overdue.length === 0 && todayTasks.today.length === 0 && (
          <div className="file-meta">今天没有待办 🎉</div>
        )}
      </div>
    </div>
  )
}

export function TasksWidget() {
  const projects = useAppStore((s) => s.projects)
  const createTask = useAppStore((s) => s.createTask)
  const currentProject = projects[0]
  const [text, setText] = useState('')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div className="file-meta">
        {currentProject ? `新任务归属：${currentProject.name}` : '未选项目（任务将不带归属）'}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="input"
          placeholder="输入任务标题…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && text.trim()) {
              void createTask({
                projectId: currentProject?.id ?? null,
                title: text.trim(),
                dueDate: null,
                priority: 'medium'
              })
              setText('')
            }
          }}
        />
      </div>
      <div className="file-meta" style={{ marginTop: 'auto' }}>提示：按 Enter 快速创建</div>
    </div>
  )
}

export function ContinueWidget() {
  const projects = useAppStore((s) => s.projects)
  const libraryFiles = useAppStore((s) => s.libraryFiles)
  const openDetail = useAppStore((s) => s.openDetail)
  const top = projects[0]
  const recent = libraryFiles.slice(0, 4)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      {top ? (
        <button
          className="file-row"
          onClick={() => openDetail({ kind: 'project', id: top.id })}
          style={{ width: '100%', textAlign: 'left', cursor: 'pointer', border: '1px solid var(--border)' }}
        >
          <span className="file-icon" />
          <span className="file-main">
            <div className="file-name">{top.name}</div>
            <div className="file-meta">最近更新 {top.updated_at?.slice(0, 10) ?? '—'}</div>
          </span>
        </button>
      ) : (
        <div className="file-meta">还没有项目，去左侧新建一个吧</div>
      )}
      {recent.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="file-meta">最近文件</div>
          {recent.map((f) => (
            <div key={f.id} className="file-row" style={{ minHeight: 0, padding: '0.25rem 0.5rem' }}>
              <span className="file-name" style={{ fontSize: 'var(--fs-caption)' }}>{f.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function InboxWidget() {
  const inboxCount = useAppStore((s) => s.inboxFiles.length)
  const openPalette = useAppStore((s) => s.openPalette)
  const refreshInbox = useAppStore((s) => s.refreshAfterFilesChange)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        height: '100%',
        // Flow content top-down: figure group at top, action row pinned to
        // the bottom — gives clear rhythm instead of a forced centre pile.
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 8,
          marginTop: 'var(--space-2)'
        }}
      >
        <span
          style={{
            fontSize: '2.25rem',
            fontWeight: 600,
            letterSpacing: 'var(--tr-display)',
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums'
          }}
        >
          {inboxCount}
        </span>
        <span
          style={{
            color: 'var(--text-2)',
            fontSize: 'var(--fs-body-sm)',
            letterSpacing: 'var(--tr-body)'
          }}
        >
          个待处理文件
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <button
          className="btn btn-secondary btn-sm"
          disabled={inboxCount === 0}
          onClick={() => void window.workdeck.inbox.markAll().then(() => void refreshInbox())}
        >
          全部已读
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => openPalette('lib ')}>
          打开
        </button>
      </div>
    </div>
  )
}

export function RecentFilesWidget() {
  const libraryFiles = useAppStore((s) => s.libraryFiles)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, height: '100%', overflow: 'auto' }}>
      {libraryFiles.length === 0 ? (
        <div className="file-meta">文件库为空</div>
      ) : (
        libraryFiles.slice(0, 8).map((f) => (
          <div key={f.id} className="file-row" style={{ minHeight: 0, padding: '0.25rem 0.5rem' }}>
            <span className="file-name" style={{ fontSize: 'var(--fs-caption)' }}>{f.name}</span>
            <span className="file-meta">{f.type}</span>
          </div>
        ))
      )}
    </div>
  )
}

export const WIDGETS: Record<string, { title: string; defaultSize: { w: number; h: number } }> = {
  today: { title: '今日', defaultSize: { w: 4, h: 3 } },
  clock: { title: '时钟', defaultSize: { w: 2, h: 2 } },
  tasks: { title: '任务速览', defaultSize: { w: 4, h: 2 } },
  continue: { title: '继续上次', defaultSize: { w: 6, h: 2 } },
  inbox: { title: '收件箱', defaultSize: { w: 4, h: 2 } },
  'recent-files': { title: '最近文件', defaultSize: { w: 6, h: 2 } }
}

export function renderWidget(kind: string): React.ReactNode {
  switch (kind) {
    case 'today':
      return <TodayWidget />
    case 'clock':
      return <ClockWidget />
    case 'tasks':
      return <TasksWidget />
    case 'continue':
      return <ContinueWidget />
    case 'inbox':
      return <InboxWidget />
    case 'recent-files':
      return <RecentFilesWidget />
    default:
      return <div className="file-meta">未知组件</div>
  }
}