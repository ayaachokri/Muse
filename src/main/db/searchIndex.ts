import { summarizeNoteDoc } from '@shared/model/noteDoc'
import { parseStoredObjects } from '@shared/model/objects'
import type { Db } from './connection'

/**
 * The standalone FTS table mirrors the pages that are not in the Trash. Its rowid is the note's
 * stable `seq`. The body is the page's text followed by the writing in its notes and text boxes.
 */
export function reindex(db: Db, seq: number): void {
  db.prepare('DELETE FROM notes_fts WHERE rowid = ?').run(seq)
  const row = db
    .prepare(
      `SELECT id, title, plain_text, objects_json FROM notes
        WHERE seq = ? AND deleted_at IS NULL`
    )
    .get(seq) as { id: string; title: string; plain_text: string; objects_json: string } | undefined
  if (!row) return

  const body = [row.plain_text]
  for (const object of parseStoredObjects(row.objects_json).objects) {
    if (object.kind === 'sticky' || object.kind === 'textbox') {
      body.push(summarizeNoteDoc(object.text).plainText)
    }
  }
  db.prepare('INSERT INTO notes_fts (rowid, note_id, title, body) VALUES (?, ?, ?, ?)').run(
    seq,
    row.id,
    row.title,
    body.filter(Boolean).join('\n')
  )
}

/** Fill the index again if any page is missing from it (after an upgrade, say). */
export function ensureSearchIndex(db: Db): void {
  const missing = db
    .prepare(
      `SELECT seq FROM notes
        WHERE deleted_at IS NULL AND seq NOT IN (SELECT rowid FROM notes_fts)`
    )
    .all() as { seq: number }[]
  if (missing.length === 0) return
  db.transaction(() => {
    for (const { seq } of missing) reindex(db, seq)
  })()
}
