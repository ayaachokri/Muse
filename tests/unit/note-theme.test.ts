import { describe, expect, it } from 'vitest'
import { PLAIN_THEME_ID, validateNoteStyle } from '../../src/shared/model/noteStyle'
import { HEADING_FONTS, scaleCqw } from '../../src/renderer/src/themes/fonts'
import { TOKEN_DEFAULTS } from '../../src/renderer/src/themes/catalog'
import { contrastRatio } from '../../src/renderer/src/themes/contrast'
import {
  PAGE_UNIT_PX,
  applyAesthetic,
  cqwToPx,
  derivePageColors,
  describeMaterials,
  describeNoteStyle,
  ensureContrast,
  findAesthetic,
  mixHex,
  resetTweaks,
  resolveNoteTokens,
  sameStyle,
  styleForNewPage,
  toPageCssVars,
  toPageStyle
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

describe('applyAesthetic — the documented rule for choosing an aesthetic', () => {
  const tweaked = {
    themeId: 'cosmic-muse',
    overrides: { 'font.body.family': "'Spectral', Georgia, serif", 'color.highlight': '#2e7d32' }
  }

  it('"keep my tweaks" changes only the preset; the overrides come along', () => {
    expect(applyAesthetic(tweaked, 'ocean', true)).toEqual({
      themeId: 'ocean',
      overrides: tweaked.overrides
    })
  })
  it('"start fresh" changes the preset and clears every tweak', () => {
    expect(applyAesthetic(tweaked, 'ocean', false)).toEqual({ themeId: 'ocean', overrides: {} })
  })
  it('works from and to the plain page', () => {
    expect(applyAesthetic(plain, 'forest', true)).toEqual({ themeId: 'forest', overrides: {} })
    expect(applyAesthetic(tweaked, PLAIN_THEME_ID, true)).toEqual({
      themeId: PLAIN_THEME_ID,
      overrides: tweaked.overrides
    })
    expect(applyAesthetic(tweaked, PLAIN_THEME_ID, false)).toEqual(plain)
  })
  it('never mutates the style it was given, and never shares its overrides object', () => {
    const before = JSON.stringify(tweaked)
    const next = applyAesthetic(tweaked, 'ocean', true)
    next.overrides['color.accent'] = '#000000'
    expect(JSON.stringify(tweaked)).toBe(before)
  })
  it('resetTweaks keeps the preset and drops the tweaks', () => {
    expect(resetTweaks(tweaked)).toEqual({ themeId: 'cosmic-muse', overrides: {} })
    expect(resetTweaks(plain)).toEqual(plain)
  })
  it('sameStyle compares preset and overrides, ignoring key order', () => {
    expect(
      sameStyle(tweaked, {
        themeId: 'cosmic-muse',
        overrides: {
          'color.highlight': '#2e7d32',
          'font.body.family': "'Spectral', Georgia, serif"
        }
      })
    ).toBe(true)
    expect(sameStyle(tweaked, resetTweaks(tweaked))).toBe(false)
    expect(sameStyle(tweaked, { ...tweaked, themeId: 'ocean' })).toBe(false)
    expect(sameStyle(plain, { themeId: PLAIN_THEME_ID, overrides: {} })).toBe(true)
  })
})

describe('mixHex / ensureContrast', () => {
  it('mixes hex colours, and leaves anything else alone', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixHex('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixHex('#f00', '#00f', 0.5)).toBe('#800080')
    expect(mixHex('red', '#fff', 0.5)).toBe('red')
  })
  it('returns a passing colour unchanged', () => {
    expect(ensureContrast('#000000', '#ffffff', '#111111', 4.5)).toBe('#000000')
  })
  it('nudges a failing colour toward the target only until it passes', () => {
    const fixed = ensureContrast('#ff99cc', '#fff5fa', '#25222a', 4.5)
    expect(contrastRatio(fixed, '#fff5fa')).toBeGreaterThanOrEqual(4.5)
    expect(fixed).not.toBe('#ff99cc')
    // still recognisably pink-ish, not just the text colour
    expect(fixed).not.toBe('#25222a')
  })
  it('falls back to the target when nothing in between passes', () => {
    expect(ensureContrast('#777777', '#808080', '#000000', 7)).toMatch(/^#/)
  })
  it('does not touch non-hex input', () => {
    expect(ensureContrast('hotpink', '#fff', '#000', 4.5)).toBe('hotpink')
  })
})

describe('derivePageColors — readable on every aesthetic', () => {
  for (const a of AESTHETICS) {
    it(`${a.name}: links ≥ 4.5:1, markers ≥ 3:1, code text ≥ 4.5:1, ticks readable`, () => {
      const t = resolveNoteTokens({ themeId: a.id, overrides: {} })
      const d = derivePageColors(t)
      const bg = t['color.page-bg'] as string
      expect(contrastRatio(d['--muse-color-link'] as string, bg), 'link').toBeGreaterThanOrEqual(
        4.5
      )
      expect(
        contrastRatio(d['--muse-color-marker'] as string, bg),
        'marker'
      ).toBeGreaterThanOrEqual(3)
      expect(
        contrastRatio(t['color.text'] as string, d['--muse-color-code-bg'] as string),
        'code'
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastRatio(d['--muse-color-on-marker'] as string, d['--muse-color-marker'] as string),
        'tick'
      ).toBeGreaterThanOrEqual(4.5)
    })
  }
  it('keeps a good accent exactly as the preset designed it', () => {
    const t = resolveNoteTokens({ themeId: 'cosmic-muse', overrides: {} })
    expect(derivePageColors(t)['--muse-color-link']).toBe(t['color.accent'])
  })
  it('follows the person: a custom page colour re-derives readable links', () => {
    const t = resolveNoteTokens({
      themeId: 'sweet-kawaii',
      overrides: { 'color.page-bg': '#102a43' }
    })
    expect(
      contrastRatio(derivePageColors(t)['--muse-color-link'] as string, '#102a43')
    ).toBeGreaterThanOrEqual(4.5)
  })
})

describe('toPageStyle', () => {
  it('the plain page is not themed and sets no variables (the Phase 3 look is untouched)', () => {
    const p = toPageStyle(plain)
    expect(p.themed).toBe(false)
    expect(p.vars).toEqual({})
  })
  it('a preset is themed and carries variables plus its decoration choices', () => {
    const p = toPageStyle({ themeId: 'pixel-retro', overrides: {} })
    expect(p.themed).toBe(true)
    expect(p.vars['--muse-color-page-bg']).toBe(
      findAesthetic('pixel-retro')!.tokens['color.page-bg']
    )
    expect(p.vars['--muse-color-link']).toBeTruthy()
    expect(p.pattern).toBe('dither')
    expect(p.frame).toBe('pixel')
  })
  it('tweaks on the plain page make it themed (a custom font must show)', () => {
    const p = toPageStyle({ themeId: PLAIN_THEME_ID, overrides: { 'page.pattern': 'grid' } })
    expect(p.themed).toBe(true)
    expect(p.pattern).toBe('grid')
  })
  it('every preset yields a complete, cqw-free variable set with valid decoration names', () => {
    for (const a of AESTHETICS) {
      const p = toPageStyle({ themeId: a.id, overrides: {} })
      for (const [k, v] of Object.entries(p.vars))
        expect(v.includes('cqw'), `${a.name} ${k}`).toBe(false)
      expect(p.pattern.length).toBeGreaterThan(0)
    }
  })
})

describe('describeMaterials (what a real page gets)', () => {
  it('names fonts, pattern, frame, divider and bullet from the tokens', () => {
    const t = resolveNoteTokens({ themeId: 'pixel-retro', overrides: {} })
    const m = describeMaterials(t)
    expect(m).toContain('dither pattern')
    expect(m).toContain('pixel frame')
    expect(m.some((x) => x.endsWith('headings'))).toBe(true)
    expect(m.some((x) => x.endsWith('bullets'))).toBe(true)
  })
  it('leaves out a pattern or frame that is "none"', () => {
    const m = describeMaterials({
      ...TOKEN_DEFAULTS,
      'page.pattern': 'none',
      'decor.frame': 'none'
    })
    expect(m.some((x) => /pattern|grid|lines|paper|stars|frame|shapes/.test(x))).toBe(false)
  })
  it('never mentions the gallery specimen illustrations', () => {
    for (const a of AESTHETICS) {
      const text = describeMaterials(resolveNoteTokens({ themeId: a.id, overrides: {} })).join(' ')
      expect(text, a.name).not.toMatch(/ring|sticky|inventory|HP|star-chart|stamp/i)
      expect(text.length, a.name).toBeGreaterThan(10)
    }
  })
  it('follows the tweaks it is given', () => {
    const m = describeMaterials(
      resolveNoteTokens({ themeId: 'forest', overrides: { 'page.pattern': 'grid' } })
    )
    expect(m).toContain('grid')
  })
})

describe('styleForNewPage (starting a page from the gallery)', () => {
  it('is just the aesthetic when nothing was tweaked', () => {
    expect(styleForNewPage('ocean', {})).toEqual({ themeId: 'ocean', overrides: {} })
  })
  it('carries valid Mix-it tweaks onto the new page', () => {
    const font = HEADING_FONTS[0]!.stack
    const s = styleForNewPage('forest', {
      'font.h1.family': font,
      'color.highlight': '#a8e6cf',
      'color.highlight-text': '#25222a'
    })
    expect(s.overrides).toEqual({
      'font.h1.family': font,
      'color.highlight': '#a8e6cf',
      'color.highlight-text': '#25222a'
    })
  })
  it('clamps a heading size that the font scaling pushed out of range, instead of losing it', () => {
    const s = styleForNewPage('music', { 'font.h1.size': '22.95cqw' })
    expect(s.overrides['font.h1.size']).toBe('18cqw')
    expect(styleForNewPage('music', { 'font.h1.size': '1.2cqw' }).overrides['font.h1.size']).toBe(
      '4cqw'
    )
  })
  it('drops anything that is not a valid tweak (unknown tokens, bad values, read-only tokens, undefined)', () => {
    const s = styleForNewPage('forest', {
      'color.accent': 'red',
      'made.up': '#fff',
      'object.sticky.shadow': '0 0 4px #000',
      'font.h1.family': 'Comic Sans MS',
      'color.highlight': undefined,
      'page.pattern': 'url(x)'
    })
    expect(s.overrides).toEqual({})
  })
  it('always produces a style the main process will accept — for every font and extreme size', () => {
    for (const f of HEADING_FONTS) {
      for (const base of ['3.9cqw', '9.6cqw', '17cqw']) {
        const size = scaleCqw(base, f.factor)
        const s = styleForNewPage('cosmic-muse', {
          'font.h1.family': f.stack,
          'font.h1.size': size
        })
        expect(validateNoteStyle(s), `${f.name} ${size}`).toBeNull()
      }
    }
  })
  it('does not mutate what it is given', () => {
    const tweaks = Object.freeze({ 'font.h1.size': '22cqw' })
    expect(() => styleForNewPage('music', tweaks)).not.toThrow()
    expect(tweaks['font.h1.size']).toBe('22cqw')
  })
})
