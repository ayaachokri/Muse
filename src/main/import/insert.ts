import { summarizeNoteDoc, type NoteDoc } from '@shared/model/noteDoc'
import type { NoteLayout } from '@shared/model/noteLayout'
import type { SceneObject } from '@shared/model/objects'
import type { NoteStyle } from '@shared/model/noteStyle'
import { DEFAULT_NOTE_STYLE } from '@shared/model/noteStyle'
import type { Db } from '../db/connection'
import { createNote, syncAssetRefs } from '../db/notes'
import { createFolder } from '../db/library'
import { reindex } from '../db/searchIndex'

export interface NewPage {
  title: string
  doc: NoteDoc
  objects?: readonly SceneObject[]
  style?: NoteStyle
  layout?: NoteLayout
  createdAt?: number
  updatedAt?: number
  tags?: readonly string[]
}

const pad = (n: number): string => String(n).padStart(2, '0')
/** "Imported 22 Dec 2026, 14:05": new pages never mix into existing folders. */
export function importFolderName(prefix: string, now: number): string {
  const d = new Date(now)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${prefix} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Adds pages as brand-new pages (new ids) in a new folder. All or nothing. */
export function insertPages(
  db: Db,
  pages: readonly NewPage[],
  folderName: string,
  now: number
): { folderId: string | null; ids: string[] } {
  if (pages.length === 0) return { folderId: null, ids: [] }
  return db.transaction(() => {
    const folder = createFolder(db, { name: folderName, parentId: null }, now)
    const ids: string[] = []
    for (const p of pages) {
      const note = createNote(db, p.title, p.createdAt ?? now, p.style ?? DEFAULT_NOTE_STYLE)
      const { plainText, excerpt, wordCount } = summarizeNoteDoc(p.doc)
      const row = db.prepare('SELECT seq FROM notes WHERE id = ?').get(note.id) as { seq: number }
      db.prepare(
        `UPDATE notes
            SET content_json = ?, plain_text = ?, excerpt = ?, word_count = ?,
                objects_json = ?, layout_json = coalesce(?, layout_json),
                collection_id = ?, updated_at = ?
          WHERE id = ?`
      ).run(
        JSON.stringify(p.doc),
        plainText,
        excerpt,
        wordCount,
        JSON.stringify(p.objects ?? []),
        p.layout ? JSON.stringify(p.layout) : null,
        folder.id,
        p.updatedAt ?? p.createdAt ?? now,
        note.id
      )
      syncAssetRefs(db, note.id, p.objects ?? [])
      reindex(db, row.seq)
      if (p.tags && p.tags.length > 0) {
        const find = db.prepare('SELECT id FROM tags WHERE name = ?')
        for (const name of p.tags) {
          let tag = find.get(name) as { id: string } | undefined
          if (!tag) {
            tag = { id: crypto.randomUUID() }
            db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)').run(tag.id, name)
          }
          db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)').run(note.id, tag.id)
        }
      }
      ids.push(note.id)
    }
    return { folderId: folder.id, ids }
  })()
}
