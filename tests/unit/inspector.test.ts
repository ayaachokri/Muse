import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../../src/renderer/src/themes/contrast'
import {
  DERIVED_COLOR_PATHS,
  NOT_IN_PANEL,
  PALETTE_PATHS,
  PANEL_GROUPS,
  SECTIONS,
  contrastNote,
  pageColors
} from '../../src/renderer/src/themes/inspector'
import {
  derivePageColors,
  resolveNoteTokens,
  toPageStyle
} from '../../src/renderer/src/themes/noteTheme'
import { AESTHETICS } from '../../src/renderer/src/themes/presets'
import {
  OVERRIDE_ONLY_TOKENS,
  TOKEN_CATALOG,
  getTokenDef
} from '../../src/shared/model/tokenCatalog'

describe('the panel layout accounts for every token', () => {
  const allPaths = [...TOKEN_CATALOG.map((t) => t.path), ...OVERRIDE_ONLY_TOKENS.map((t) => t.path)]
  const inPanel = PANEL_GROUPS.flatMap((g) => g.paths)

  it('every customizable token has exactly one control, or a written reason for having none', () => {
    for (const path of allPaths) {
      const placed = inPanel.filter((p) => p === path).length
      const excused = path in NOT_IN_PANEL
      expect(
        placed + (excused ? 1 : 0),
        `${path} appears ${placed}× in the panel, excused: ${excused}`
      ).toBe(1)
    }
  })
  it('the panel only lists tokens that exist and can be customized', () => {
    for (const path of inPanel) {
      const def = getTokenDef(path)
      expect(def, path).toBeDefined()
      expect(def?.spec.kind, path).not.toBe('readonly')
    }
  })
  it('the excuses only name real tokens, with a reason', () => {
    for (const [path, why] of Object.entries(NOT_IN_PANEL)) {
      expect(getTokenDef(path), path).toBeDefined()
      expect(why.length, path).toBeGreaterThan(10)
    }
  })
  it('every group belongs to a real section, and every section has groups', () => {
    const ids = new Set(SECTIONS.map((s) => s.id))
    for (const g of PANEL_GROUPS) expect(ids.has(g.section), g.title).toBe(true)
    for (const s of SECTIONS)
      expect(
        PANEL_GROUPS.some((g) => g.section === s.id),
        s.id
      ).toBe(true)
  })
  it('no group is so long it would overflow a column (6 rows at most)', () => {
    for (const g of PANEL_GROUPS) expect(g.paths.length, g.title).toBeLessThanOrEqual(6)
  })
  it('a borrowed palette only touches colours, and clears the derived ones that follow it', () => {
    for (const p of PALETTE_PATHS) expect(getTokenDef(p)?.type, p).toBe('color')
    for (const p of DERIVED_COLOR_PATHS)
      expect(
        OVERRIDE_ONLY_TOKENS.some((t) => t.path === p),
        p
      ).toBe(true)
  })
})

describe('contrastNote (guidance, never a block)', () => {
  const colors = { 'color.page-bg': '#ffffff', 'color.text': '#000000' }
  it('says readable text is readable, in words', () => {
    const n = contrastNote('color.text', colors)!
    expect(n.level).toBe('good')
    expect(n.text).toMatch(/^21\.0:1 · readable/)
  })
  it('calls 3–4.5 "large text only" for body-text tokens', () => {
    const n = contrastNote('color.text', { ...colors, 'color.text': '#8a8a8a' })!
    expect(n.ratio).toBeGreaterThan(3)
    expect(n.ratio).toBeLessThan(4.5)
    expect(n.level).toBe('large')
    expect(n.text).toContain('large text only')
  })
  it('flags clearly poor contrast', () => {
    const n = contrastNote('color.text', { ...colors, 'color.text': '#dddddd' })!
    expect(n.level).toBe('low')
    expect(n.text).toContain('hard to read')
  })
  it('headings and accents need only 3:1', () => {
    expect(contrastNote('color.heading', { ...colors, 'color.heading': '#8a8a8a' })!.level).toBe(
      'good'
    )
    expect(contrastNote('color.accent', { ...colors, 'color.accent': '#8a8a8a' })!.level).toBe(
      'good'
    )
  })
  it('the page colour is judged by the text on it', () => {
    expect(contrastNote('color.page-bg', { ...colors, 'color.page-bg': '#111111' })!.level).toBe(
      'low'
    )
  })
  it('has nothing to say about colours with no readability rule, and never throws', () => {
    expect(contrastNote('color.border', colors)).toBeNull()
    expect(contrastNote('color.desk-bg', colors)).toBeNull()
    expect(contrastNote('color.text', { 'color.page-bg': 'red', 'color.text': 'blue' })).toBeNull()
    expect(contrastNote('color.text', {})).toBeNull()
  })
})

describe('derived colours', () => {
  it('a hand-chosen link, selection or code colour always wins over the derived one', () => {
    const t = resolveNoteTokens({
      themeId: 'forest',
      overrides: {
        'color.link': '#123456',
        'color.selection': '#abcdef',
        'color.code-bg': '#fedcba'
      }
    })
    const d = derivePageColors(t)
    expect(d['--muse-color-link']).toBe('#123456')
    expect(d['--muse-color-selection']).toBe('#abcdef')
    expect(d['--muse-color-code-bg']).toBe('#fedcba')
  })
  it('pageColors exposes them by token path, derived or chosen', () => {
    const t = resolveNoteTokens({ themeId: 'forest', overrides: {} })
    const c = pageColors(t)
    expect(c['color.link']).toBe(derivePageColors(t)['--muse-color-link'])
    expect(c['color.page-bg']).toBe(t['color.page-bg'])
  })
  for (const a of AESTHETICS) {
    it(`${a.name}: the default selection colour keeps text readable (≥ 3:1)`, () => {
      const t = resolveNoteTokens({ themeId: a.id, overrides: {} })
      const sel = derivePageColors(t)['--muse-color-selection'] as string
      expect(contrastRatio(t['color.text'] as string, sel)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('toPageStyle carries the new decoration choices', () => {
  it('defaults to a soft shadow and square checkboxes', () => {
    const p = toPageStyle({ themeId: 'forest', overrides: {} })
    expect(p.shadow).toBe('soft')
    expect(p.checkbox).toBe('square')
  })
  it('follows the person’s choices', () => {
    const p = toPageStyle({
      themeId: 'forest',
      overrides: { 'page.shadow': 'hard', 'decor.checkbox': 'round' }
    })
    expect(p.shadow).toBe('hard')
    expect(p.checkbox).toBe('round')
  })
  it('emits every new page variable, in real pixels', () => {
    const v = toPageStyle({ themeId: 'ocean', overrides: {} }).vars
    expect(v['--muse-page-padding-x']).toBe('64px')
    expect(v['--muse-page-padding-y']).toBe('56px')
    expect(v['--muse-font-body-line']).toBe('1.7')
    expect(v['--muse-font-body-gap']).toBe('0.85em')
    expect(v['--muse-font-scale-h1']).toBe('0.8')
    for (const x of Object.values(v)) expect(x.includes('cqw')).toBe(false)
  })
})
