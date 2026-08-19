import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X, CaretRight, CaretLeft } from '@phosphor-icons/react'
import { useAppStore } from '../store'
import type { HomeLayout, LayoutItem, WidgetKind } from '../../../shared/types'
import { findFreePosition, newId } from '../lib/grid-layout'
import { clampCols } from '../hooks/useGridDragResize'
import { DashboardCanvas } from '../components/DashboardCanvas'
import { WIDGETS } from '../components/DashboardWidgets'

const ROWS = 64

function defaultLayout(): LayoutItem[] {
  return [
    { id: newId(), kind: 'today', x: 0, y: 0, w: 4, h: 3 },
    { id: newId(), kind: 'clock', x: 4, y: 0, w: 2, h: 2 },
    { id: newId(), kind: 'tasks', x: 6, y: 0, w: 6, h: 2 },
    { id: newId(), kind: 'inbox', x: 0, y: 3, w: 4, h: 2 },
    { id: newId(), kind: 'continue', x: 4, y: 3, w: 6, h: 3 },
    { id: newId(), kind: 'recent-files', x: 0, y: 6, w: 6, h: 2 }
  ]
}

export function HomePage() {
  const [items, setItems] = useState<LayoutItem[]>([])
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const loadProjects = useAppStore((s) => s.loadProjects)
  const refresh = useAppStore((s) => s.refreshAfterFilesChange)

  // Horizontal edge hints: show arrows only when cards are off-screen.
  const wsRef = useRef<HTMLDivElement | null>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  useEffect(() => {
    const el = wsRef.current
    if (!el) return
    const update = () => {
      setCanScrollLeft(el.scrollLeft > 4)
      setCanScrollRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [])

  useEffect(() => {
    void window.workdeck.home.getLayout().then((layout: HomeLayout | null) => {
      setItems(layout?.items ?? defaultLayout())
      setLoading(false)
    })
    // Ensure dashboard widgets have data
    void loadProjects()
    void refresh()
  }, [loadProjects, refresh])

  const saveTimer = useRef<number | null>(null)
  const scheduleSave = useCallback((next: LayoutItem[]) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      const payload: HomeLayout = {
        version: 1,
        items: next.map((it) => ({
          id: it.id,
          kind: it.kind,
          x: it.x,
          y: it.y,
          w: it.w,
          h: it.h,
          title: it.title
        }))
      }
      void window.workdeck.home.saveLayout(payload)
    }, 500)
  }, [])

  const handleChange = useCallback(
    (next: LayoutItem) => {
      setItems((prev) => {
        const arr = prev.map((it) => (it.id === next.id ? next : it))
        scheduleSave(arr)
        return arr
      })
    },
    [scheduleSave]
  )

  const handleRemove = useCallback(
    (id: string) => {
      setItems((prev) => {
        const arr = prev.filter((it) => it.id !== id)
        scheduleSave(arr)
        return arr
      })
    },
    [scheduleSave]
  )

  const handleAdd = useCallback(
    (kind: WidgetKind) => {
      const size = WIDGETS[kind]?.defaultSize ?? { w: 4, h: 2 }
      const cols = clampCols(window.innerWidth)
      const pos = findFreePosition(items, size.w, size.h, { cols, rows: ROWS })
      if (!pos) return
      const next: LayoutItem[] = [
        ...items,
        { id: newId(), kind, x: pos.x, y: pos.y, w: size.w, h: size.h }
      ]
      setItems(next)
      scheduleSave(next)
      setAdding(false)
    },
    [items, scheduleSave]
  )

  return (
    <main className="workspace" style={{ display: 'flex', flexDirection: 'column', padding: '0 var(--space-6) var(--space-6)', overflow: 'hidden' }}>
      {/* Fixed header — lives OUTSIDE the scroll region so horizontal
          scrolling never moves the title / action button. */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          padding: 'var(--space-2) 0 var(--space-2) 0.25rem',
          marginLeft: 'calc(-1 * var(--space-6))',
          marginRight: 'calc(-1 * var(--space-6))',
          paddingLeft: 'var(--space-6)',
          paddingRight: 'var(--space-6)',
          background: 'rgba(255, 255, 255, 0.001)',
          WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
          backdropFilter: 'blur(20px) saturate(1.4)'
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>主页</h1>
          <div className="sub">自由布局 · 拖动卡片调整位置，右下角调整大小</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
          <Plus size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
          添加卡片
        </button>
      </div>

      {/* Scroll region — only the cards scroll (v + h). */}
      <div
        ref={wsRef}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {loading ? (
          <div className="skeleton" style={{ height: 400 }} />
        ) : (
          <DashboardCanvas items={items} onChange={handleChange} onRemove={handleRemove} />
        )}

        {/* Edge hints — fixed to the viewport, kept in DOM and faded
            for a smooth show/hide transition. */}
        <button
          className={`scroll-hint scroll-hint-left${canScrollLeft ? '' : ' scroll-hint-fade'}`}
          onClick={() => wsRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
          aria-label="滚动到左侧"
          aria-hidden={!canScrollLeft}
        >
          <CaretLeft size={18} weight="bold" />
        </button>
        <button
          className={`scroll-hint scroll-hint-right${canScrollRight ? '' : ' scroll-hint-fade'}`}
          onClick={() => wsRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
          aria-label="滚动到右侧"
          aria-hidden={!canScrollRight}
        >
          <CaretRight size={18} weight="bold" />
        </button>
      </div>

      {adding && <AddCardModal onPick={handleAdd} onClose={() => setAdding(false)} />}
    </main>
  )
}

function AddCardModal({
  onPick,
  onClose
}: {
  onPick: (kind: WidgetKind) => void
  onClose: () => void
}) {
  return (
    <div
      className="modal-overlay motion-backdrop-enter"
      onClick={onClose}
      style={{ alignItems: 'flex-start', paddingTop: '12vh' }}
    >
      <div
        className="card motion-modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 320, padding: 'var(--space-4)' }}
      >
        <div className="card-head" style={{ marginBottom: 'var(--space-3)' }}>
          <h3>添加卡片</h3>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-3)', cursor: 'pointer' }}
          >
            <X size={14} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {Object.entries(WIDGETS).map(([kind, info]) => (
            <button
              key={kind}
              className="file-row"
              onClick={() => onPick(kind as WidgetKind)}
              style={{ width: '100%', cursor: 'pointer', textAlign: 'left', border: '1px solid var(--border)' }}
            >
              <span className="file-main">
                <div className="file-name">{info.title}</div>
                <div className="file-meta">
                  默认 {info.defaultSize.w} × {info.defaultSize.h}
                </div>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}