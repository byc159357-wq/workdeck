import { describe, it, expect } from 'vitest'
import {
  clampBounds,
  findFreePosition,
  layoutExtent,
  newId,
  type LayoutItem
} from '../grid-layout'

const grid = { cols: 12, rows: 64 }
const item = (overrides: Partial<LayoutItem> = {}): LayoutItem => ({
  id: newId(),
  kind: 'today',
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  ...overrides
})

describe('clampBounds', () => {
  it('clamps x to [0, cols - w]', () => {
    expect(clampBounds(item({ x: -5, w: 4 }), grid)).toMatchObject({ x: 0 })
    expect(clampBounds(item({ x: 999, w: 4 }), grid)).toMatchObject({ x: 8 })
  })

  it('clamps item that overflows bottom to fit inside rows', () => {
    const r = clampBounds(item({ y: 999, h: 2 }), grid)
    expect(r.y + r.h).toBeLessThanOrEqual(grid.rows)
    expect(r.y).toBe(grid.rows - r.h)
  })

  it('clamps width to [1, cols]', () => {
    expect(clampBounds(item({ w: 0 }), grid)).toMatchObject({ w: 1 })
    expect(clampBounds(item({ w: 999 }), grid)).toMatchObject({ w: 12 })
  })

  it('clamps height to at least 1', () => {
    expect(clampBounds(item({ h: 0 }), grid)).toMatchObject({ h: 1 })
  })
})

describe('findFreePosition', () => {
  it('returns (0, 0) when grid is empty', () => {
    expect(findFreePosition([], 2, 2, grid)).toEqual({ x: 0, y: 0 })
  })

  it('skips cells overlapped by existing items', () => {
    const items: LayoutItem[] = [item({ x: 0, y: 0, w: 4, h: 2 })]
    expect(findFreePosition(items, 2, 2, grid)).toEqual({ x: 4, y: 0 })
  })

  it('finds row below when column is fully occupied', () => {
    const items: LayoutItem[] = [item({ x: 0, y: 0, w: 12, h: 2 })]
    expect(findFreePosition(items, 2, 2, grid)).toEqual({ x: 0, y: 2 })
  })

  it('returns null when no fit exists', () => {
    const huge: LayoutItem[] = [item({ x: 0, y: 0, w: 12, h: 64 })]
    expect(findFreePosition(huge, 2, 2, grid)).toBeNull()
  })
})

describe('layoutExtent', () => {
  it('returns max y+h across items', () => {
    expect(
      layoutExtent([item({ y: 0, h: 2 }), item({ y: 5, h: 3 })])
    ).toEqual({ rows: 8 })
  })

  it('returns 0 for empty layout', () => {
    expect(layoutExtent([])).toEqual({ rows: 0 })
  })
})

describe('newId', () => {
  it('produces a string starting with c_', () => {
    expect(newId()).toMatch(/^c_/)
  })
  it('generates unique ids', () => {
    const ids = new Set(Array.from({ length: 50 }, newId))
    expect(ids.size).toBe(50)
  })
})