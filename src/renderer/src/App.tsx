import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion, useMotionLevel } from './hooks/useReducedMotion'
import {
  FolderOpen,
  GearSix,
  Minus,
  X,
  Square,
  MagnifyingGlass,
  House,
  CalendarDots,
  Sparkle,
  Images
} from '@phosphor-icons/react'
import { useAppStore, type Module } from './store'
import type { SearchResult } from '../../shared/types'
import { ContextMenuOverlay, ToastStack } from './components/ui'
import { DetailPopover } from './components/DetailPopover'
import { ProjectSwitcher } from './components/ProjectSwitcher'
import { HomePage } from './pages/HomePage'
import { ProjectPage } from './pages/ProjectPage'
import { SettingsPage } from './pages/SettingsPage'
import { LibraryPage } from './pages/LibraryPage'
import { CalendarPage } from './pages/CalendarPage'
import { AIPage } from './pages/AIPage'

/* ============ TitleBar ============ */
function TitleBar() {
  return (
    <div className="titlebar">
      <div className="titlebar-right">
        <div className="titlebar-actions">
          <button
            className="titlebar-btn"
            onClick={() => window.workdeck.window.minimize()}
            aria-label="最小化"
          >
            <Minus size={14} weight="bold" />
          </button>
          <button
            className="titlebar-btn"
            onClick={() => window.workdeck.window.maximize()}
            aria-label="最大化"
          >
            <Square size={11} weight="bold" />
          </button>
          <button
            className="titlebar-btn close"
            onClick={() => window.workdeck.window.close()}
            aria-label="关闭"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  )
}

/* App name lives at the true window corner — fixed, outside the titlebar
   so the dock-reservation padding can't push it right. */
function AppCornerName() {
  return <div className="app-corner-name">Workdeck</div>
}

/* ============ Dock ============ */
const NAV: Array<{ id: Module; icon: ReactNode; title: string }> = [
  { id: 'home', icon: <House size={22} />, title: '首页' },
  { id: 'projects', icon: <FolderOpen size={22} />, title: '项目' },
  { id: 'library', icon: <Images size={22} />, title: '文件库（Phase 3）' },
  { id: 'calendar', icon: <CalendarDots size={22} />, title: '日历' },
  { id: 'ai', icon: <Sparkle size={22} />, title: 'AI' },
  // Settings is a peer destination, not a special bottom slot.
  { id: 'settings', icon: <GearSix size={22} />, title: '设置' }
]

function Dock() {
  const module = useAppStore((s) => s.module)
  const setModule = useAppStore((s) => s.setModule)
  return (
    <nav className="dock">
      {NAV.map((n) => (
        <button
          key={n.id}
          className={`dock-item ${module === n.id ? 'active' : ''}`}
          title={n.title}
          onClick={() => setModule(n.id)}
        >
          {n.icon}
        </button>
      ))}
    </nav>
  )
}

/* ============ Workspace router ============ */
function Workspace() {
  const module = useAppStore((s) => s.module)
  // key={module} forces a remount on module switch so motion-page-enter replays
  const page = (() => {
    switch (module) {
      case 'home':
        return <HomePage />
      case 'projects':
        return <ProjectPage />
      case 'settings':
        return <SettingsPage />
      case 'library':
        return <LibraryPage />
      case 'calendar':
        return <CalendarPage />
      case 'ai':
        return <AIPage />
    }
  })()
  return (
    <div key={module} className="motion-page-enter" style={{ display: 'contents' }}>
      {page}
    </div>
  )
}

/* ============ Command Palette: real local search (Phase 6) ============ */
const KIND_LABEL: Record<string, string> = {
  file: '文件',
  note: '笔记',
  task: '任务',
  project: '项目'
}

function CommandPalette() {
  const paletteOpen = useAppStore((s) => s.paletteOpen)
  const closePalette = useAppStore((s) => s.closePalette)
  const selectProject = useAppStore((s) => s.selectProject)
  const setProjectTab = useAppStore((s) => s.setProjectTab)
  const palettePrefill = useAppStore((s) => s.palettePrefill)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [active, setActive] = useState(0)
  const [busy, setBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (paletteOpen) {
      setQuery(palettePrefill)
      setResults([])
      setActive(0)
      // keep the index fresh before the first query
      void window.workdeck.search.sync()
    }
  }, [paletteOpen])

  useEffect(() => {
    if (!paletteOpen) return
    if (timer.current) clearTimeout(timer.current)
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    setBusy(true)
    timer.current = setTimeout(() => {
      void window.workdeck.search.query(q).then((r: SearchResult[]) => {
        setResults(r)
        setActive(0)
        setBusy(false)
      })
    }, 250)
  }, [query, paletteOpen])

  const run = (r: SearchResult) => {
    closePalette()
    if (r.kind === 'file') {
      void window.workdeck.file.open(r.rowId)
    } else if (r.kind === 'note') {
      if (r.path) void window.workdeck.file.openPath(r.path)
    } else if (r.kind === 'project') {
      void selectProject(r.rowId)
    } else if (r.kind === 'task') {
      if (r.path) void selectProject(r.path).then(() => setProjectTab('tasks'))
      else void selectProject('')
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      closePalette()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[active]) run(results[active])
    }
  }

  if (!paletteOpen) return null

  return (
    <div className="palette-overlay" onClick={closePalette}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input-wrap">
          <MagnifyingGlass size={16} />
          <input
            className="palette-input"
            autoFocus
            placeholder="搜索文件、笔记、任务、项目（本地索引，离线可用）"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        {busy && query.trim() !== '' && (
          <div className="palette-empty">搜索中…</div>
        )}
        {!busy && query.trim() !== '' && results.length === 0 && (
          <div className="palette-empty">没有匹配结果</div>
        )}
        {results.length > 0 && (
          <div style={{ maxHeight: 340, overflowY: 'auto', padding: '0.25rem' }}>
            {results.map((r, i) => (
              <button
                key={`${r.kind}-${r.rowId}`}
                className={`context-menu-item ${i === active ? 'active' : ''}`}
                style={i === active ? { background: 'var(--accent-soft)' } : {}}
                onMouseEnter={() => setActive(i)}
                onClick={() => run(r)}
              >
                <span className="badge badge-neutral" style={{ minWidth: 34, textAlign: 'center' }}>
                  {KIND_LABEL[r.kind]}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.title}
                  </span>
                  {r.content && (
                    <span className="file-meta" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.content}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
        {query.trim() === '' && (
          <div className="palette-empty">输入关键词搜索本地内容（FTS5 索引）</div>
        )}
      </div>
    </div>
  )
}

/* ============ App root ============ */
export default function App() {
  const loadProjects = useAppStore((s) => s.loadProjects)
  const density = useAppStore((s) => s.density)
  const wallpaper = useAppStore((s) => s.wallpaper)
  const theme = useAppStore((s) => s.theme)
  const module = useAppStore((s) => s.module)
  const openPalette = useAppStore((s) => s.openPalette)
  const closePalette = useAppStore((s) => s.closePalette)
  const refreshAfterFilesChange = useAppStore((s) => s.refreshAfterFilesChange)

  // Motion preferences: OS-level reduced motion + low-power device detection.
  // Both write to body[data-*] so CSS can downgrade durations in one place.
  useReducedMotion()
  useMotionLevel()

  // Theme on <body> (dark/light token switching)
  useEffect(() => {
    document.body.dataset.theme = theme
  }, [theme])

  // Density on <body> for CSS variable switching
  useEffect(() => {
    document.body.dataset.density = density
  }, [density])

  // Wallpaper layer on <body>
  useEffect(() => {
    document.body.dataset.wallpaper = wallpaper
  }, [wallpaper])

  // Initial load
  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  // Subscribe to index/watcher changes pushed from the main process
  useEffect(() => {
    return window.workdeck.onFilesChanged(() => {
      void refreshAfterFilesChange()
    })
  }, [refreshAfterFilesChange])

  // Subscribe to updater status pushes
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus)
  useEffect(() => {
    return window.workdeck.onUpdateStatus(setUpdateStatus)
  }, [setUpdateStatus])

  // Global Ctrl+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openPalette()
      }
      if (e.key === 'Escape') {
        closePalette()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openPalette, closePalette])

  // Collapse rules: <1080 hide context, <800 hide sidebar
  const [width, setWidth] = useState(window.innerWidth)
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const noContext = width < 1080
  const noSidebar = width < 800
  // All modules are full-width: no sidebar / context-panel anywhere.
  // DetailDrawer (popover) replaces the right-side context panel.
  const FULL_WIDTH_MODULES = ['home', 'library', 'calendar', 'ai', 'projects', 'settings'] as const
  const isFullWidth = (FULL_WIDTH_MODULES as readonly string[]).includes(module)

  const shellClass = [
    'app-shell',
    isFullWidth ? 'full-width-mode' : '',
    noContext ? 'no-context' : '',
    noSidebar ? 'no-sidebar' : ''
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={shellClass}>
      <AppCornerName />
      <TitleBar />
      <Dock />
      <Workspace />
      <DetailPopover />
      <ProjectSwitcher />
        <CommandPalette />
        <ContextMenuOverlay />
        <ToastStack />
      </div>
  )
}

