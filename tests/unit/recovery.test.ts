import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, deleteNote, getNote, saveNote } from '../../src/main/db/notes'
import { REVISION_POLICY } from '../../src/main/db/revisions'
import {
  listRecoveryCopies,
  listRecoveryPages,
  restoreRecoveryCopy
} from '../../src/main/db/recovery'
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

const EVERY = REVISION_POLICY.everyMs
/** Three saves spaced past the copy interval → three copies: the blank titled page, v1 and v2. */
function history() {
  const { id } = createNote(db, 'Draft', 1)
  saveNote(db, { id, expectedRevision: 1, title: 'Draft', content: text('first words') }, 1000)
  saveNote(db, { id, expectedRevision: 2, title: 'Draft 2', content: text('second words') }, 1000 + EVERY + 1)
  saveNote(db, { id, expectedRevision: 3, title: 'Draft 3', content: text('third words here') }, 1000 + 2 * EVERY + 2)
  return id
}

describe('recovery copies', () => {
  it('lists pages with copies and each copy newest first, with a readable summary', () => {
    const id = history()
    expect(listRecoveryPages(db)).toMatchObject([{ noteId: id, title: 'Draft 3', copies: 3 }])
    const { title, copies } = listRecoveryCopies(db, id)
    expect(title).toBe('Draft 3')
    expect(copies.map((c) => c.excerpt)).toEqual(['second words', 'first words', ''])
    expect(copies[0]).toMatchObject({ reason: 'interval', title: 'Draft 2', wordCount: 2, objectCount: 0, damaged: false })
  })

  it('leaves out pages in the Trash and refuses to list their copies', () => {
    const id = history()
    deleteNote(db, id, 5)
    expect(listRecoveryPages(db)).toEqual([])
    expect(() => listRecoveryCopies(db, id)).toThrow(/no longer exists/)
  })

  it('puts a copy back, keeps what was there as a copy, and can be undone', () => {
    const id = history()
    const [newer, older] = listRecoveryCopies(db, id).copies // older = 'first words'
    const before = getNote(db, id)

    const out = restoreRecoveryCopy(db, id, older!.id, 99_000_000)
    expect(out.revision).toBe(before.revision + 1)
    const after = getNote(db, id)
    expect(after).toMatchObject({ title: 'Draft', excerpt: 'first words', wordCount: 2, revision: before.revision + 1, updatedAt: 99_000_000 })
    expect(newer).toBeTruthy()

    const copies = listRecoveryCopies(db, id).copies
    const kept = copies.find((c) => c.reason === 'pre-restore')!
    expect(kept).toMatchObject({ title: 'Draft 3', excerpt: 'third words here' })

    // undo: put the kept copy back
    restoreRecoveryCopy(db, id, kept.id, 99_000_001)
    expect(getNote(db, id)).toMatchObject({ title: 'Draft 3', excerpt: 'third words here' })
  })

  it('makes the restored text searchable and the old text not', () => {
    const id = history()
    const older = listRecoveryCopies(db, id).copies[1]!
    const hits = (q: string) =>
      (db.prepare('SELECT count(*) AS n FROM notes_fts WHERE notes_fts MATCH ?').get(q) as { n: number }).n
    expect(hits('third')).toBe(1)
    restoreRecoveryCopy(db, id, older.id)
    expect(hits('third')).toBe(0)
    expect(hits('first')).toBe(1)
  })

  it('refuses a copy of another page, a missing copy, an unreadable copy, and a trashed page', () => {
    const a = history()
    const b = createNote(db, 'Other', 2).id
    const copy = listRecoveryCopies(db, a).copies[0]!
    expect(() => restoreRecoveryCopy(db, b, copy.id)).toThrow(/no longer exists/)
    expect(() => restoreRecoveryCopy(db, a, '00000000-0000-4000-8000-000000000000')).toThrow(/no longer exists/)
    db.prepare('UPDATE note_revisions SET content_json = ? WHERE id = ?').run('{broken', copy.id)
    expect(() => restoreRecoveryCopy(db, a, copy.id)).toThrow(/cannot be read/)
    expect(listRecoveryCopies(db, a).copies[0]).toMatchObject({ excerpt: '', wordCount: 0 })
    deleteNote(db, a, 7)
    const other = listRecoveryCopies(db, b).copies
    expect(other).toEqual([])
    expect(() => restoreRecoveryCopy(db, a, copy.id)).toThrow(/no longer exists/)
  })

  it('a failed restore changes nothing', () => {
    const id = history()
    const copy = listRecoveryCopies(db, id).copies[0]!
    db.prepare('UPDATE note_revisions SET content_json = ? WHERE id = ?').run('{broken', copy.id)
    const before = getNote(db, id)
    const count = listRecoveryCopies(db, id).copies.length
    expect(() => restoreRecoveryCopy(db, id, copy.id)).toThrow()
    expect(getNote(db, id)).toEqual(before)
    expect(listRecoveryCopies(db, id).copies).toHaveLength(count)
  })
})
