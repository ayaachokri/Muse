import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, getNote, listNotes, saveNote } from '../../src/main/db/notes'
import { createTheme, deleteTheme, listThemes, setThemeFavorite } from '../../src/main/db/themes'
import { dispatch } from '../../src/main/ipc/dispatch'
import { Channels } from '../../src/shared/ipc/channels'
import type { Channel } from '../../src/shared/ipc/contract'
import { IpcException } from '../../src/shared/ipc/result'
import { FONT_STACKS } from '../../src/shared/model/tokenCatalog'
import { PLAIN_THEME_ID } from '../../src/shared/model/noteStyle'
import {
  MAX_USER_THEMES,
  ThemeCreateRequestSchema,
  ThemeDeleteRequestSchema,
  ThemeSetFavoriteRequestSchema,
  isUserThemeId,
  parseStoredTokens,
  validateThemeTokens,
  type ThemeCreateRequest
} from '../../src/shared/model/userTheme'

const FONT = [...FONT_STACKS][0] as string
const GOOD_TOKENS = {
  'color.highlight': '#2e7d32',
  'font.body.size': '5.6cqw',
  'font.body.family': FONT
}
const req = (over: Partial<ThemeCreateRequest> = {}): ThemeCreateRequest => ({
  name: 'Night shift',
  basedOn: 'cosmic-muse',
  tokens: { ...GOOD_TOKENS },
  ...over
})

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

const code = (fn: () => unknown): string | undefined => {
  try {
    fn()
  } catch (e) {
    return e instanceof IpcException ? e.code : `OTHER:${String(e)}`
  }
  return undefined
}

describe('preset token validation', () => {
  it('accepts values that pass the catalog specs', () => {
    expect(validateThemeTokens(GOOD_TOKENS)).toBeNull()
    expect(validateThemeTokens({})).toBeNull()
  })

  it('refuses unknown settings, bad values and anything that is not a plain object', () => {
    expect(validateThemeTokens({ 'not.a.token': '#fff' })).not.toBeNull()
    expect(validateThemeTokens({ 'color.highlight': 'red' })).not.toBeNull()
    expect(validateThemeTokens({ 'font.body.size': '999cqw' })).not.toBeNull()
    expect(validateThemeTokens({ 'font.body.family': 'Comic Sans MS' })).not.toBeNull()
    expect(validateThemeTokens({ 'color.highlight': 5 })).not.toBeNull()
    for (const bad of [null, undefined, 'x', 3, [], [['a', 'b']]]) {
      expect(validateThemeTokens(bad)).not.toBeNull()
    }
  })

  it('refuses CSS smuggled through a colour or a font', () => {
    const attacks = [
      'url(https://evil.example/x.png)',
      '#fff; background: url(x)',
      'red} body{display:none',
      "#fff'/*"
    ]
    for (const a of attacks) {
      expect(validateThemeTokens({ 'color.highlight': a })).not.toBeNull()
      expect(validateThemeTokens({ 'font.body.family': a })).not.toBeNull()
    }
  })

  it('reads damaged stored tokens leniently, keeping what is still valid', () => {
    const stored = JSON.stringify({ ...GOOD_TOKENS, 'color.highlight': 'nope', 'x.y': '#fff' })
    expect(parseStoredTokens(stored)).toEqual({
      'font.body.size': '5.6cqw',
      'font.body.family': FONT
    })
    expect(parseStoredTokens('{not json')).toEqual({})
    expect(parseStoredTokens('[1,2]')).toEqual({})
  })
})

describe('request schemas', () => {
  it('trims the name and refuses empty, long and multi-line names', () => {
    const ok = ThemeCreateRequestSchema.safeParse(req({ name: '  Night shift  ' }))
    expect(ok.success && ok.data.name).toBe('Night shift')
    for (const name of ['', '   ', 'a'.repeat(61), 'a\nb']) {
      expect(ThemeCreateRequestSchema.safeParse(req({ name })).success).toBe(false)
    }
  })

  it('refuses unexpected fields and a malformed basedOn', () => {
    expect(ThemeCreateRequestSchema.safeParse({ ...req(), extra: 1 }).success).toBe(false)
    expect(ThemeCreateRequestSchema.safeParse(req({ basedOn: '../x' })).success).toBe(false)
    expect(ThemeCreateRequestSchema.safeParse(req({ basedOn: null })).success).toBe(true)
  })

  it('only lets saved presets be deleted, and plain paper never be favorited', () => {
    expect(ThemeDeleteRequestSchema.safeParse({ id: 'user.abc' }).success).toBe(true)
    expect(ThemeDeleteRequestSchema.safeParse({ id: 'cosmic-muse' }).success).toBe(false)
    expect(ThemeDeleteRequestSchema.safeParse({ id: PLAIN_THEME_ID }).success).toBe(false)
    expect(
      ThemeSetFavoriteRequestSchema.safeParse({ themeId: PLAIN_THEME_ID, value: true }).success
    ).toBe(false)
    expect(
      ThemeSetFavoriteRequestSchema.safeParse({ themeId: 'cosmic-muse', value: true }).success
    ).toBe(true)
    expect(isUserThemeId('user.1')).toBe(true)
    expect(isUserThemeId('cosmic-muse')).toBe(false)
  })
})

describe('createTheme / listThemes', () => {
  it('stores a preset and lists it, newest first', () => {
    const a = createTheme(db, req({ name: 'First' }), 1000)
    const b = createTheme(db, req({ name: 'Second' }), 2000)
    expect(a.id.startsWith('user.')).toBe(true)
    expect(a).toMatchObject({
      name: 'First',
      basedOn: 'cosmic-muse',
      tokens: GOOD_TOKENS,
      isFavorite: false,
      createdAt: 1000
    })
    const { themes, favoriteBuiltIns } = listThemes(db)
    expect(themes.map((t) => t.name)).toEqual(['Second', 'First'])
    expect(themes[0]?.id).toBe(b.id)
    expect(favoriteBuiltIns).toEqual([])
  })

  it('stops at the preset limit with a clear message', () => {
    for (let i = 0; i < MAX_USER_THEMES; i++) createTheme(db, req({ name: `P${i}` }), i)
    expect(code(() => createTheme(db, req()))).toBe('VALIDATION')
    expect(listThemes(db).themes).toHaveLength(MAX_USER_THEMES)
  })
})

describe('favorites', () => {
  it('favorites built-in aesthetics and saved presets, and unfavorites them', () => {
    const t = createTheme(db, req(), 1)
    setThemeFavorite(db, 'forest', true)
    setThemeFavorite(db, 'cosmic-muse', true)
    setThemeFavorite(db, t.id, true)
    let list = listThemes(db)
    expect(list.favoriteBuiltIns).toEqual(['cosmic-muse', 'forest'])
    expect(list.themes[0]?.isFavorite).toBe(true)

    setThemeFavorite(db, 'forest', false)
    setThemeFavorite(db, t.id, false)
    list = listThemes(db)
    expect(list.favoriteBuiltIns).toEqual(['cosmic-muse'])
    expect(list.themes[0]?.isFavorite).toBe(false)
  })

  it('is idempotent', () => {
    setThemeFavorite(db, 'forest', true)
    setThemeFavorite(db, 'forest', true)
    expect(listThemes(db).favoriteBuiltIns).toEqual(['forest'])
    setThemeFavorite(db, 'forest', false)
    setThemeFavorite(db, 'forest', false)
    expect(listThemes(db).favoriteBuiltIns).toEqual([])
  })

  it('refuses a saved preset that does not exist, and plain paper', () => {
    expect(code(() => setThemeFavorite(db, 'user.ghost', true))).toBe('NOT_FOUND')
    expect(code(() => setThemeFavorite(db, PLAIN_THEME_ID, true))).toBe('VALIDATION')
  })
})

describe('deleteTheme: pages keep their look', () => {
  const styled = (themeId: string, overrides: Record<string, string> = {}) => {
    const n = createNote(db, 'page', 5000, { themeId, overrides })
    return n.id
  }

  it('detaches every page that used the preset, baking its values in as tweaks', () => {
    const t = createTheme(db, req(), 1)
    const a = styled(t.id)
    const b = styled(t.id, { 'color.highlight': '#112233' }) // the page's own tweak wins
    const other = styled('forest', { 'color.highlight': '#445566' })

    const res = deleteTheme(db, t.id)
    expect(res).toEqual({ id: t.id, detachedNotes: 2 })

    expect(getNote(db, a).style).toEqual({ themeId: PLAIN_THEME_ID, overrides: GOOD_TOKENS })
    expect(getNote(db, b).style).toEqual({
      themeId: PLAIN_THEME_ID,
      overrides: { ...GOOD_TOKENS, 'color.highlight': '#112233' }
    })
    // an unrelated page is untouched
    expect(getNote(db, other).style).toEqual({
      themeId: 'forest',
      overrides: { 'color.highlight': '#445566' }
    })
    expect(listThemes(db).themes).toEqual([])
  })

  it('does not bump revision or updated_at, so it never causes a save conflict', () => {
    const t = createTheme(db, req(), 1)
    const id = styled(t.id)
    const before = getNote(db, id)
    deleteTheme(db, t.id)
    const after = getNote(db, id)
    expect(after.revision).toBe(before.revision)
    expect(after.updatedAt).toBe(before.updatedAt)
    // …and a save the page already had in flight still goes through
    expect(() =>
      saveNote(db, {
        id,
        expectedRevision: before.revision,
        title: 'page',
        content: before.content as never
      })
    ).not.toThrow()
  })

  it('reports the new look in the list summaries', () => {
    const t = createTheme(db, req(), 1)
    styled(t.id)
    deleteTheme(db, t.id)
    const [summary] = listNotes(db)
    expect(summary).toMatchObject({ themeId: PLAIN_THEME_ID, tweakCount: 3 })
  })

  it('also detaches pages that were deleted (soft), so a later restore stays correct', () => {
    const t = createTheme(db, req(), 1)
    const id = styled(t.id)
    db.prepare('UPDATE notes SET deleted_at = 1 WHERE id = ?').run(id)
    expect(deleteTheme(db, t.id).detachedNotes).toBe(1)
    const row = db.prepare('SELECT style_json FROM notes WHERE id = ?').get(id) as {
      style_json: string
    }
    expect(JSON.parse(row.style_json).themeId).toBe(PLAIN_THEME_ID)
  })

  it('is not confused by a damaged page or by a similar-looking preset id', () => {
    const t = createTheme(db, req(), 1, 'user.abc')
    const longer = createTheme(db, req({ name: 'Longer' }), 2, 'user.abcdef')
    const broken = styled('forest')
    db.prepare('UPDATE notes SET style_json = ? WHERE id = ?').run('{broken user.abc', broken)
    const keep = styled(longer.id)

    expect(deleteTheme(db, t.id).detachedNotes).toBe(0)
    expect(getNote(db, keep).style.themeId).toBe(longer.id)
  })

  it('removes the preset’s favorite mark and the row, and a second delete is NOT_FOUND', () => {
    const t = createTheme(db, req(), 1)
    setThemeFavorite(db, t.id, true)
    deleteTheme(db, t.id)
    expect(db.prepare('SELECT COUNT(*) AS n FROM theme_favorites').get()).toEqual({ n: 0 })
    expect(code(() => deleteTheme(db, t.id))).toBe('NOT_FOUND')
  })

  it('is all-or-nothing: if the last step fails, no page and no preset has changed', () => {
    const t = createTheme(db, req(), 1)
    const id = styled(t.id)
    const before = getNote(db, id).style
    db.exec('DROP TABLE theme_favorites') // makes the final step of the transaction fail
    expect(code(() => deleteTheme(db, t.id))).toMatch(/^OTHER/)
    expect(getNote(db, id).style).toEqual(before)
    expect(db.prepare('SELECT COUNT(*) AS n FROM themes').get()).toEqual({ n: 1 })
  })
})

describe('themes IPC (through the real dispatch pipeline)', () => {
  const ctx = { senderUrl: 'app://x', isTrusted: () => true }
  const run = (channel: Channel, raw: unknown, handler?: () => unknown) =>
    dispatch(
      channel as never,
      ctx,
      raw,
      (handler ??
        (() => {
          throw new Error('handler must not run for invalid requests')
        })) as never
    )

  it('has a contract entry for every themes channel', () => {
    for (const c of [
      Channels.themesList,
      Channels.themesCreate,
      Channels.themesDelete,
      Channels.themesSetFavorite
    ]) {
      expect(c.startsWith('themes:')).toBe(true)
    }
  })

  it('rejects invalid create requests before any handler runs', async () => {
    const bad: unknown[] = [
      { ...req(), extra: 1 },
      req({ name: '' }),
      req({ tokens: { 'color.highlight': 'url(x)' } }),
      req({ tokens: { nope: '#fff' } }),
      { name: 'x', basedOn: null }
    ]
    for (const raw of bad) {
      expect(await run(Channels.themesCreate, raw)).toMatchObject({
        ok: false,
        error: { code: 'VALIDATION' }
      })
    }
  })

  it('rejects deleting a built-in aesthetic or a malformed id', async () => {
    for (const id of ['cosmic-muse', PLAIN_THEME_ID, '../x', 5]) {
      expect((await run(Channels.themesDelete, { id })).ok).toBe(false)
    }
  })

  it('round-trips create → list → favorite → delete with validated responses', async () => {
    const created = await run(Channels.themesCreate, req(), () => createTheme(db, req(), 10))
    expect(created.ok).toBe(true)
    if (!created.ok) return
    const id = (created.data as { id: string }).id

    const listed = await run(Channels.themesList, undefined, () => listThemes(db))
    expect(listed).toMatchObject({ ok: true, data: { themes: [{ id }], favoriteBuiltIns: [] } })

    const fav = await run(Channels.themesSetFavorite, { themeId: id, value: true }, () =>
      setThemeFavorite(db, id, true)
    )
    expect(fav).toMatchObject({ ok: true, data: { themeId: id, isFavorite: true } })

    const del = await run(Channels.themesDelete, { id }, () => deleteTheme(db, id))
    expect(del).toMatchObject({ ok: true, data: { id, detachedNotes: 0 } })

    const gone = await run(Channels.themesDelete, { id }, () => deleteTheme(db, id))
    expect(gone).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })
})
