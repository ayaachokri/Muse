import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { SettingWriteSchema } from '../../src/shared/model/settings'
import {
  DEFAULT_VIEW,
  VIEW_LIMITS,
  isValidViewPagesText,
  parseViewPages,
  serializeViewPages,
  withPageView
} from '../../src/shared/model/viewState'

const id = () => randomUUID()

describe('remembering how each page was viewed', () => {
  it('stores a page left zoomed or arranged, and forgets one back at its default', () => {
    const a = id()
    let map = withPageView({}, a, { zoom: 1.5, arrange: false })
    expect(map[a]).toEqual({ zoom: 1.5, arrange: false })
    map = withPageView(map, a, { zoom: 1, arrange: true })
    expect(map[a]).toEqual({ zoom: 1, arrange: true })
    map = withPageView(map, a, { ...DEFAULT_VIEW })
    expect(map).toEqual({})
  })

  it('never changes the map it is given', () => {
    const a = id()
    const before = Object.freeze({ [a]: { zoom: 2, arrange: false } })
    const after = withPageView(before, a, { zoom: 0.5, arrange: false })
    expect(before[a]).toEqual({ zoom: 2, arrange: false })
    expect(after[a]).toEqual({ zoom: 0.5, arrange: false })
  })

  it('rounds zoom, and keeps the most recently viewed pages when it gets full', () => {
    const first = id()
    let map = withPageView({}, first, { zoom: 1.2345, arrange: false })
    expect(map[first]?.zoom).toBe(1.23)
    for (let i = 0; i < VIEW_LIMITS.maxPages; i++)
      map = withPageView(map, id(), { zoom: 2, arrange: false })
    expect(Object.keys(map)).toHaveLength(VIEW_LIMITS.maxPages)
    expect(map[first]).toBeUndefined()
  })

  it('a page looked at again moves to the front of the queue', () => {
    const a = id()
    let map = withPageView({}, a, { zoom: 2, arrange: false })
    for (let i = 0; i < VIEW_LIMITS.maxPages - 1; i++)
      map = withPageView(map, id(), { zoom: 2, arrange: false })
    map = withPageView(map, a, { zoom: 1.5, arrange: false })
    map = withPageView(map, id(), { zoom: 2, arrange: false })
    expect(map[a]).toEqual({ zoom: 1.5, arrange: false })
  })

  it('survives a round trip through text', () => {
    const a = id()
    const map = withPageView({}, a, { zoom: 0.75, arrange: true })
    expect(parseViewPages(serializeViewPages(map))).toEqual(map)
  })

  it('reads damaged data as nothing, and keeps the sound entries of a partly damaged map', () => {
    const good = id()
    expect(parseViewPages(null)).toEqual({})
    expect(parseViewPages('not json')).toEqual({})
    expect(parseViewPages('[1,2]')).toEqual({})
    expect(parseViewPages('"text"')).toEqual({})
    const mixed = JSON.stringify({
      [good]: { zoom: 1.25, arrange: false },
      [id()]: { zoom: 9, arrange: false },
      [id()]: { zoom: 1, arrange: 'yes' },
      'not-an-id': { zoom: 1, arrange: false },
      [id()]: { zoom: 1, arrange: false, extra: true }
    })
    expect(parseViewPages(mixed)).toEqual({ [good]: { zoom: 1.25, arrange: false } })
    expect(parseViewPages('x'.repeat(VIEW_LIMITS.maxChars + 1))).toEqual({})
  })
})

describe('writing the setting through the real schema', () => {
  const write = (value: unknown) => SettingWriteSchema.safeParse({ key: 'view.pages', value })
  it('accepts a good map and the empty map', () => {
    expect(write('{}').success).toBe(true)
    expect(write(JSON.stringify({ [id()]: { zoom: 1.5, arrange: true } })).success).toBe(true)
  })
  it('refuses anything that is not exactly a saved view', () => {
    for (const bad of [
      'nope',
      '[]',
      '{"x":{"zoom":1,"arrange":false}}',
      JSON.stringify({ [id()]: { zoom: 3, arrange: false } }),
      JSON.stringify({ [id()]: { zoom: 1 } }),
      JSON.stringify({ [id()]: { zoom: 1, arrange: false, css: 'x' } }),
      JSON.stringify({ [id()]: { zoom: 1, arrange: false } }) + ' '.repeat(VIEW_LIMITS.maxChars),
      42
    ])
      expect(write(bad).success, String(bad).slice(0, 40)).toBe(false)
  })
  it('refuses a map with too many pages', () => {
    const big: Record<string, unknown> = {}
    for (let i = 0; i <= VIEW_LIMITS.maxPages; i++) big[id()] = { zoom: 2, arrange: false }
    expect(isValidViewPagesText(JSON.stringify(big))).toBe(false)
  })
  it('does not disturb the theme setting', () => {
    expect(SettingWriteSchema.safeParse({ key: 'app.theme', value: 'ink' }).success).toBe(true)
    expect(SettingWriteSchema.safeParse({ key: 'app.theme', value: 'view' }).success).toBe(false)
  })
})
