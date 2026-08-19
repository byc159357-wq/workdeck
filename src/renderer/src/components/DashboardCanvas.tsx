import { useRef } from 'react'
import type { LayoutItem } from '../lib/grid-layout'
import { clampBounds, layoutExtent } from '../lib/grid-layout'
import { clampCols, useGridDragResize } from '../hooks/useGridDragResize'
import { DashboardCard } from './DashboardCard'
import { renderWidget } from './DashboardWidgets'

interface Props {
  items: LayoutItem[]
  onChange: (next: LayoutItem) => void
  onRemove: (id: string) => void
}

const ROWS = 64

/**
 * Free-form dashboard grid. The container's width is divided into N columns
 * (responsive by viewport); each card's position/size is grid coordinates.
 * Drag/resize handlers attached in the parent flow.
 */
export function DashboardCanvas({ items, onChange, onRemove }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const gridPx = useGridPx(containerRef)
  const { onDragStart, onResizeStart } = useGridDragResize({
    containerRef,
    onChange,
    rows: ROWS,
    items
  })

  const fallback = {
    colW: 80,
    rowH: 80,
    cols: clampCols(typeof window === 'undefined' ? 1280 : window.innerWidth),
    rows: ROWS
  }
  const grid = gridPx ?? fallback

  // Defensive clamp: never let stale layouts (saved at a wider column count)
  // overflow or overlap under the current column count.
  const safeItems = items.map((it) => clampBounds(it, grid))

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        // Fixed grid: never reflow on resize — the canvas keeps its
        // intrinsic width (12 cols × 90px) and the workspace scrolls
        // when the window is narrower.
        minWidth: (gridPx ?? fallback).cols * (gridPx ?? fallback).colW + 8,
        maxWidth: (gridPx ?? fallback).cols * (gridPx ?? fallback).colW + 8,
        // Center the canvas when the workspace is wider than the grid.
        marginInline: 'auto',
        // Height = actual content rows, not the (huge) grid max. Avoids a
        // scroll area full of empty grid that feels "scroll the wrong way".
        minHeight:
          gridPx
            ? Math.max(layoutExtent(items).rows, 4) * gridPx.rowH + 8
            : 600,
        padding: 4
      }}
    >
      <GridBackground grid={gridPx ?? fallback} />
      {safeItems.map((item) => (
        <DashboardCard
          key={item.id}
          item={item}
          grid={gridPx ?? fallback}
          onDragStart={onDragStart}
          onResizeStart={onResizeStart}
          onRemove={onRemove}
        >
          {renderWidget(item.kind)}
        </DashboardCard>
      ))}
    </div>
  )
}

function GridBackground({ grid }: { grid: { colW: number; rowH: number; cols: number; rows: number } }) {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 4,
        pointerEvents: 'none',
        backgroundImage:
          'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
        backgroundSize: `${grid.colW}px ${grid.rowH}px`,
        opacity: 0.35,
        // Fade grid lines out toward the edges so the canvas doesn't
        // end in a hard rectangle when the last row/column lines up
        // with a card corner.
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0, black 5%, black 95%, transparent 100%), linear-gradient(to bottom, transparent 0, black 4%, black 96%, transparent 100%)',
        maskImage:
          'linear-gradient(to right, transparent 0, black 5%, black 95%, transparent 100%), linear-gradient(to bottom, transparent 0, black 4%, black 96%, transparent 100%)'
      }}
      data-cols={grid.cols}
      data-rows={grid.rows}
    />
  )
}

const MAX_COLS = 20 // canvas stops growing past 20 cols (1800px) — wider windows leave the canvas centered
function useGridPx(ref: React.RefObject<HTMLElement | null>) {
  // Fixed cell size (90px square) so cards keep their dimensions; columns
  // track the container width so cards can be dragged to the window's
  // right edge. Rows cap at ROWS.
  const el = ref.current
  if (!el) return null
  const width = el.clientWidth
  if (width === 0) return null
  const cols = Math.min(MAX_COLS, Math.max(12, Math.ceil(width / 90)))
  return { colW: 90, rowH: 90, cols, rows: ROWS }
}