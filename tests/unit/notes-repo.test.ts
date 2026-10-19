import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  saveNote,
  setNoteFavorite
} from '../../src/main/db/notes'
import { IpcException } from '../../src/shared/ipc/result'
import { NOTE_CONTENT_MAX_BYTES } from '../../src/shared/model/notes'
import type { NoteDoc } from '../../src/shared/model/noteDoc'

const text = (t: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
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

describe('createNote / getNote', () => {
  it('creates an empty, untitled note at revision 1', () => {
    const n = createNote(db, undefined, 1000)
    expect(n).toMatchObject({
      title: '',
      excerpt: '',
      wordCount: 0,
      isFavorite: false,
      revision: 1,
      createdAt: 1000,
      updatedAt: 1000
    })
    expect(n.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(n.content).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it('trims the title and fills the NOT NULL columns with defaults', () => {
    const n = createNote(db, '  Plans  ')
    expect(n.title).toBe('Plans')
    const row = db
      .prepare('SELECT style_json, layout_json, objects_json FROM notes WHERE id = ?')
      .get(n.id) as Record<string, string>
    expect(JSON.parse(row['style_json'] as string)).toEqual({
      themeId: 'muse.plain@1',
      overrides: {}
    })
    expect(JSON.parse(row['layout_json'] as string)).toEqual({
      width: 820,
      minHeight: 1100,
      showGrid: false
    })
    expect(row['objects_json']).toBe('[]')
  })

  it('getNote returns what was created, and NOT_FOUND for an unknown id', () => {
    const n = createNote(db, 'A')
    expect(getNote(db, n.id)).toEqual(n)
    expect(code(() => getNote(db, 'ffffffff-ffff-4fff-8fff-ffffffffffff'))).toBe('NOT_FOUND')
  })
})

describe('saveNote', () => {
  it('stores content, title and derived fields and bumps the revision', () => {
    const n = createNote(db, '', 1000)
    const r = saveNote(
      db,
      { id: n.id, expectedRevision: 1, title: '  Hello  ', content: text('one two three') },
      2000
    )
    expect(r).toEqual({
      id: n.id,
      revision: 2,
      updatedAt: 2000,
      title: 'Hello',
      excerpt: 'one two three',
      wordCount: 3
    })
    const back = getNote(db, n.id)
    expect(back.content).toEqual(text('one two three'))
    expect(back.revision).toBe(2)
    expect(back.title).toBe('Hello')
    const plain = db.prepare('SELECT plain_text FROM notes WHERE id = ?').get(n.id) as {
      plain_text: string
    }
    expect(plain.plain_text).toBe('one two three')
  })

  it('detects a stale save (CONFLICT) and leaves the stored note untouched', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('first') })
    expect(
      code(() =>
        saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('stale') })
      )
    ).toBe('CONFLICT')
    const back = getNote(db, n.id)
    expect(back.content).toEqual(text('first'))
    expect(back.revision).toBe(2)
  })

  it('reports NOT_FOUND for unknown and for deleted notes', () => {
    const n = createNote(db, 'x')
    expect(
      code(() =>
        saveNote(db, {
          id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          expectedRevision: 1,
          title: '',
          content: text('a')
        })
      )
    ).toBe('NOT_FOUND')
    deleteNote(db, n.id)
    expect(
      code(() => saveNote(db, { id: n.id, expectedRevision: 1, title: '', content: text('a') }))
    ).toBe('NOT_FOUND')
  })

  it('refuses a document over 10 MB and changes nothing', () => {
    const n = createNote(db, 'x')
    const huge = text('a'.repeat(NOTE_CONTENT_MAX_BYTES + 1))
    expect(
      code(() => saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: huge }))
    ).toBe('VALIDATION')
    expect(getNote(db, n.id).revision).toBe(1)
  })

  it('keeps Japanese and emoji text intact', () => {
    const n = createNote(db, '日記 📝')
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: '日記 📝',
      content: text('今日はいい天気ですね 🌸')
    })
    const back = getNote(db, n.id)
    expect(back.title).toBe('日記 📝')
    expect(back.content).toEqual(text('今日はいい天気ですね 🌸'))
  })
})

describe('listNotes', () => {
  it('lists live notes, most recently edited first', () => {
    const a = createNote(db, 'A', 1000)
    const b = createNote(db, 'B', 2000)
    const c = createNote(db, 'C', 3000)
    saveNote(db, { id: a.id, expectedRevision: 1, title: 'A', content: text('edited last') }, 4000)
    expect(listNotes(db).map((n) => n.title)).toEqual(['A', 'C', 'B'])
    expect(listNotes(db)[0]).toMatchObject({ id: a.id, excerpt: 'edited last', wordCount: 2 })
    expect(c.id).not.toBe(b.id)
  })

  it('does not include content in summaries', () => {
    createNote(db, 'A')
    expect(Object.keys(listNotes(db)[0] as object).sort()).toEqual(
      ['createdAt', 'excerpt', 'id', 'isFavorite', 'title', 'updatedAt', 'wordCount'].sort()
    )
  })

  it('hides deleted notes', () => {
    const a = createNote(db, 'A')
    createNote(db, 'B')
    deleteNote(db, a.id)
    expect(listNotes(db).map((n) => n.title)).toEqual(['B'])
  })

  it('filters favorites', () => {
    const a = createNote(db, 'A')
    createNote(db, 'B')
    setNoteFavorite(db, a.id, true)
    expect(listNotes(db, { favoritesOnly: true }).map((n) => n.title)).toEqual(['A'])
    expect(listNotes(db, { favoritesOnly: false })).toHaveLength(2)
  })
})

describe('deleteNote', () => {
  it('soft-deletes: the row stays in the database but disappears from the app', () => {
    const n = createNote(db, 'keep me')
    expect(deleteNote(db, n.id, 5000)).toEqual({ id: n.id })
    const row = db.prepare('SELECT deleted_at, title FROM notes WHERE id = ?').get(n.id) as {
      deleted_at: number
      title: string
    }
    expect(row).toEqual({ deleted_at: 5000, title: 'keep me' })
    expect(code(() => getNote(db, n.id))).toBe('NOT_FOUND')
  })

  it('reports NOT_FOUND when deleting twice or deleting an unknown note', () => {
    const n = createNote(db, 'x')
    deleteNote(db, n.id)
    expect(code(() => deleteNote(db, n.id))).toBe('NOT_FOUND')
    expect(code(() => deleteNote(db, 'ffffffff-ffff-4fff-8fff-ffffffffffff'))).toBe('NOT_FOUND')
  })
})

describe('setNoteFavorite', () => {
  it('toggles without changing updated_at or revision', () => {
    const n = createNote(db, 'x', 1000)
    expect(setNoteFavorite(db, n.id, true)).toEqual({ id: n.id, isFavorite: true })
    let back = getNote(db, n.id)
    expect(back).toMatchObject({ isFavorite: true, revision: 1, updatedAt: 1000 })
    setNoteFavorite(db, n.id, false)
    back = getNote(db, n.id)
    expect(back.isFavorite).toBe(false)
  })

  it('does not break a pending save', () => {
    const n = createNote(db, 'x')
    setNoteFavorite(db, n.id, true)
    expect(() =>
      saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('ok') })
    ).not.toThrow()
  })

  it('reports NOT_FOUND for unknown or deleted notes', () => {
    const n = createNote(db, 'x')
    deleteNote(db, n.id)
    expect(code(() => setNoteFavorite(db, n.id, true))).toBe('NOT_FOUND')
  })
})

describe('search index stays in step with notes', () => {
  const fts = (q: string) =>
    (
      db.prepare('SELECT note_id FROM notes_fts WHERE notes_fts MATCH ?').all(`"${q}"`) as {
        note_id: string
      }[]
    ).map((r) => r.note_id)

  it('indexes on create, re-indexes on save, and removes on delete — one row per note', () => {
    const n = createNote(db, 'Groceries')
    expect(fts('Groceries')).toEqual([n.id])

    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'Shopping',
      content: text('bananas and oranges')
    })
    expect(fts('Groceries')).toEqual([])
    expect(fts('Shopping')).toEqual([n.id])
    expect(fts('oranges')).toEqual([n.id])
    expect((db.prepare('SELECT count(*) AS c FROM notes_fts').get() as { c: number }).c).toBe(1)

    deleteNote(db, n.id)
    expect(fts('oranges')).toEqual([])
    expect((db.prepare('SELECT count(*) AS c FROM notes_fts').get() as { c: number }).c).toBe(0)
  })

  it('finds Japanese text through the trigram index', () => {
    const n = createNote(db, '')
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: '',
      content: text('今日はいい天気ですね')
    })
    expect(fts('いい天気')).toEqual([n.id])
  })

  it('a failed save does not touch the index', () => {
    const n = createNote(db, 'Before')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'Before', content: text('alpha beta') })
    code(() =>
      saveNote(db, { id: n.id, expectedRevision: 1, title: 'After', content: text('gamma delta') })
    ) // stale
    expect(fts('alpha')).toEqual([n.id])
    expect(fts('gamma')).toEqual([])
  })
})
