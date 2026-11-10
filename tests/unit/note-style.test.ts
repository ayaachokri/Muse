import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_NOTE_STYLE,
  PLAIN_THEME_ID,
  isValidThemeId,
  normalizeStoredStyle,
  parseStoredStyle,
  validateNoteStyle,
  validateOverride
} from '../../src/shared/model/noteStyle'
import {
  BULLET_OPTIONS,
  FONT_CHOICES,
  FONT_STACKS,
  OVERRIDE_ONLY_TOKENS,
  TOKEN_CATALOG,
  getTokenDef
} from '../../src/shared/model/tokenCatalog'
import { AESTHETICS } from '../../src/renderer/src/themes/presets'
import { firstFamily } from '../../src/renderer/src/themes/toCssVars'

const FRAUNCES = "'Fraunces', Georgia, serif"
const ok = (path: string, value: unknown) =>
  expect(validateOverride(path, value), `${path}=${String(value)}`).toBeNull()
const bad = (path: string, value: unknown) =>
  expect(validateOverride(path, value), `${path}=${String(value)}`).not.toBeNull()

describe('validateOverride — accepts exactly what the controls can produce', () => {
  it('colours: hex only', () => {
    for (const v of ['#fff', '#FFF', '#ffff', '#a1b2c3', '#A1B2C3', '#a1b2c3d4'])
      ok('color.page-bg', v)
  })
  it('lengths: a bounded number of cqw', () => {
    for (const v of ['4cqw', '8cqw', '18cqw', '4.4cqw', '12.25cqw']) ok('font.h1.size', v)
    ok('page.radius', '0cqw')
    ok('page.radius', '8cqw')
    ok('font.body.size', '3cqw')
    ok('font.body.size', '8cqw')
  })
  it('numbers: inside their range', () => {
    ok('font.h1.weight', '300')
    ok('font.h1.weight', '900')
    ok('font.h1.line', '0.8')
    ok('font.h1.line', '1.05')
    ok('font.h1.line', '2')
  })
  it('fonts: any bundled choice, by exact stack, for any font token', () => {
    for (const f of FONT_CHOICES)
      for (const p of ['font.h1.family', 'font.body.family', 'font.label.family']) ok(p, f.stack)
  })
  it('enums: only listed choices', () => {
    ok('page.pattern', 'starfield')
    ok('decor.frame', 'pixel')
    ok('decor.divider', 'ornament')
    for (const b of BULLET_OPTIONS) ok('decor.bullet', b)
  })
})

describe('validateOverride — refuses everything else (no free-form CSS)', () => {
  it('colours that are not plain hex', () => {
    for (const v of [
      'red',
      'rgb(0,0,0)',
      'hsl(0 0% 0%)',
      '#12',
      '#12345',
      '#ggg',
      '#fff;',
      '#fff; background:url(x)',
      'url(https://e.com/x.png)',
      'var(--ui-text)',
      '{color.accent}',
      ' #fff',
      '#fff ',
      ''
    ])
      bad('color.accent', v)
  })
  it('lengths out of range, in the wrong unit, or carrying extra text', () => {
    for (const v of [
      '3.9cqw',
      '18.1cqw',
      '999cqw',
      '-4cqw',
      '4px',
      '4rem',
      '4 cqw',
      '4cqw;',
      '4cqw } body { x',
      '4.4444cqw',
      'calc(4cqw)',
      'cqw',
      '1e2cqw'
    ])
      bad('font.h1.size', v)
    bad('page.radius', '8.25cqw')
  })
  it('numbers that are out of range or not plain', () => {
    for (const v of ['299', '901', '1e3', '-500', '600px', ' 600', '600 ', 'abc', '0x258', '600;'])
      bad('font.h1.weight', v)
    bad('font.h1.line', '2.1')
    bad('font.h1.line', '0.7')
  })
  it('fonts that are not an exact bundled stack', () => {
    for (const v of [
      'Comic Sans MS',
      'Fraunces',
      "'Fraunces'",
      FRAUNCES + ';',
      FRAUNCES + ', x',
      FRAUNCES.toLowerCase(),
      `${FRAUNCES}; background:url(x)`,
      'inherit',
      'serif',
      "'Arial', sans-serif",
      "url('x')"
    ])
      bad('font.h1.family', v)
  })
  it('enum values that are not listed', () => {
    bad('page.pattern', 'url(x)')
    bad('page.pattern', 'NONE')
    bad('page.pattern', 'none; x')
    bad('decor.frame', 'neon')
    bad('decor.divider', '')
    bad('decor.bullet', '•')
    bad('decor.bullet', '"x"')
    bad('decor.bullet', '"•";}')
  })
  it('tokens that are not in the catalog, or are read-only', () => {
    for (const p of [
      'color.page-bg2',
      'color',
      '',
      '__proto__',
      'constructor',
      'toString',
      'hasOwnProperty',
      'font.h1.size ',
      '../x',
      'background-image'
    ])
      bad(p, '#fff')
    bad('object.sticky.shadow', '0 0 4cqw #000')
  })
  it('non-text values and absurd lengths', () => {
    for (const v of [null, undefined, 1, true, {}, [], ['#fff']]) bad('color.accent', v)
    bad('color.accent', '#' + 'f'.repeat(300))
  })
})

describe('validateNoteStyle (what the renderer may send)', () => {
  it('accepts a plain style, a preset, and a preset with tweaks', () => {
    expect(validateNoteStyle({ themeId: PLAIN_THEME_ID, overrides: {} })).toBeNull()
    expect(validateNoteStyle({ themeId: 'cosmic-muse', overrides: {} })).toBeNull()
    expect(
      validateNoteStyle({
        themeId: 'cosmic-muse',
        overrides: {
          'font.body.family': FRAUNCES,
          'color.highlight': '#2e7d32',
          'page.pattern': 'grid'
        }
      })
    ).toBeNull()
    expect(
      validateNoteStyle({ themeId: '3f2b8c4e-5a1d-4e6f-9b7a-1c2d3e4f5a6b', overrides: {} })
    ).toBeNull()
  })
  it('refuses anything that is not exactly {themeId, overrides}', () => {
    for (const v of [
      null,
      undefined,
      'x',
      1,
      [],
      { themeId: 'a' },
      { overrides: {} },
      { themeId: 'a', overrides: [] },
      { themeId: 'a', overrides: null },
      { themeId: 'a', overrides: {}, extra: 1 },
      { themeId: 'a', overrides: {}, css: 'body{}' }
    ]) {
      expect(validateNoteStyle(v), JSON.stringify(v)).not.toBeNull()
    }
  })
  it('refuses unsafe theme ids', () => {
    for (const id of [
      '',
      ' ',
      'a b',
      '../x',
      'a/b',
      '-lead',
      'x'.repeat(101),
      'a;b',
      '<script>',
      5,
      null,
      undefined
    ]) {
      expect(isValidThemeId(id), String(id)).toBe(false)
      expect(validateNoteStyle({ themeId: id, overrides: {} })).not.toBeNull()
    }
  })
  it('refuses a style with even one bad override', () => {
    expect(
      validateNoteStyle({
        themeId: 'a',
        overrides: { 'color.accent': '#fff', 'color.text': 'red' }
      })
    ).not.toBeNull()
  })
  it('refuses an own "__proto__" key from JSON', () => {
    const evil = JSON.parse('{"themeId":"a","overrides":{"__proto__":"#fff"}}')
    expect(validateNoteStyle(evil)).not.toBeNull()
  })
  it('never throws, whatever it is given', () => {
    for (const v of [
      undefined,
      null,
      1,
      'x',
      [],
      Symbol.iterator.toString(),
      { themeId: {}, overrides: {} },
      Object.create(null)
    ]) {
      expect(() => validateNoteStyle(v)).not.toThrow()
    }
  })
})

describe('normalizeStoredStyle (what was stored, read leniently)', () => {
  it('leaves a valid style untouched and says it needed no repair', () => {
    const style = { themeId: 'forest', overrides: { 'color.accent': '#2e7d32' } }
    expect(normalizeStoredStyle(style)).toEqual({ style, repaired: false })
    expect(normalizeStoredStyle(DEFAULT_NOTE_STYLE)).toEqual({
      style: DEFAULT_NOTE_STYLE,
      repaired: false
    })
  })
  it('turns garbage into the plain default, flagged as repaired', () => {
    for (const v of [null, undefined, 'x', 5, [], true]) {
      const r = normalizeStoredStyle(v)
      expect(r.style).toEqual({ themeId: PLAIN_THEME_ID, overrides: {} })
      expect(r.repaired).toBe(true)
    }
  })
  it('keeps what is still valid and drops the rest', () => {
    const r = normalizeStoredStyle({
      themeId: 'ocean',
      overrides: {
        'color.accent': '#123456',
        'color.text': 'red',
        'bogus.token': '#fff',
        'font.h1.size': '999cqw'
      }
    })
    expect(r.style).toEqual({ themeId: 'ocean', overrides: { 'color.accent': '#123456' } })
    expect(r.repaired).toBe(true)
  })
  it('replaces an invalid theme id but keeps the valid overrides', () => {
    const r = normalizeStoredStyle({ themeId: '../x', overrides: { 'color.accent': '#123456' } })
    expect(r.style).toEqual({ themeId: PLAIN_THEME_ID, overrides: { 'color.accent': '#123456' } })
    expect(r.repaired).toBe(true)
  })
  it('flags missing overrides and unexpected fields', () => {
    expect(normalizeStoredStyle({ themeId: 'a' }).repaired).toBe(true)
    expect(normalizeStoredStyle({ themeId: 'a', overrides: {}, junk: 1 }).repaired).toBe(true)
  })
  it('does not share the default object (callers can mutate their copy)', () => {
    const a = normalizeStoredStyle(null).style
    a.overrides['color.accent'] = '#fff'
    expect(normalizeStoredStyle(null).style.overrides).toEqual({})
  })
  it('parseStoredStyle survives invalid JSON', () => {
    for (const j of ['', '{', 'not json', '{"themeId":', 'null', '[]']) {
      const r = parseStoredStyle(j)
      expect(r.style).toEqual({ themeId: PLAIN_THEME_ID, overrides: {} })
      expect(r.repaired).toBe(true)
    }
    expect(parseStoredStyle('{"themeId":"forest","overrides":{}}').repaired).toBe(false)
  })
})

describe('the catalog specs agree with the real presets (so every preset value can be shown and reset)', () => {
  const fontNames = new Set(FONT_CHOICES.map((f) => f.name))
  for (const preset of AESTHETICS) {
    it(`${preset.name}: every value fits its token's spec`, () => {
      for (const def of TOKEN_CATALOG) {
        const value = preset.tokens[def.path]
        if (value === undefined || /^\{.+\}$/.test(value)) continue // not set, or a reference
        const spec = def.spec
        if (spec.kind === 'font')
          expect(fontNames.has(firstFamily(value)), `${def.path}: ${value}`).toBe(true)
        if (spec.kind === 'enum') expect(spec.options, `${def.path}: ${value}`).toContain(value)
        if (spec.kind === 'length') {
          const n = parseFloat(value)
          // a bare 0 is valid CSS and is how Pixel sets a square corner
          expect(value === '0' || value.endsWith('cqw'), `${def.path}: ${value}`).toBe(true)
          expect(n >= spec.min && n <= spec.max, `${def.path}: ${value}`).toBe(true)
        }
        if (spec.kind === 'number') {
          const n = parseFloat(value)
          expect(n >= spec.min && n <= spec.max, `${def.path}: ${value}`).toBe(true)
        }
      }
    })
  }
  it('catalog defaults for non-font tokens also satisfy their specs', () => {
    for (const def of TOKEN_CATALOG) {
      if (def.spec.kind === 'font' || def.spec.kind === 'readonly') continue
      expect(validateOverride(def.path, def.default), def.path).toBeNull()
    }
  })
  it('every font choice is actually bundled (named in fonts.css)', () => {
    const css = readFileSync('src/renderer/src/design-system/fonts.css', 'utf8')
    for (const f of FONT_CHOICES) expect(css.includes(f.name), f.name).toBe(true)
  })
  it('font stacks are unique and quote-safe', () => {
    expect(FONT_STACKS.size).toBe(FONT_CHOICES.length)
    for (const f of FONT_CHOICES) expect(f.stack).toMatch(/^[A-Za-z0-9 ,'-]+$/)
  })
  it('every token has a spec; the original 25 are still there with their defaults (39 now)', () => {
    expect(TOKEN_CATALOG).toHaveLength(39)
    for (const t of TOKEN_CATALOG) expect(getTokenDef(t.path)?.spec).toBeDefined()
    const original = {
      'color.page-bg': '#fbf9f4',
      'color.text': '#25222a',
      'color.accent': '#b5472d',
      'font.h1.size': '8cqw',
      'font.body.size': '4.4cqw',
      'page.radius': '1cqw',
      'page.pattern': 'none',
      'decor.divider': 'thin',
      'decor.bullet': '"•"'
    }
    for (const [path, def] of Object.entries(original))
      expect(getTokenDef(path), path).toMatchObject({ default: def })
  })
  it('paths are unique', () => {
    const all = [...TOKEN_CATALOG.map((t) => t.path), ...OVERRIDE_ONLY_TOKENS.map((t) => t.path)]
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('the tokens added in Phase 4 · Batch 3', () => {
  it('accept the values their controls produce', () => {
    ok('font.body.weight', '500')
    ok('font.body.line', '1.85')
    ok('font.body.tracking', '0.02em')
    ok('font.body.tracking', '-0.02em')
    ok('font.body.gap', '1.2em')
    ok('font.h1.style', 'italic')
    ok('font.h1.tracking', '0.1em')
    ok('font.scale.h1', '0.9')
    ok('font.scale.h3', '0.35')
    ok('font.code.family', FRAUNCES)
    ok('page.padding-x', '20cqw')
    ok('page.padding-y', '8.5cqw')
    ok('page.shadow', 'lifted')
    ok('decor.checkbox', 'round')
  })
  it('refuse out-of-range, wrong-unit and smuggled values', () => {
    bad('font.body.tracking', '0.2em')
    bad('font.body.tracking', '-0.1em')
    bad('font.body.tracking', '2px')
    bad('font.body.tracking', '0.02cqw')
    bad('font.body.gap', '0.1em')
    bad('font.body.gap', '0.85em; x')
    bad('font.body.line', '3')
    bad('font.body.weight', '800')
    bad('font.h1.style', 'oblique')
    bad('font.scale.h1', '2')
    bad('page.padding-x', '40cqw')
    bad('page.padding-x', '16px')
    bad('page.shadow', 'drop-shadow(0 0 9px red)')
    bad('decor.checkbox', 'star')
  })
  it('the defaults reproduce the Phase 4 · Batch 2 page exactly (line height 1.7, 64×56px margins, soft shadow)', () => {
    expect(getTokenDef('font.body.line')).toMatchObject({ default: '1.7' })
    expect(getTokenDef('page.padding-x')).toMatchObject({ default: '16cqw' }) // 64px
    expect(getTokenDef('page.padding-y')).toMatchObject({ default: '14cqw' }) // 56px
    expect(getTokenDef('page.shadow')).toMatchObject({ default: 'soft' })
    expect(getTokenDef('font.body.gap')).toMatchObject({ default: '0.85em' })
    expect(getTokenDef('font.scale.h1')).toMatchObject({ default: '0.8' })
    expect(getTokenDef('font.scale.h2')).toMatchObject({ default: '0.64' })
    expect(getTokenDef('font.scale.h3')).toMatchObject({ default: '0.5' })
  })
})

describe('override-only colours (link, selection, code background)', () => {
  it('are not in the catalog (they have no default) but are accepted as overrides', () => {
    expect(OVERRIDE_ONLY_TOKENS.map((t) => t.path).sort()).toEqual([
      'color.code-bg',
      'color.link',
      'color.selection'
    ])
    for (const t of OVERRIDE_ONLY_TOKENS) {
      expect(TOKEN_CATALOG.some((c) => c.path === t.path)).toBe(false)
      ok(t.path, '#2e7d32')
      bad(t.path, 'red')
      bad(t.path, 'url(x)')
    }
  })
  it('a style carrying them validates', () => {
    expect(
      validateNoteStyle({
        themeId: 'forest',
        overrides: { 'color.link': '#123456', 'color.selection': '#abcdef' }
      })
    ).toBeNull()
  })
})
