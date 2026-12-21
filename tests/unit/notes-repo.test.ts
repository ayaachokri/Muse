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
      [
        'createdAt',
        'excerpt',
        'folderId',
        'id',
        'isArchived',
        'isFavorite',
        'isPinned',
        'tags',
        'themeId',
        'title',
        'tweakCount',
        'updatedAt',
        'wordCount'
      ].sort()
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

describe('appearance (style) is stored apart from content', () => {
  const style = {
    themeId: 'cosmic-muse',
    overrides: { 'font.body.family': "'Spectral', Georgia, serif", 'color.highlight': '#2e7d32' }
  }
  const raw = (id: string) =>
    db.prepare('SELECT style_json FROM notes WHERE id = ?').get(id) as { style_json: string }

  it('a new note starts with no aesthetic', () => {
    const n = createNote(db, 'x')
    expect(n.style).toEqual({ themeId: 'muse.plain@1', overrides: {} })
    expect(listNotes(db)[0]).toMatchObject({ themeId: 'muse.plain@1', tweakCount: 0 })
  })

  it('saving with a style stores it, returns it, and shows it in the list', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('hi'), style })
    expect(getNote(db, n.id).style).toEqual(style)
    expect(listNotes(db)[0]).toMatchObject({ themeId: 'cosmic-muse', tweakCount: 2 })
    expect(JSON.parse(raw(n.id).style_json)).toEqual(style)
  })

  it('a content-only save leaves the appearance exactly as it was', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('one'), style })
    saveNote(db, { id: n.id, expectedRevision: 2, title: 'x', content: text('two') })
    const back = getNote(db, n.id)
    expect(back.style).toEqual(style)
    expect(back.content).toEqual(text('two'))
  })

  it('a style change leaves the content exactly as it was', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('keep me') })
    const before = getNote(db, n.id).content
    saveNote(db, { id: n.id, expectedRevision: 2, title: 'x', content: before, style })
    expect(getNote(db, n.id).content).toEqual(before)
  })

  it('a new style replaces the old one completely (resetting a property removes its key)', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('a'), style })
    const reset = { themeId: 'cosmic-muse', overrides: { 'color.highlight': '#2e7d32' } }
    saveNote(db, { id: n.id, expectedRevision: 2, title: 'x', content: text('a'), style: reset })
    expect(getNote(db, n.id).style).toEqual(reset)
    saveNote(db, {
      id: n.id,
      expectedRevision: 3,
      title: 'x',
      content: text('a'),
      style: { themeId: 'muse.plain@1', overrides: {} }
    })
    expect(getNote(db, n.id).style).toEqual({ themeId: 'muse.plain@1', overrides: {} })
  })

  it('different notes keep different appearances', () => {
    const a = createNote(db, 'a')
    const b = createNote(db, 'b')
    saveNote(db, {
      id: a.id,
      expectedRevision: 1,
      title: 'a',
      content: text('a'),
      style: { themeId: 'forest', overrides: {} }
    })
    saveNote(db, {
      id: b.id,
      expectedRevision: 1,
      title: 'b',
      content: text('b'),
      style: { themeId: 'ocean', overrides: {} }
    })
    expect(getNote(db, a.id).style.themeId).toBe('forest')
    expect(getNote(db, b.id).style.themeId).toBe('ocean')
  })

  it('a refused (stale) save changes neither content nor appearance', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('first'), style })
    expect(
      code(() =>
        saveNote(db, {
          id: n.id,
          expectedRevision: 1,
          title: 'x',
          content: text('stale'),
          style: { themeId: 'forest', overrides: {} }
        })
      )
    ).toBe('CONFLICT')
    expect(getNote(db, n.id).style).toEqual(style)
  })

  it('a damaged stored style is repaired on read and never stops the note opening', () => {
    const n = createNote(db, 'x')
    for (const garbage of ['', '{', 'null', '[]', '"text"', '{"themeId":5}']) {
      db.prepare('UPDATE notes SET style_json = ? WHERE id = ?').run(garbage, n.id)
      expect(getNote(db, n.id).style).toEqual({ themeId: 'muse.plain@1', overrides: {} })
      expect(listNotes(db)).toHaveLength(1)
      expect(listNotes(db)[0]).toMatchObject({ themeId: 'muse.plain@1', tweakCount: 0 })
    }
  })

  it('a partly valid stored style keeps its valid parts', () => {
    const n = createNote(db, 'x')
    db.prepare('UPDATE notes SET style_json = ? WHERE id = ?').run(
      JSON.stringify({
        themeId: 'forest',
        overrides: { 'color.accent': '#123456', 'color.text': 'red', nope: '#fff' }
      }),
      n.id
    )
    expect(getNote(db, n.id).style).toEqual({
      themeId: 'forest',
      overrides: { 'color.accent': '#123456' }
    })
  })

  it('the Phase 3 placeholder style is a valid "no aesthetic" and stays untouched', () => {
    const n = createNote(db, 'x')
    expect(raw(n.id).style_json).toBe(JSON.stringify({ themeId: 'muse.plain@1', overrides: {} }))
  })

  it('a deleted note keeps its row but is gone from lists and opening', () => {
    const n = createNote(db, 'x')
    saveNote(db, { id: n.id, expectedRevision: 1, title: 'x', content: text('a'), style })
    deleteNote(db, n.id)
    expect(listNotes(db)).toHaveLength(0)
    expect(code(() => getNote(db, n.id))).toBe('NOT_FOUND')
  })
})

describe('creating a page in an aesthetic (from the gallery)', () => {
  const style = { themeId: 'dark-academia', overrides: { 'color.highlight': '#a8e6cf' } }

  it('stores the style the page was started with', () => {
    const n = createNote(db, 'Fresh', undefined, style)
    expect(n.style).toEqual(style)
    expect(getNote(db, n.id).style).toEqual(style)
    expect(listNotes(db)[0]).toMatchObject({ themeId: 'dark-academia', tweakCount: 1 })
  })
  it('without a style it is still plain paper', () => {
    expect(createNote(db, 'Plain').style).toEqual({ themeId: 'muse.plain@1', overrides: {} })
  })
  it('still starts empty and unsaved-free: revision 1, empty body', () => {
    const n = createNote(db, '', undefined, style)
    expect(n.revision).toBe(1)
    expect(n.content).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })
})

describe('page layout (width)', () => {
  const stored = (id: string) =>
    JSON.parse(
      (db.prepare('SELECT layout_json FROM notes WHERE id = ?').get(id) as { layout_json: string })
        .layout_json
    )

  it('a new page has the default geometry', () => {
    expect(createNote(db, 'x').layout).toEqual({ width: 820, minHeight: 1100, showGrid: false })
  })
  it('saving a width stores it and returns it, keeping the other fields', () => {
    const n = createNote(db, 'x')
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'x',
      content: text('a'),
      layout: { width: 700 }
    })
    expect(getNote(db, n.id).layout).toEqual({ width: 700, minHeight: 1100, showGrid: false })
    expect(stored(n.id)).toEqual({ width: 700, minHeight: 1100, showGrid: false })
  })
  it('a save without a layout leaves the width alone', () => {
    const n = createNote(db, 'x')
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'x',
      content: text('a'),
      layout: { width: 940 }
    })
    saveNote(db, { id: n.id, expectedRevision: 2, title: 'x', content: text('b') })
    expect(getNote(db, n.id).layout.width).toBe(940)
  })
  it('keeps whatever else was stored in the geometry', () => {
    const n = createNote(db, 'x')
    db.prepare('UPDATE notes SET layout_json = ? WHERE id = ?').run(
      JSON.stringify({ width: 820, minHeight: 1500, showGrid: true }),
      n.id
    )
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'x',
      content: text('a'),
      layout: { width: 600 }
    })
    expect(stored(n.id)).toEqual({ width: 600, minHeight: 1500, showGrid: true })
  })
  it('a damaged stored layout is repaired on read and never stops the page opening', () => {
    const n = createNote(db, 'x')
    for (const garbage of ['', '{', 'null', '[]', '{"width":5}', '{"width":"wide"}']) {
      db.prepare('UPDATE notes SET layout_json = ? WHERE id = ?').run(garbage, n.id)
      expect(getNote(db, n.id).layout).toEqual({ width: 820, minHeight: 1100, showGrid: false })
    }
  })
  it('a damaged layout is repaired by the next width save', () => {
    const n = createNote(db, 'x')
    db.prepare('UPDATE notes SET layout_json = ? WHERE id = ?').run('{', n.id)
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'x',
      content: text('a'),
      layout: { width: 720 }
    })
    expect(stored(n.id)).toEqual({ width: 720, minHeight: 1100, showGrid: false })
  })
  it('a refused (stale) save leaves the width alone', () => {
    const n = createNote(db, 'x')
    saveNote(db, {
      id: n.id,
      expectedRevision: 1,
      title: 'x',
      content: text('a'),
      layout: { width: 700 }
    })
    expect(
      code(() =>
        saveNote(db, {
          id: n.id,
          expectedRevision: 1,
          title: 'x',
          content: text('b'),
          layout: { width: 900 }
        })
      )
    ).toBe('CONFLICT')
    expect(getNote(db, n.id).layout.width).toBe(700)
  })
})
