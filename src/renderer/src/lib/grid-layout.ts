/**
 * Pure grid-layout helpers used by the dashboard drag/resize system.
 * Coordinate system: columns (x, w) and rows (y, h); both integers.
 * Cell size is decided by CSS — these helpers only deal with grid coordinates.
 */

export type WidgetKind =
  | 'today'
  | 'clock'
  | 'tasks'
  | 'continue'
  | 'inbox'
  | 'recent-files'

export interface LayoutItem {
  id: string
  kind: WidgetKind
  x: number
  y: number
  w: number
  h: number
  title?: string
  /**
   * Free-pixel position while a drag is in flight (left/top in canvas px).
   * When set, the card renders at this exact position; on mouseup the drag
   * snaps back to grid coordinates (x/y) and this is cleared.
   */
  px?: { left: number; top: number }
}

export interface GridSize {
  cols: number
  rows: number
}

/** Clamp an item inside the grid, return a new object. */
export function clampBounds(item: LayoutItem, grid: GridSize): LayoutItem {
  const w = Math.max(1, Math.min(grid.cols, item.w))
  const h = Math.max(1, Math.min(grid.rows - item.y, item.h))
  const x = Math.max(0, Math.min(grid.cols - w, item.x))
  const y = Math.max(0, Math.min(grid.rows - h, item.y))
  return { ...item, x, y, w, h }
}

/** Find the first free (x, y) that fits a w×h item (top-left scan). */
export function findFreePosition(
  items: LayoutItem[],
  w: number,
  h: number,
  grid: GridSize
): { x: number; y: number } | null {
  const occupied = (x: number, y: number) =>
    items.some((it) => x < it.x + it.w && x + w > it.x && y < it.y + it.h && y + h > it.y)
  for (let y = 0; y <= grid.rows - h; y++) {
    for (let x = 0; x <= grid.cols - w; x++) {
      if (!occupied(x, y)) return { x, y }
    }
  }
  return null
}

/** Stable UUID-ish id (no crypto dependency). */
export function newId(): string {
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** Compute the bounding box (right/bottom) of the current layout. */
export function layoutExtent(items: LayoutItem[]): { rows: number } {
  const rows = items.reduce((max, it) => Math.max(max, it.y + it.h), 0)
  return { rows }
}