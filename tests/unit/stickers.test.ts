import { randomUUID } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { newObject } from '../../src/renderer/src/features/objects/objectsState'
import { STICKERS, StickerArt, hasSticker } from '../../src/renderer/src/features/objects/stickers'
import { validateObjects } from '../../src/shared/model/objects'

describe('the starter stickers', () => {
  it('are a dozen, each with a unique, storable id and a name', () => {
    expect(STICKERS).toHaveLength(12)
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(12)
    for (const s of STICKERS) expect(s.label.length).toBeGreaterThan(0)
  })

  it('every one makes a valid object', () => {
    const made = STICKERS.map((s) =>
      newObject({ kind: 'sticker', stickerId: s.id }, randomUUID(), { x: 0, y: 0 })
    )
    expect(validateObjects(made)).toBeNull()
  })

  it('every one draws, and takes its colours from the page rather than fixing its own', () => {
    for (const s of STICKERS) {
      const out = renderToStaticMarkup(createElement(StickerArt, { id: s.id }))
      expect(out, s.id).toContain('<svg')
      expect(out, s.id).toContain('viewBox="0 0 100 100"')
      expect(out, s.id).toMatch(/var\(--st-/)
    }
  })

  it('an unknown sticker draws nothing and is reported as unknown', () => {
    expect(hasSticker('sun')).toBe(true)
    expect(hasSticker('dragon')).toBe(false)
    expect(renderToStaticMarkup(createElement(StickerArt, { id: 'dragon' }))).toBe('')
  })
})
