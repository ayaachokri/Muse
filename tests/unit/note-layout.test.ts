import { describe, expect, it } from 'vitest'
import {
  DEFAULT_NOTE_LAYOUT,
  PAGE_WIDTH,
  isValidPageWidth,
  parseStoredLayout
} from '../../src/shared/model/noteLayout'

describe('page width', () => {
  it('accepts whole pixel widths from 560 to 1000', () => {
    for (const w of [560, 580, 820, 999, 1000]) expect(isValidPageWidth(w), String(w)).toBe(true)
    expect(PAGE_WIDTH).toMatchObject({ min: 560, max: 1000 })
  })
  it('refuses everything else', () => {
    for (const w of [559, 1001, 0, -820, 820.5, NaN, Infinity, '820', null, undefined, {}])
      expect(isValidPageWidth(w), String(w)).toBe(false)
  })
  it('the default is inside the allowed range (so the control can show it)', () => {
    expect(isValidPageWidth(DEFAULT_NOTE_LAYOUT.width)).toBe(true)
  })
})

describe('parseStoredLayout', () => {
  it('reads a valid layout unchanged', () => {
    const l = { width: 700, minHeight: 1200, showGrid: true }
    expect(parseStoredLayout(JSON.stringify(l))).toEqual({ layout: l, repaired: false })
  })
  it('turns garbage into the default, flagged', () => {
    for (const j of ['', '{', 'null', '[]', '"x"', '5']) {
      const r = parseStoredLayout(j)
      expect(r.layout).toEqual(DEFAULT_NOTE_LAYOUT)
      expect(r.repaired).toBe(true)
    }
  })
  it('keeps the valid fields and repairs the others', () => {
    const r = parseStoredLayout(JSON.stringify({ width: 9999, minHeight: 900, showGrid: 'yes' }))
    expect(r.layout).toEqual({ width: 820, minHeight: 900, showGrid: false })
    expect(r.repaired).toBe(true)
  })
  it('does not share the default object', () => {
    const a = parseStoredLayout('').layout
    a.width = 600
    expect(parseStoredLayout('').layout.width).toBe(820)
  })
})
