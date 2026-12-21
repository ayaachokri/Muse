import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createFolder, organizeNote } from '../../src/main/db/library'
import { loadMigrations } from '../../src/main/db/migrate'
import { createNote, deleteNote, saveNote } from '../../src/main/db/notes'
import { searchNotes } from '../../src/main/db/search'
import { restoreNote } from '../../src/main/db/trash'
import { findMatches, snippetOf, type SearchRequest } from '../../src/shared/model/search'

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

const write = (title: string, body: string, now = 1): string => {
  const { id } = createNote(db, title, now)
  saveNote(
    db,
    {
      id,
      expectedRevision: 1,
      title,
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }]
      }
    },
    now
  )
  return id
}
const titles = (query: string, more: Partial<SearchRequest> = {}) =>
  searchNotes(db, { query, ...more }).results.map((r) => r.title)

describe('search', () => {
  it('finds parts of words in titles and text, ignoring case and accents', () => {
    write('Café plans', 'Buy LAVENDER soap')
    for (const q of ['cafe', 'CAFÉ', 'vend', 'soap plans', 'so']) {
      expect(titles(q), q).toEqual(['Café plans'])
    }
    expect(titles('lavender missing')).toEqual([])
    expect(titles('   ')).toEqual([])
  })

  it('treats punctuation in the query as ordinary characters', () => {
    write('Odd', 'say "hi" at 100% (now) a_b')
    for (const q of ['"hi"', '100%', '(now)', 'a_b', '%']) expect(titles(q), q).toEqual(['Odd'])
    for (const q of ['OR', 'NOT', '*', 'ab_', '\\']) expect(titles(q), q).toEqual([])
  })

  it('matches tags and folder names, and filters by them', () => {
    const id = write('Page', 'text')
    write('Other', 'text')
    const folderId = createFolder(db, { name: 'Sketchbook', parentId: null }).id
    organizeNote(db, { id, folderId, tags: ['watercolor'] })
    expect(titles('watercolor')).toEqual(['Page'])
    expect(titles('sketch')).toEqual(['Page'])
    expect(titles('text', { folderId })).toEqual(['Page'])
    expect(titles('text', { folderId: null })).toEqual(['Other'])
  })

  it('puts title matches first, and leaves out Trash and (unless asked) the archive', () => {
    write('moon', 'x', 1)
    const b = write('b', 'the moon', 2)
    expect(titles('moon')).toEqual(['moon', 'b'])
    expect(titles('moon', { sort: 'updated' })).toEqual(['b', 'moon'])
    organizeNote(db, { id: b, isArchived: true })
    expect(titles('moon')).toEqual(['moon'])
    expect(titles('moon', { includeArchived: true })).toEqual(['moon', 'b'])
    deleteNote(db, b)
    expect(titles('moon', { includeArchived: true })).toEqual(['moon'])
    restoreNote(db, b)
    expect(titles('moon', { includeArchived: true })).toEqual(['moon', 'b'])
  })

  it('counts every match but returns at most 100', () => {
    for (let i = 0; i < 120; i++) write(`n${i}`, 'common words')
    const found = searchNotes(db, { query: 'common' })
    expect([found.total, found.results.length]).toEqual([120, 100])
  })

  it('cuts a snippet around the match and marks the accented original', () => {
    expect(snippetOf(`${'a '.repeat(200)}needle end`, ['needle'])).toMatch(/^….*needle end$/)
    expect(findMatches('Le café', ['cafe'])).toEqual([[3, 7]])
  })
})

describe('upgrading the search index', () => {
  it('indexes existing pages, including writing in their sticky notes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'muse-003-'))
    try {
      const file = join(dir, 'muse.db')
      const old = openDatabase(file, { migrations: loadMigrations().slice(0, 2) })
      const sticky = {
        id: '6f1c2b52-8d7e-4a4c-9a55-0c1f4b0f9a11',
        kind: 'sticky',
        layer: 'above',
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        rotation: 0,
        locked: false,
        opacity: 1,
        style: {},
        text: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hidden treasure' }] }]
        }
      }
      old
        .prepare(
          `INSERT INTO notes (id, title, content_json, style_json, layout_json, objects_json,
             created_at, updated_at) VALUES (?, 'Old', '{"type":"doc"}', '{}', '{}', ?, 1, 1)`
        )
        .run('7f1c2b52-8d7e-4a4c-9a55-0c1f4b0f9a11', JSON.stringify([sticky]))
      old.close()

      const upgraded = openDatabase(file)
      expect(searchNotes(upgraded, { query: 'treasure' }).results[0]?.snippet).toContain('hidden')
      upgraded.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
