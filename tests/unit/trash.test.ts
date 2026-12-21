import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, deleteNote, getNote, listNotes, saveNote } from '../../src/main/db/notes'
import { REVISION_POLICY } from '../../src/main/db/revisions'
import { listTrash, purgeNotes, restoreNote } from '../../src/main/db/trash'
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

const write = (id: string, revision: number, body: string, now: number, objects?: []) =>
  saveNote(db, { id, expectedRevision: revision, title: 'Page', content: text(body), objects }, now)
const copies = (reason = 'interval') =>
  db
    .prepare('SELECT content_json FROM note_revisions WHERE reason = ? ORDER BY created_at')
    .all(reason) as { content_json: string }[]
const found = (term: string): number =>
  (
    db.prepare('SELECT count(*) AS n FROM notes_fts WHERE notes_fts MATCH ?').get(term) as {
      n: number
    }
  ).n

describe('Trash', () => {
  it('lists a deleted page and restores it unchanged, searchable again', () => {
    const { id } = createNote(db, 'Page', 1)
    write(id, 1, 'lavender', 2)
    const before = getNote(db, id)
    deleteNote(db, id, 3)
    expect(listTrash(db)).toMatchObject([{ id, title: 'Page', deletedAt: 3 }])
    expect(found('lavender')).toBe(0)

    restoreNote(db, id)
    expect(getNote(db, id)).toEqual(before)
    expect(listTrash(db)).toEqual([])
    expect(found('lavender')).toBe(1)
  })

  it('permanently removes only pages that are in the Trash', () => {
    const live = createNote(db, 'Live')
    const gone = createNote(db, 'Gone')
    deleteNote(db, gone.id)
    expect(purgeNotes(db, [live.id, gone.id])).toEqual({ removed: 1 })
    expect(listNotes(db).map((n) => n.id)).toEqual([live.id])
    expect(listTrash(db)).toEqual([])
  })

  it('refuses to restore a page that is not there', () => {
    const { id } = createNote(db, 'Live')
    expect(() => restoreNote(db, id)).toThrow('no longer in the Trash')
  })
})

describe('recovery copies', () => {
  const gap = REVISION_POLICY.everyMs

  it('keeps what a save replaces, at spaced intervals', () => {
    const { id } = createNote(db, 'Page', 0)
    write(id, 1, 'one', 1000)
    write(id, 2, 'two', 2000)
    write(id, 3, 'three', 1000 + gap)
    expect(copies().map((c) => c.content_json.match(/one|two|three/)?.[0])).toEqual([
      undefined,
      'two'
    ])
  })

  it('keeps only the newest routine copies', () => {
    const { id } = createNote(db, 'Page', 0)
    for (let i = 1; i <= REVISION_POLICY.keep + 5; i++) write(id, i, `v${i}`, i * gap)
    expect(copies()).toHaveLength(REVISION_POLICY.keep)
  })

  it('permanently keeps stored objects that a save would lose, once', () => {
    const { id } = createNote(db, 'Page', 0)
    const damaged = '[{"kind":"mystery","id":"x"}]'
    db.prepare('UPDATE notes SET objects_json = ? WHERE id = ?').run(damaged, id)
    write(id, 1, 'edit', 1000, [])
    db.prepare('UPDATE notes SET objects_json = ? WHERE id = ?').run(damaged, id)
    write(id, 2, 'edit again', 2000, [])
    expect(copies('manual')).toHaveLength(1)
  })

  it('takes no copy for a stale save', () => {
    const { id } = createNote(db, 'Page', 0)
    write(id, 1, 'one', 1000)
    const before = copies().length
    expect(() => write(id, 1, 'stale', 5 * gap)).toThrow()
    expect(copies()).toHaveLength(before)
  })
})
