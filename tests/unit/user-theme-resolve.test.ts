import { describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/db/connection'
import { createNote, getNote } from '../../src/main/db/notes'
import { createTheme, deleteTheme } from '../../src/main/db/themes'
import { PLAIN_THEME_ID, type NoteStyle } from '../../src/shared/model/noteStyle'
import { TOKEN_CATALOG, TOKEN_DEFAULTS } from '../../src/shared/model/tokenCatalog'
import {
  ThemeCreateRequestSchema,
  validateThemeTokens,
  type UserTheme
} from '../../src/shared/model/userTheme'
import {
  describeNoteStyle,
  detachPreset,
  findUserTheme,
  presetRequestFor,
  resolveNoteTokens,
  snapshotTokens,
  toPageStyle
} from '../../src/renderer/src/themes/noteTheme'
import { AESTHETICS } from '../../src/renderer/src/themes/presets'
import { firstFamily } from '../../src/renderer/src/themes/toCssVars'

const saved = (over: Partial<UserTheme> = {}): UserTheme => ({
  id: 'user.test-1',
  name: 'Night shift',
  basedOn: null,
  tokens: {},
  isFavorite: false,
  createdAt: 1,
  updatedAt: 1,
  ...over
})

const EDITABLE = TOKEN_CATALOG.filter((t) => t.spec.kind !== 'readonly').map((t) => t.path)

/**
 * Compare two pages' CSS variables, ignoring only the documented, look-neutral differences of a
 * saved copy: `0` vs `0px`, a font stack's extra system fallbacks, and the readonly sticky
 * shadow (sticky notes arrive in Phase 5).
 */
const canon = (vars: Record<string, string>): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(vars)) {
    if (k === '--muse-object-sticky-shadow') continue
    if (k.endsWith('-family')) out[k] = firstFamily(v)
    else out[k] = v === '0px' ? '0' : v
  }
  return out
}

const samePage = (style: NoteStyle, theme: UserTheme): void => {
  const original = toPageStyle(style)
  const copy = toPageStyle({ themeId: theme.id, overrides: {} }, [theme])
  expect(canon(copy.vars)).toEqual(canon(original.vars))
  expect({ ...copy, vars: {} }).toEqual({ ...original, vars: {} })
}

describe('resolving a page that uses a saved preset', () => {
  it('follows the cascade: catalog defaults < the preset < the page’s own tweaks', () => {
    const theme = saved({
      tokens: { 'color.highlight': '#111111', 'color.text': '#222222' }
    })
    const style: NoteStyle = { themeId: theme.id, overrides: { 'color.text': '#333333' } }
    const t = resolveNoteTokens(style, [theme])
    expect(t['color.highlight']).toBe('#111111') // from the preset
    expect(t['color.text']).toBe('#333333') // the page's own tweak wins
    expect(t['color.page-bg']).toBe(TOKEN_DEFAULTS['color.page-bg']) // untouched → default
  })

  it('a page whose preset is not in the list renders with catalog defaults, never breaks', () => {
    const style: NoteStyle = { themeId: 'user.ghost', overrides: { 'color.text': '#333333' } }
    const t = resolveNoteTokens(style, [])
    expect(t['color.text']).toBe('#333333')
    expect(t['color.highlight']).toBe(TOKEN_DEFAULTS['color.highlight'])
    expect(describeNoteStyle(style, [])).toEqual({ kind: 'missing', tweakCount: 1 })
  })

  it('describes a saved preset by name and marks it as saved', () => {
    const theme = saved()
    expect(describeNoteStyle({ themeId: theme.id, overrides: {} }, [theme])).toEqual({
      kind: 'preset',
      name: 'Night shift',
      tweakCount: 0,
      saved: true
    })
  })

  it('ignores a stored token the catalog no longer knows', () => {
    const theme = saved({ tokens: { 'color.highlight': '#111111', 'retired.token': '#ffffff' } })
    const t = resolveNoteTokens({ themeId: theme.id, overrides: {} }, [theme])
    expect(t['color.highlight']).toBe('#111111')
    expect('retired.token' in t).toBe(false)
  })

  it('only treats ids with the saved-preset prefix as saved presets', () => {
    const sneaky = saved({ id: 'forest' }) // not a user id: must never shadow a built-in
    expect(findUserTheme('forest', [sneaky])).toBeUndefined()
    expect(findUserTheme('user.test-1', [saved()])?.name).toBe('Night shift')
  })

  it('leaves everything built-in exactly as it was when no presets are passed', () => {
    for (const a of AESTHETICS) {
      const style: NoteStyle = { themeId: a.id, overrides: { 'color.highlight': '#2e7d32' } }
      expect(resolveNoteTokens(style, [])).toEqual(resolveNoteTokens(style))
      expect(toPageStyle(style, [])).toEqual(toPageStyle(style))
      expect(describeNoteStyle(style, [])).toEqual(describeNoteStyle(style))
    }
  })

  it('a built-in aesthetic always wins over a saved preset that borrows its id', () => {
    const impostor = saved({ id: AESTHETICS[0]!.id, tokens: { 'color.text': '#123456' } })
    const style: NoteStyle = { themeId: AESTHETICS[0]!.id, overrides: {} }
    expect(resolveNoteTokens(style, [impostor])).toEqual(resolveNoteTokens(style))
  })
})

describe('snapshotTokens: a self-contained copy of a page’s look', () => {
  it('holds every customizable property of an aesthetic, and nothing readonly', () => {
    expect(EDITABLE).toHaveLength(38)
    for (const a of AESTHETICS) {
      const snap = snapshotTokens({ themeId: a.id, overrides: {} })
      expect(Object.keys(snap).sort()).toEqual([...EDITABLE].sort())
      expect('object.sticky.shadow' in snap).toBe(false)
    }
  })

  it('leaves plain paper’s three system-font defaults unset (they are not bundled fonts)', () => {
    const snap = snapshotTokens({ themeId: PLAIN_THEME_ID, overrides: {} })
    const missing = EDITABLE.filter((p) => !(p in snap))
    expect(missing.sort()).toEqual(['font.body.family', 'font.h1.family', 'font.label.family'])
    // …and a preset without them still renders those fonts exactly as plain paper does.
    expect(
      resolveNoteTokens({ themeId: 'user.test-1', overrides: {} }, [saved({ tokens: snap })])
    ).toMatchObject({
      'font.body.family': TOKEN_DEFAULTS['font.body.family'],
      'font.h1.family': TOKEN_DEFAULTS['font.h1.family']
    })
  })

  it.each(AESTHETICS.map((a) => [a.name, a.id] as const))(
    '%s: the snapshot passes the strict rules and saves as a preset that looks the same',
    (_name, id) => {
      const style: NoteStyle = { themeId: id, overrides: {} }
      const tokens = snapshotTokens(style)
      expect(validateThemeTokens(tokens)).toBeNull()
      expect(Object.keys(tokens)).toHaveLength(38)
      samePage(style, saved({ tokens }))
    }
  )

  it.each(AESTHETICS.map((a) => [a.name, a.id] as const))(
    '%s: the page’s own tweaks are part of the snapshot',
    (_name, id) => {
      const style: NoteStyle = {
        themeId: id,
        overrides: { 'color.highlight': '#2e7d32', 'font.body.size': '5.6cqw' }
      }
      const tokens = snapshotTokens(style)
      expect(tokens['color.highlight']).toBe('#2e7d32')
      expect(tokens['font.body.size']).toBe('5.6cqw')
      samePage(style, saved({ tokens }))
    }
  )

  it('plain paper with tweaks snapshots too, and a preset of a preset works', () => {
    const plain: NoteStyle = { themeId: PLAIN_THEME_ID, overrides: { 'color.text': '#101010' } }
    const first = saved({ tokens: snapshotTokens(plain) })
    samePage(plain, first)

    const onFirst: NoteStyle = { themeId: first.id, overrides: { 'color.highlight': '#2e7d32' } }
    const second = saved({ id: 'user.test-2', tokens: snapshotTokens(onFirst, [first]) })
    expect(second.tokens['color.text']).toBe('#101010')
    expect(second.tokens['color.highlight']).toBe('#2e7d32')
  })

  it('stores the two spellings the strict rules differ on, in their equivalent form', () => {
    const pixel = snapshotTokens({ themeId: 'pixel-retro', overrides: {} })
    expect(pixel['page.radius']).toBe('0cqw')
    const jp = snapshotTokens({ themeId: 'japanese-inspired', overrides: {} })
    expect(firstFamily(jp['font.body.family']!)).toBe('Shippori Mincho')
    expect(firstFamily(jp['font.h1.family']!)).toBe('Shippori Mincho')
  })
})

describe('presetRequestFor', () => {
  it('builds a request the themes:create channel accepts', () => {
    const style: NoteStyle = { themeId: 'forest', overrides: { 'color.highlight': '#2e7d32' } }
    const req = presetRequestFor('  Moss  ', style)
    const parsed = ThemeCreateRequestSchema.safeParse(req)
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.name).toBe('Moss')
    expect(req.basedOn).toBe('forest')
  })

  it('remembers plain paper as no aesthetic, and a saved preset by its id', () => {
    expect(presetRequestFor('A', { themeId: PLAIN_THEME_ID, overrides: {} }).basedOn).toBeNull()
    const base = saved()
    expect(presetRequestFor('B', { themeId: base.id, overrides: {} }, [base]).basedOn).toBe(base.id)
  })

  it('every built-in aesthetic produces an acceptable request', () => {
    for (const a of AESTHETICS) {
      const req = presetRequestFor(a.name, { themeId: a.id, overrides: {} })
      expect(ThemeCreateRequestSchema.safeParse(req).success).toBe(true)
    }
  })
})

describe('detachPreset (a deleted preset never changes a page’s look)', () => {
  const theme = saved({
    tokens: { 'color.highlight': '#111111', 'color.text': '#222222', 'font.body.size': '5cqw' }
  })

  it('keeps the look exactly, and the page’s own tweaks win', () => {
    const style: NoteStyle = { themeId: theme.id, overrides: { 'color.text': '#333333' } }
    const detached = detachPreset(style, theme)
    expect(detached).toEqual({
      themeId: PLAIN_THEME_ID,
      overrides: { ...theme.tokens, 'color.text': '#333333' }
    })
    expect(toPageStyle(detached, [])).toEqual(toPageStyle(style, [theme]))
  })

  it('returns any other page’s style untouched (same object)', () => {
    const other: NoteStyle = { themeId: 'forest', overrides: {} }
    expect(detachPreset(other, theme)).toBe(other)
  })

  it('does the same thing the main process does when it deletes the preset', () => {
    const db = openDatabase(':memory:')
    try {
      const created = createTheme(db, { name: 'Night', basedOn: 'forest', tokens: theme.tokens }, 1)
      const style: NoteStyle = { themeId: created.id, overrides: { 'color.text': '#333333' } }
      const note = createNote(db, 'page', 5, style)
      deleteTheme(db, created.id)
      expect(getNote(db, note.id).style).toEqual(detachPreset(style, created))
    } finally {
      db.close()
    }
  })

  it('works for a preset saved from a built-in: the detached page still looks like the original', () => {
    for (const a of AESTHETICS) {
      const original: NoteStyle = { themeId: a.id, overrides: { 'color.highlight': '#2e7d32' } }
      const t = saved({ tokens: snapshotTokens(original) })
      const onPreset: NoteStyle = { themeId: t.id, overrides: {} }
      const detached = detachPreset(onPreset, t)
      expect(canon(toPageStyle(detached, []).vars)).toEqual(canon(toPageStyle(original).vars))
    }
  })
})
