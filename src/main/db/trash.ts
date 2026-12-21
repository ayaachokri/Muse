import type { TrashedNote } from '@shared/model/trash'
import { IpcException } from '@shared/ipc/result'
import type { Db } from './connection'
import { reindex } from './notes'

/** Deleted pages: most recently deleted first. */
export function listTrash(db: Db): TrashedNote[] {
  return db
    .prepare(
      `SELECT id, title, excerpt, deleted_at AS deletedAt FROM notes
        WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, seq DESC`
    )
    .all() as TrashedNote[]
}

/** Put a page back exactly as it was. Its objects and pictures were never touched. */
export function restoreNote(db: Db, id: string): { id: string } {
  const restore = db.transaction(() => {
    const row = db
      .prepare('SELECT seq, title, plain_text FROM notes WHERE id = ? AND deleted_at IS NOT NULL')
      .get(id) as { seq: number; title: string; plain_text: string } | undefined
    if (!row) throw new IpcException('NOT_FOUND', 'That page is no longer in the Trash.')
    db.prepare('UPDATE notes SET deleted_at = NULL WHERE id = ?').run(id)
    reindex(db, row.seq, id, row.title, row.plain_text)
    return { id }
  })
  return restore()
}

/**
 * Permanently remove pages. Only pages already in the Trash can be removed, whatever ids are
 * sent. Picture files stay on disk: other pages or backups may use them.
 */
export function purgeNotes(db: Db, ids: readonly string[]): { removed: number } {
  const purge = db.transaction(() => {
    const remove = db.prepare('DELETE FROM notes WHERE id = ? AND deleted_at IS NOT NULL')
    let removed = 0
    for (const id of ids) removed += remove.run(id).changes
    return { removed }
  })
  return purge()
}
