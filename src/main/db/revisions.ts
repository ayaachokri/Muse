import { randomUUID } from 'node:crypto'
import { parseStoredObjects } from '@shared/model/objects'
import type { Db } from './connection'

/**
 * Recovery copies of a page, taken from what is stored just BEFORE a save replaces it.
 *
 * Routine copies ('interval') are spaced out and only the newest are kept. If the stored objects
 * cannot all be read back as they are, the save would lose something for good, so that state is
 * copied as 'manual', which is never pruned.
 */
export const REVISION_POLICY = { everyMs: 10 * 60_000, keep: 20 } as const

interface Stored {
  title: string
  plain_text: string
  content_json: string
  objects_json: string
  style_json: string
  layout_json: string
}

/** Call inside the save transaction. Does nothing for a stale save or a missing page. */
export function keepRecoveryCopy(
  db: Db,
  noteId: string,
  expectedRevision: number,
  replacesObjects: boolean,
  now: number
): void {
  const row = db
    .prepare(
      `SELECT title, plain_text, content_json, objects_json, style_json, layout_json
         FROM notes WHERE id = ? AND deleted_at IS NULL AND revision = ?`
    )
    .get(noteId, expectedRevision) as Stored | undefined
  if (!row) return

  const insert = (reason: 'interval' | 'manual'): void => {
    db.prepare(
      `INSERT INTO note_revisions
         (id, note_id, created_at, reason, title, content_json, objects_json, style_json, layout_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      noteId,
      now,
      reason,
      row.title,
      row.content_json,
      row.objects_json,
      row.style_json,
      row.layout_json
    )
  }

  if (replacesObjects && parseStoredObjects(row.objects_json).repaired) {
    const kept = db
      .prepare(
        `SELECT 1 FROM note_revisions WHERE note_id = ? AND reason = 'manual' AND objects_json = ?`
      )
      .get(noteId, row.objects_json)
    if (!kept) insert('manual')
  }

  // A page that was never written on has nothing worth keeping.
  if (row.title === '' && row.plain_text === '' && row.objects_json === '[]') return

  const last = db
    .prepare(
      `SELECT max(created_at) AS at FROM note_revisions WHERE note_id = ? AND reason = 'interval'`
    )
    .get(noteId) as { at: number | null }
  if (last.at !== null && now - last.at < REVISION_POLICY.everyMs) return

  insert('interval')
  db.prepare(
    `DELETE FROM note_revisions WHERE id IN (
       SELECT id FROM note_revisions WHERE note_id = ? AND reason = 'interval'
        ORDER BY created_at DESC LIMIT -1 OFFSET ?)`
  ).run(noteId, REVISION_POLICY.keep)
}
