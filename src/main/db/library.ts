import { randomUUID } from 'node:crypto'
import { IpcException } from '@shared/ipc/result'
import type {
  Folder,
  FolderCreateRequest,
  FolderUpdateRequest,
  Library,
  NoteOrganizeRequest
} from '@shared/model/library'
import type { Db } from './connection'

const missing = () => new IpcException('NOT_FOUND', 'That folder no longer exists.')

function folderOf(db: Db, id: string): Folder {
  const row = db
    .prepare('SELECT id, parent_id AS parentId, name FROM collections WHERE id = ?')
    .get(id) as Folder | undefined
  if (!row) throw missing()
  return row
}

export function getLibrary(db: Db): Library {
  return {
    folders: db
      .prepare(
        'SELECT id, parent_id AS parentId, name FROM collections ORDER BY name COLLATE NOCASE'
      )
      .all() as Library['folders'],
    // Only tags on pages that are not in the Trash.
    tags: db
      .prepare(
        `SELECT DISTINCT t.id, t.name FROM tags t
           JOIN note_tags nt ON nt.tag_id = t.id
           JOIN notes n ON n.id = nt.note_id AND n.deleted_at IS NULL
          ORDER BY t.name COLLATE NOCASE`
      )
      .all() as Library['tags']
  }
}

export function createFolder(db: Db, req: FolderCreateRequest, now = Date.now()): { id: string } {
  if (req.parentId !== null) folderOf(db, req.parentId)
  const id = randomUUID()
  db.prepare(
    'INSERT INTO collections (id, parent_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, req.parentId, req.name, now, now)
  return { id }
}

export function updateFolder(db: Db, req: FolderUpdateRequest, now = Date.now()): { id: string } {
  const update = db.transaction(() => {
    folderOf(db, req.id)
    // A folder may not be moved inside itself or inside one of its own subfolders.
    for (let at = req.parentId; at !== null; at = folderOf(db, at).parentId) {
      if (at === req.id) {
        throw new IpcException('VALIDATION', 'A folder cannot be placed inside itself.')
      }
    }
    db.prepare('UPDATE collections SET name = ?, parent_id = ?, updated_at = ? WHERE id = ?').run(
      req.name,
      req.parentId,
      now,
      req.id
    )
    return { id: req.id }
  })
  return update()
}

/**
 * Delete a folder and nothing else. Its pages and subfolders move up to where it was (from a top
 * folder, pages become unfiled). The schema would otherwise delete subfolders with it.
 */
export function deleteFolder(db: Db, id: string): { id: string } {
  const remove = db.transaction(() => {
    const { parentId } = folderOf(db, id)
    db.prepare('UPDATE notes SET collection_id = ? WHERE collection_id = ?').run(parentId, id)
    db.prepare('UPDATE collections SET parent_id = ? WHERE parent_id = ?').run(parentId, id)
    db.prepare('DELETE FROM collections WHERE id = ?').run(id)
    return { id }
  })
  return remove()
}

/**
 * Folder, tags, pin and archive. Like favoriting, this is filing rather than writing: it changes
 * neither `updated_at` nor `revision`, so it never causes a save conflict in an open page.
 */
export function organizeNote(db: Db, req: NoteOrganizeRequest, now = Date.now()): { id: string } {
  const organize = db.transaction(() => {
    const exists = db.prepare('SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL').get(req.id)
    if (!exists) throw new IpcException('NOT_FOUND', 'That note no longer exists.')

    if (req.folderId !== undefined) {
      if (req.folderId !== null) folderOf(db, req.folderId)
      db.prepare('UPDATE notes SET collection_id = ? WHERE id = ?').run(req.folderId, req.id)
    }
    if (req.isPinned !== undefined) {
      db.prepare('UPDATE notes SET is_pinned = ? WHERE id = ?').run(req.isPinned ? 1 : 0, req.id)
    }
    if (req.isArchived !== undefined) {
      db.prepare(
        `UPDATE notes SET archived_at = CASE WHEN ? THEN coalesce(archived_at, ?) END
          WHERE id = ?`
      ).run(req.isArchived ? 1 : 0, now, req.id)
    }
    if (req.tags !== undefined) {
      db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(req.id)
      const find = db.prepare('SELECT id FROM tags WHERE name = ?')
      for (const name of req.tags) {
        let tag = find.get(name) as { id: string } | undefined
        if (!tag) {
          tag = { id: randomUUID() }
          db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)').run(tag.id, name)
        }
        db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)').run(
          req.id,
          tag.id
        )
      }
      db.prepare('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM note_tags)').run()
    }
    return { id: req.id }
  })
  return organize()
}
