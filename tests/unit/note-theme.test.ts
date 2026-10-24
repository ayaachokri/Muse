import { describe, expect, it } from 'vitest'
import { PLAIN_THEME_ID } from '../../src/shared/model/noteStyle'
import { TOKEN_DEFAULTS } from '../../src/renderer/src/themes/catalog'
import {
  PAGE_UNIT_PX,
  cqwToPx,
  describeNoteStyle,
  findAesthetic,
  resolveNoteTokens,
  toPageCssVars
} from '../../src/renderer/src/themes/noteTheme'
import { AESTHETICS } from '../../src/renderer/src/themes/presets'

const plain = { themeId: PLAIN_THEME_ID, overrides: {} }

describe('resolveNoteTokens — the cascade for a real note', () => {
  it('a plain page resolves to the catalog defaults', () => {
    expect(resolveNoteTokens(plain)).toEqual({ ...TOKEN_DEFAULTS })
  })

  it('a preset overrides the defaults', () => {
    const cosmic = AESTHETICS.find((a) => a.id === 'cosmic-muse')!
    const t = resolveNoteTokens({ themeId: 'cosmic-muse', overrides: {} })
    expect(t['color.page-bg']).toBe(cosmic.tokens['color.page-bg'])
    expect(t['color.page-bg']).not.toBe(TOKEN_DEFAULTS['color.page-bg'])
  })

  it("the person's overrides win over the preset, and only for what they changed", () => {
    const base = resolveNoteTokens({ themeId: 'cosmic-muse', overrides: {} })
    const t = resolveNoteTokens({
      themeId: 'cosmic-muse',
      overrides: { 'color.highlight': '#2e7d32' }
    })
    expect(t['color.highlight']).toBe('#2e7d32')
    for (const [k, v] of Object.entries(base)) if (k !== 'color.highlight') expect(t[k], k).toBe(v)
  })

  it('changing one colour never moves another', () => {
    const a = resolveNoteTokens({ themeId: 'ocean', overrides: {} })
    const b = resolveNoteTokens({ themeId: 'ocean', overrides: { 'color.accent': '#112233' } })
    const changed = Object.keys(a).filter((k) => a[k] !== b[k])
    expect(changed).toEqual(['color.accent'])
  })

  it('an unknown theme id falls back to the defaults instead of failing', () => {
    expect(resolveNoteTokens({ themeId: 'deleted-preset', overrides: {} })).toEqual({
      ...TOKEN_DEFAULTS
    })
  })

  it('keeps valid overrides even when the theme id is unknown', () => {
    const t = resolveNoteTokens({ themeId: 'gone', overrides: { 'color.accent': '#123456' } })
    expect(t['color.accent']).toBe('#123456')
  })

  it('ignores overrides for tokens that do not exist', () => {
    const t = resolveNoteTokens({ themeId: PLAIN_THEME_ID, overrides: { 'made.up': 'x' } })
    expect(t).toEqual({ ...TOKEN_DEFAULTS })
  })

  it('resolves every preset to a complete token set', () => {
    for (const a of AESTHETICS) {
      const t = resolveNoteTokens({ themeId: a.id, overrides: {} })
      for (const path of Object.keys(TOKEN_DEFAULTS))
        expect(t[path], `${a.name} ${path}`).toBeTruthy()
    }
  })
})

describe('cqwToPx', () => {
  it('converts at 4px per cqw by default', () => {
    expect(PAGE_UNIT_PX).toBe(4)
    expect(cqwToPx('8cqw')).toBe('32px')
    expect(cqwToPx('4.4cqw')).toBe('17.6px')
    expect(cqwToPx('0cqw')).toBe('0px')
    expect(cqwToPx('0.25cqw')).toBe('1px')
  })
  it('converts every length inside a longer value', () => {
    expect(cqwToPx('0.4cqw 0.8cqw 1.6cqw rgb(0 0 0 / 0.2)')).toBe(
      '1.6px 3.2px 6.4px rgb(0 0 0 / 0.2)'
    )
    expect(cqwToPx('2cqw solid #fff')).toBe('8px solid #fff')
    expect(cqwToPx('-1cqw')).toBe('-4px')
  })
  it('leaves everything else alone', () => {
    for (const v of ['#fff', 'none', '12px', '600', '"•"', "'Fraunces', Georgia, serif", 'grid'])
      expect(cqwToPx(v)).toBe(v)
  })
  it('honours another unit (a future page zoom)', () => {
    expect(cqwToPx('8cqw', 5)).toBe('40px')
  })
})

describe('toPageCssVars', () => {
  it('names variables --muse-* and returns real pixels', () => {
    const v = toPageCssVars(resolveNoteTokens(plain))
    expect(v['--muse-font-h1-size']).toBe('32px')
    expect(v['--muse-font-body-size']).toBe('17.6px')
    expect(v['--muse-color-page-bg']).toBe('#fbf9f4')
  })
  it('leaves no cqw behind for any preset (a real page has no preview container)', () => {
    for (const a of AESTHETICS) {
      const vars = toPageCssVars(resolveNoteTokens({ themeId: a.id, overrides: {} }))
      for (const [k, v] of Object.entries(vars))
        expect(v.includes('cqw'), `${a.name} ${k}: ${v}`).toBe(false)
    }
  })
  it('keeps body text a comfortable size on every preset (11px to 26px)', () => {
    for (const a of AESTHETICS) {
      const px = parseFloat(
        toPageCssVars(resolveNoteTokens({ themeId: a.id, overrides: {} }))[
          '--muse-font-body-size'
        ] as string
      )
      expect(px, a.name).toBeGreaterThanOrEqual(11)
      expect(px, a.name).toBeLessThanOrEqual(26)
    }
  })
})

describe('describeNoteStyle / findAesthetic', () => {
  it('describes plain, preset and missing styles', () => {
    expect(describeNoteStyle(plain)).toEqual({ kind: 'plain', tweakCount: 0 })
    expect(
      describeNoteStyle({
        themeId: 'forest',
        overrides: { 'color.accent': '#123456', 'page.pattern': 'dots' }
      })
    ).toEqual({
      kind: 'preset',
      name: findAesthetic('forest')!.name,
      tweakCount: 2
    })
    expect(describeNoteStyle({ themeId: 'gone', overrides: {} })).toEqual({
      kind: 'missing',
      tweakCount: 0
    })
  })
  it('findAesthetic knows all 14 and returns undefined for anything else', () => {
    expect(AESTHETICS).toHaveLength(14)
    for (const a of AESTHETICS) expect(findAesthetic(a.id)).toBe(a)
    expect(findAesthetic('nope')).toBeUndefined()
    expect(findAesthetic(PLAIN_THEME_ID)).toBeUndefined()
  })
})
