import { randomUUID } from 'node:crypto'
import type { Db } from './connection'
import { IpcException } from '@shared/ipc/result'
import { MAX_STYLE_BYTES, parseStoredStyle, PLAIN_THEME_ID } from '@shared/model/noteStyle'
import {
  isUserThemeId,
  MAX_THEME_BYTES,
  MAX_USER_THEMES,
  parseStoredTokens,
  USER_THEME_PREFIX,
  type ThemeCreateRequest,
  type ThemeDeleteResponse,
  type ThemeSetFavoriteResponse,
  type ThemesListResponse,
  type UserTheme
} from '@shared/model/userTheme'

/**
 * Everything the app does to the `themes` and `theme_favorites` tables (both from 001_init.sql,
 * so there is no migration). Built-in aesthetics live in code; only saved presets have rows.
 * `theme_favorites` holds favorites for both kinds, keyed by theme id.
 */

interface ThemeRow {
  id: string
  name: string
  based_on: string | null
  tokens_json: string
  created_at: number
  updated_at: number
}

const toTheme = (r: ThemeRow, favorites: ReadonlySet<string>): UserTheme => ({
  id: r.id,
  name: r.name,
  basedOn: r.based_on,
  tokens: parseStoredTokens(r.tokens_json),
  isFavorite: favorites.has(r.id),
  createdAt: r.created_at,
  updatedAt: r.updated_at
})

const favoriteIds = (db: Db): Set<string> =>
  new Set(
    (db.prepare('SELECT theme_id FROM theme_favorites').all() as { theme_id: string }[]).map(
      (r) => r.theme_id
    )
  )

export function listThemes(db: Db): ThemesListResponse {
  const favorites = favoriteIds(db)
  const rows = db
    .prepare(
      `SELECT id, name, based_on, tokens_json, created_at, updated_at
         FROM themes ORDER BY created_at DESC, rowid DESC`
    )
    .all() as ThemeRow[]
  return {
    themes: rows.map((r) => toTheme(r, favorites)),
    favoriteBuiltIns: [...favorites].filter((id) => !id.startsWith(USER_THEME_PREFIX)).sort()
  }
}

export function createTheme(
  db: Db,
  req: ThemeCreateRequest,
  now: number = Date.now(),
  id: string = `${USER_THEME_PREFIX}${randomUUID()}`
): UserTheme {
  const tokensJson = JSON.stringify(req.tokens)
  if (Buffer.byteLength(tokensJson, 'utf8') > MAX_THEME_BYTES) {
    throw new IpcException('VALIDATION', 'This preset is too large to save.')
  }

  const create = db.transaction(() => {
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM themes').get() as { n: number }
    if (n >= MAX_USER_THEMES) {
      throw new IpcException(
        'VALIDATION',
        `You can keep up to ${MAX_USER_THEMES} presets. Delete one to make room.`
      )
    }
    db.prepare(
      `INSERT INTO themes (id, name, based_on, tokens_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.name, req.basedOn, tokensJson, now, now)
  })
  create()

  return {
    id,
    name: req.name,
    basedOn: req.basedOn,
    tokens: parseStoredTokens(tokensJson),
    isFavorite: false,
    createdAt: now,
    updatedAt: now
  }
}

/**
 * Deleting a preset must never change how any page looks. Every page that used it keeps the
 * preset's values as its own tweaks (the page's own tweaks win where both set a property) and
 * falls back to plain paper underneath. All of it happens in one transaction.
 *
 * The detach is appearance-only metadata, like favoriting: it does not bump a page's `revision`
 * or `updated_at`, so it can never cause a save conflict or reorder the ledger.
 */
export function deleteTheme(db: Db, id: string): ThemeDeleteResponse {
  const remove = db.transaction((): ThemeDeleteResponse => {
    const row = db.prepare('SELECT tokens_json FROM themes WHERE id = ?').get(id) as
      { tokens_json: string } | undefined
    if (!row) throw new IpcException('NOT_FOUND', 'That preset no longer exists.')
    const tokens = parseStoredTokens(row.tokens_json)

    // `instr` is only a cheap pre-filter (it also skips a damaged row's JSON safely); the exact
    // theme id is checked after a lenient parse.
    const candidates = db
      .prepare('SELECT id, style_json FROM notes WHERE instr(style_json, ?) > 0')
      .all(id) as { id: string; style_json: string }[]

    const update = db.prepare('UPDATE notes SET style_json = ? WHERE id = ?')
    let detached = 0
    for (const note of candidates) {
      const { style } = parseStoredStyle(note.style_json)
      if (style.themeId !== id) continue
      const next = JSON.stringify({
        themeId: PLAIN_THEME_ID,
        overrides: { ...tokens, ...style.overrides }
      })
      if (Buffer.byteLength(next, 'utf8') > MAX_STYLE_BYTES) {
        throw new IpcException(
          'VALIDATION',
          'A page using this preset has too many settings to detach.'
        )
      }
      update.run(next, note.id)
      detached += 1
    }

    db.prepare('DELETE FROM theme_favorites WHERE theme_id = ?').run(id)
    db.prepare('DELETE FROM themes WHERE id = ?').run(id)
    return { id, detachedNotes: detached }
  })
  return remove()
}

/**
 * Favorite a built-in aesthetic (by slug) or a saved preset. Main does not know the built-in
 * list (it lives in the renderer), so an unknown slug is simply stored and ignored on display;
 * a saved preset id, however, must exist.
 */
export function setThemeFavorite(
  db: Db,
  themeId: string,
  value: boolean,
  now: number = Date.now()
): ThemeSetFavoriteResponse {
  if (themeId === PLAIN_THEME_ID) {
    throw new IpcException('VALIDATION', 'Plain paper is not an aesthetic.')
  }
  if (isUserThemeId(themeId)) {
    const exists = db.prepare('SELECT 1 FROM themes WHERE id = ?').get(themeId)
    if (!exists) throw new IpcException('NOT_FOUND', 'That preset no longer exists.')
  }
  if (value) {
    db.prepare('INSERT OR IGNORE INTO theme_favorites (theme_id, created_at) VALUES (?, ?)').run(
      themeId,
      now
    )
  } else {
    db.prepare('DELETE FROM theme_favorites WHERE theme_id = ?').run(themeId)
  }
  return { themeId, isFavorite: value }
}
