import { useCallback, useEffect, useRef } from 'react'
import type { LayoutItem } from '../lib/grid-layout'

interface GridPx {
  /** Width of a single column in px (canvas width / cols). */
  colW: number
  /** Height of a single row in px. */
  rowH: number
  /** Total columns in the grid. */
  cols: number
  /** Total rows; used to clamp items inside the canvas. */
  rows: number
}
export type { GridPx }

/**
 * Drag & resize for a grid-based dashboard.
 *
 * - onDragStart: mousedown on a drag handle — drag the card by mouse delta.
 * - onResizeStart: mousedown on the resize handle — change w/h by mouse delta.
 * - Both snap to integer column/row positions on mouseup.
 *
 * All listeners attach to `window` so dragging continues even when the cursor
 * leaves the card / canvas. We disable text selection while a drag is in flight.
 */
export function useGridDragResize(opts: {
  containerRef: React.RefObject<HTMLElement | null>
  onChange: (next: LayoutItem) => void
  rows?: number
  /** All layout items — used for snap-to-free-cell on mouseup. */
  items: LayoutItem[]
}) {
  const { containerRef, onChange, rows = 64, items } = opts
  const stateRef = useRef<
    | {
        mode: 'drag' | 'resize'
        item: LayoutItem
        startMouse: { x: number; y: number }
        /** Pixel position of the card when the drag started (free-pixel drag). */
        startPx: { left: number; top: number }
        /** Last collision-free pixel position (per axis) — fallback on hit. */
        lastPx: { left: number; top: number }
        grid: GridPx
      }
    | null
  >(null)
  // rAF-throttled pending update: coalesces mousemove bursts into one render
  // per frame so free dragging stays smooth (no per-event React re-renders).
  const pendingRef = useRef<LayoutItem | null>(null)
  const rafRef = useRef<number | null>(null)

  const gridFromContainer = useCallback((): GridPx | null => {
    const el = containerRef.current
    if (!el) return null
    const width = el.clientWidth
    if (width === 0) return null
    // Fixed cell size (90px); columns track container width up to 20 cols
    // (1800px max canvas). Wider windows leave the canvas centered.
    const cols = Math.min(20, Math.max(12, Math.ceil(width / MIN_CELL)))
    return { colW: MIN_CELL, rowH: MIN_CELL, cols, rows }
  }, [containerRef, rows])

  const cleanup = useCallback(() => {
    stateRef.current = null
    pendingRef.current = null
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
    document.body.classList.remove('is-interacting')
  }, [])

  useEffect(() => () => cleanup(), [cleanup])

  // Flush one pending update per animation frame.
  const flush = useCallback(() => {
    rafRef.current = null
    if (pendingRef.current) {
      const next = pendingRef.current
      pendingRef.current = null
      onChange(next)
    }
  }, [onChange])

  const onMouseMove = useCallback((e: MouseEvent) => {
    const s = stateRef.current
    if (!s) return
    const dx = e.clientX - s.startMouse.x
    const dy = e.clientY - s.startMouse.y
    if (s.mode === 'drag') {
      // Free-pixel drag with no collision blocking: the card may glide over
      // other cards while moving. On mouseup it snaps to the nearest FREE
      // cell (BFS), so it never settles inside another card's slot.
      const wPx = s.item.w * s.grid.colW
      const hPx = s.item.h * s.grid.rowH
      const left = clamp(s.startPx.left + dx, 0, s.grid.cols * s.grid.colW - wPx)
      const top = clamp(s.startPx.top + dy, 0, s.grid.rows * s.grid.rowH - hPx)
      s.lastPx.left = left
      s.lastPx.top = top
      // Queue the update; render at most once per frame.
      pendingRef.current = { ...s.item, px: { left, top } }
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flush)
      }
    } else {
      // Resize must stay clear of neighbours in real time (unlike drag, which
      // is corrected on mouseup): shrink back if either axis would intrude.
      const dCols = Math.round(dx / s.grid.colW)
      const dRows = Math.round(dy / s.grid.rowH)
      const others = items.filter((it) => it.id !== s.item.id)
      const curLeft = s.item.x * s.grid.colW
      const curTop = s.item.y * s.grid.rowH
      let w = clamp(s.item.w + dCols, 1, s.grid.cols - s.item.x)
      if (
        pxCollides(
          curLeft,
          curTop,
          w * s.grid.colW,
          s.item.h * s.grid.rowH,
          others,
          s.grid
        )
      ) {
        w = s.item.w
      }
      let h = clamp(s.item.h + dRows, 1, s.grid.rows - s.item.y)
      if (
        pxCollides(
          curLeft,
          curTop,
          w * s.grid.colW,
          h * s.grid.rowH,
          others,
          s.grid
        )
      ) {
        h = s.item.h
      }
      pendingRef.current = { ...s.item, w, h }
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flush)
      }
    }
  }, [onChange, items, flush])

  const onMouseUp = useCallback(() => {
    const s = stateRef.current
    if (s && s.mode === 'drag') {
      // Snap from the last known legal pixel position (more reliable than the
      // async React items, which may lag the final mousemove).
      const px = { left: s.lastPx.left, top: s.lastPx.top }
      const x0 = clamp(Math.round(px.left / s.grid.colW), 0, s.grid.cols - s.item.w)
      const y0 = clamp(Math.round(px.top / s.grid.rowH), 0, s.grid.rows - s.item.h)
      const others = items.filter((it) => it.id !== s.item.id)
      // BFS outward from the drop point — the card always settles in the
      // NEAREST free cell (never inside another card's slot).
      const best = findNearestFree(x0, y0, s.item, others, s.grid)
      onChange({
        ...s.item,
        x: best?.x ?? s.item.x,
        y: best?.y ?? s.item.y,
        px: undefined
      })
    }
    cleanup()
  }, [onChange, items, cleanup])

  const start = useCallback(
    (mode: 'drag' | 'resize', item: LayoutItem, e: React.MouseEvent) => {
      const grid = gridFromContainer()
      if (!grid) return
      e.preventDefault()
      e.stopPropagation()
      stateRef.current = {
        mode,
        item,
        startMouse: { x: e.clientX, y: e.clientY },
        startPx: item.px ?? { left: item.x * grid.colW, top: item.y * grid.rowH },
        lastPx: item.px ?? { left: item.x * grid.colW, top: item.y * grid.rowH },
        grid
      }
      document.body.style.userSelect = 'none'
      document.body.classList.add('is-interacting')
      // Native OS cursors — no custom SVG (keeps the OS look & feel).
      document.body.style.cursor = mode === 'drag' ? 'grabbing' : 'se-resize'
      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp, { once: true })
    },
    [gridFromContainer, onMouseMove, onMouseUp]
  )

  return {
    onDragStart: (item: LayoutItem, e: React.MouseEvent) => start('drag', item, e),
    onResizeStart: (item: LayoutItem, e: React.MouseEvent) => start('resize', item, e)
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/** True if the dragged rect at (x,y) would overlap any other card. */
function collides(
  x: number,
  y: number,
  self: LayoutItem,
  others: LayoutItem[]
): boolean {
  return others.some(
    (o) => !(x >= o.x + o.w || x + self.w <= o.x || y >= o.y + o.h || y + self.h <= o.y)
  )
}

/** Pixel-space collision check against every other card. */
function pxCollides(
  left: number,
  top: number,
  wPx: number,
  hPx: number,
  others: LayoutItem[],
  grid: GridPx
): boolean {
  return others.some((o) => {
    const oL = o.x * grid.colW
    const oT = o.y * grid.rowH
    const oW = o.w * grid.colW
    const oH = o.h * grid.rowH
    return !(left >= oL + oW || left + wPx <= oL || top >= oT + oH || top + hPx <= oT)
  })
}

/**
 * Breadth-first search for the nearest cell that can host `self` without
 * overlapping any other card. Expands one grid step per ring, so the result
 * is the closest free slot to the drop point.
 */
function findNearestFree(
  x0: number,
  y0: number,
  self: LayoutItem,
  others: LayoutItem[],
  grid: GridPx
): { x: number; y: number } | null {
  const queue: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }]
  const visited = new Set<string>()
  let guard = 0
  while (queue.length > 0 && guard < 4096) {
    guard++
    const c = queue.shift()!
    const key = `${c.x},${c.y}`
    if (visited.has(key)) continue
    visited.add(key)
    if (c.x < 0 || c.y < 0 || c.x > grid.cols - self.w || c.y > grid.rows - self.h) continue
    if (!collides(c.x, c.y, self, others)) return c
    queue.push({ x: c.x + 1, y: c.y })
    queue.push({ x: c.x - 1, y: c.y })
    queue.push({ x: c.x, y: c.y + 1 })
    queue.push({ x: c.x, y: c.y - 1 })
  }
  return null
}

/** Column count by container width — keeps cards readable.
 *  Minimum 6 columns so the default dashboard layout (max card width 6)
 *  never forces cards to overlap when the window narrows. */
export function clampCols(width: number): number {
  if (width < 560) return 6
  if (width < 820) return 8
  if (width < 1120) return 10
  return 12
}

/** Minimum cell width — cards keep this exact size regardless of window
 *  size; below the total grid width the workspace scrolls. */
const MIN_CELL = 90
