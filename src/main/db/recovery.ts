import { randomUUID } from 'node:crypto'
import { IpcException } from '@shared/ipc/result'
import { validateNoteDoc, summarizeNoteDoc, type NoteDoc } from '@shared/model/noteDoc'
import { parseStoredLayout } from '@shared/model/noteLayout'
import { parseStoredObjects } from '@shared/model/objects'
import { parseStoredStyle } from '@shared/model/noteStyle'
import type {
  RecoveryCopy,
  RecoveryListResponse,
  RecoveryPage
} from '@shared/model/recovery'
import type { Db } from './connection'
import { syncAssetRefs } from './notes'
import { reindex } from './searchIndex'

/** Pages that have recovery copies, the most recently copied first. Pages in the Trash are left out. */
export function listRecoveryPages(db: Db): RecoveryPage[] {
  return db
    .prepare(
      `SELECT n.id AS noteId, n.title AS title, count(*) AS copies, max(r.created_at) AS latestAt
         FROM note_revisions r JOIN notes n ON n.id = r.note_id
        WHERE n.deleted_at IS NULL
        GROUP BY n.id ORDER BY latestAt DESC`
    )
    .all() as RecoveryPage[]
}

interface CopyRow {
  id: string
  created_at: number
  reason: RecoveryCopy['reason']
  title: string
  content_json: string
  objects_json: string
}

function summarizeCopy(row: CopyRow): RecoveryCopy {
  let excerpt = ''
  let wordCount = 0
  try {
    const doc = JSON.parse(row.content_json) as NoteDoc
    if (validateNoteDoc(doc) === null) ({ excerpt, wordCount } = summarizeNoteDoc(doc))
  } catch {
    /* an unreadable body is shown as empty; restoring it is refused */
  }
  const objects = parseStoredObjects(row.objects_json)
  return {
    id: row.id,
    createdAt: row.created_at,
    reason: row.reason,
    title: row.title,
    excerpt,
    wordCount,
    objectCount: objects.objects.length,
    damaged: objects.repaired
  }
}

export function listRecoveryCopies(db: Db, noteId: string): RecoveryListResponse {
  const page = db
    .prepare('SELECT title FROM notes WHERE id = ? AND deleted_at IS NULL')
    .get(noteId) as { title: string } | undefined
  if (!page) throw new IpcException('NOT_FOUND', 'That page no longer exists.')
  const rows = db
    .prepare(
      `SELECT id, created_at, reason, title, content_json, objects_json
         FROM note_revisions WHERE note_id = ? ORDER BY created_at DESC, rowid DESC`
    )
    .all(noteId) as CopyRow[]
  return { title: page.title, copies: rows.map(summarizeCopy) }
}

/**
 * Put an earlier copy back on its page. What the page holds right now is kept first as a
 * 'pre-restore' copy (never pruned), so putting a copy back can itself be undone.
 */
export function restoreRecoveryCopy(
  db: Db,
  noteId: string,
  copyId: string,
  now: number = Date.now()
): { id: string; revision: number } {
  const run = db.transaction(() => {
    const current = db
      .prepare(
        `SELECT seq, revision, title, content_json, objects_json, style_json, layout_json
           FROM notes WHERE id = ? AND deleted_at IS NULL`
      )
      .get(noteId) as
      | {
          seq: number
          revision: number
          title: string
          content_json: string
          objects_json: string
          style_json: string
          layout_json: string
        }
      | undefined
    if (!current) throw new IpcException('NOT_FOUND', 'That page no longer exists.')

    const copy = db
      .prepare(
        `SELECT title, content_json, objects_json, style_json, layout_json
           FROM note_revisions WHERE id = ? AND note_id = ?`
      )
      .get(copyId, noteId) as
      | {
          title: string
          content_json: string
          objects_json: string
          style_json: string
          layout_json: string
        }
      | undefined
    if (!copy) throw new IpcException('NOT_FOUND', 'That recovery copy no longer exists.')

    let doc: NoteDoc
    try {
      doc = JSON.parse(copy.content_json) as NoteDoc
    } catch {
      throw new IpcException('VALIDATION', 'This recovery copy cannot be read.')
    }
    if (validateNoteDoc(doc) !== null) {
      throw new IpcException('VALIDATION', 'This recovery copy cannot be read.')
    }

    db.prepare(
      `INSERT INTO note_revisions
         (id, note_id, created_at, reason, title, content_json, objects_json, style_json, layout_json)
       VALUES (?, ?, ?, 'pre-restore', ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      noteId,
      now,
      current.title,
      current.content_json,
      current.objects_json,
      current.style_json,
      current.layout_json
    )

    const { plainText, excerpt, wordCount } = summarizeNoteDoc(doc)
    const objects = parseStoredObjects(copy.objects_json).objects
    const style = parseStoredStyle(copy.style_json).style
    const layout = parseStoredLayout(copy.layout_json).layout
    const revision = current.revision + 1
    db.prepare(
      `UPDATE notes
          SET title = ?, content_json = ?, plain_text = ?, excerpt = ?, word_count = ?,
              objects_json = ?, style_json = ?, layout_json = ?,
              revision = ?, updated_at = ?
        WHERE id = ?`
    ).run(
      copy.title,
      JSON.stringify(doc),
      plainText,
      excerpt,
      wordCount,
      JSON.stringify(objects),
      JSON.stringify(style),
      JSON.stringify(layout),
      revision,
      now,
      noteId
    )
    syncAssetRefs(db, noteId, objects)
    reindex(db, current.seq)
    return { id: noteId, revision }
  })
  return run()
}
