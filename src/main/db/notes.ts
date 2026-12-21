import { randomUUID } from 'node:crypto'
import type { Db } from './connection'
import { keepRecoveryCopy } from './revisions'
import { IpcException } from '@shared/ipc/result'
import {
  DEFAULT_NOTE_LAYOUT,
  NOTE_CONTENT_MAX_BYTES,
  type Note,
  type NoteDeleteResponse,
  type NoteSaveRequest,
  type NoteSaveResult,
  type NoteSetFavoriteResponse,
  type NoteSummary,
  type NotesListRequest
} from '@shared/model/notes'
import { EMPTY_NOTE_DOC, summarizeNoteDoc } from '@shared/model/noteDoc'
import { parseStoredLayout } from '@shared/model/noteLayout'
import {
  OBJECT_LIMITS,
  collectAssetIds,
  parseStoredObjects,
  type SceneObject
} from '@shared/model/objects'
import {
  DEFAULT_NOTE_STYLE,
  MAX_STYLE_BYTES,
  parseStoredStyle,
  type NoteStyle
} from '@shared/model/noteStyle'

/**
 * Everything the app does to the `notes` table. Writes that touch several tables run inside one
 * transaction, so the note and its search-index row can never disagree.
 *
 * Deleting is a "soft" delete (deleted_at is set): the row and its text stay in the database,
 * hidden from every list. The Trash (trash.ts) restores or permanently removes it.
 */

interface SummaryRow {
  id: string
  title: string
  excerpt: string
  word_count: number
  is_favorite: number
  is_pinned: number
  archived_at: number | null
  collection_id: string | null
  tags_json: string
  style_json: string
  created_at: number
  updated_at: number
}

interface NoteRow extends SummaryRow {
  content_json: string
  layout_json: string
  objects_json: string
  revision: number
}

const SUMMARY_COLUMNS = `id, title, excerpt, word_count, is_favorite, is_pinned, archived_at,
  collection_id, style_json, created_at, updated_at,
  (SELECT json_group_array(name) FROM (
     SELECT t.name AS name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id
      WHERE nt.note_id = notes.id ORDER BY t.name COLLATE NOCASE)) AS tags_json`

const toSummary = (r: SummaryRow): NoteSummary => {
  const { style } = parseStoredStyle(r.style_json)
  return {
    id: r.id,
    title: r.title,
    excerpt: r.excerpt,
    wordCount: r.word_count,
    isFavorite: r.is_favorite === 1,
    isPinned: r.is_pinned === 1,
    isArchived: r.archived_at !== null,
    folderId: r.collection_id,
    tags: JSON.parse(r.tags_json) as string[],
    themeId: style.themeId,
    tweakCount: Object.keys(style.overrides).length,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

const notFound = () => new IpcException('NOT_FOUND', 'That note no longer exists.')

/** Keep the standalone FTS table in step with `notes`. Its rowid is the note's stable `seq`. */
export function reindex(db: Db, seq: number, id: string, title: string, body: string): void {
  db.prepare('DELETE FROM notes_fts WHERE rowid = ?').run(seq)
  db.prepare('INSERT INTO notes_fts (rowid, note_id, title, body) VALUES (?, ?, ?, ?)').run(
    seq,
    id,
    title,
    body
  )
}

const ORDER = {
  updated: 'updated_at DESC, seq DESC',
  created: 'created_at DESC, seq DESC',
  title: `title = '', title COLLATE NOCASE, seq DESC`
} as const

/** Pinned pages always come first, then the chosen order. */
export function listNotes(db: Db, opts: NotesListRequest = {}): NoteSummary[] {
  const where = ['deleted_at IS NULL', `archived_at IS ${opts.archived ? 'NOT NULL' : 'NULL'}`]
  const params: string[] = []
  if (opts.favoritesOnly) where.push('is_favorite = 1')
  if (opts.folderId === null) where.push('collection_id IS NULL')
  else if (opts.folderId !== undefined) {
    where.push('collection_id = ?')
    params.push(opts.folderId)
  }
  if (opts.tagId !== undefined) {
    where.push('id IN (SELECT note_id FROM note_tags WHERE tag_id = ?)')
    params.push(opts.tagId)
  }
  const rows = db
    .prepare(
      `SELECT ${SUMMARY_COLUMNS} FROM notes WHERE ${where.join(' AND ')}
        ORDER BY is_pinned DESC, ${ORDER[opts.sort ?? 'updated']}`
    )
    .all(...params) as SummaryRow[]
  return rows.map(toSummary)
}

export function getNote(db: Db, id: string): Note {
  const row = db
    .prepare(
      `SELECT ${SUMMARY_COLUMNS}, content_json, layout_json, objects_json, revision FROM notes WHERE id = ? AND deleted_at IS NULL`
    )
    .get(id) as NoteRow | undefined
  if (!row) throw notFound()

  let content: unknown
  try {
    content = JSON.parse(row.content_json)
  } catch {
    throw new Error(`Stored content of note ${id} is not valid JSON`)
  }
  // A damaged style is repaired on the way out, so it can never stop a note from opening.
  const { style } = parseStoredStyle(row.style_json)
  return {
    ...toSummary(row),
    content: content as Note['content'],
    style,
    layout: parseStoredLayout(row.layout_json).layout,
    objects: parseStoredObjects(row.objects_json).objects,
    revision: row.revision
  }
}

export function createNote(
  db: Db,
  title: string | undefined,
  now: number = Date.now(),
  style: NoteStyle = DEFAULT_NOTE_STYLE
): Note {
  const id = randomUUID()
  const cleanTitle = (title ?? '').trim()
  const contentJson = JSON.stringify(EMPTY_NOTE_DOC)

  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO notes
           (id, title, content_json, style_json, layout_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        cleanTitle,
        contentJson,
        JSON.stringify(style),
        JSON.stringify(DEFAULT_NOTE_LAYOUT),
        now,
        now
      )
    reindex(db, Number(info.lastInsertRowid), id, cleanTitle, '')
  })
  create()

  return getNote(db, id)
}

/**
 * Record which imported files a page uses. Runs inside the save transaction, so the list can
 * never disagree with the objects. A file the store does not know (deleted, or never imported)
 * is NOT recorded and does not block the save: the object keeps its id, and the page shows a
 * placeholder rather than the person losing their work to a failed save.
 */
function syncAssetRefs(db: Db, noteId: string, objects: readonly SceneObject[]): void {
  db.prepare('DELETE FROM asset_refs WHERE note_id = ?').run(noteId)
  const known = db.prepare('SELECT 1 FROM assets WHERE id = ?')
  const insert = db.prepare('INSERT INTO asset_refs (note_id, asset_id) VALUES (?, ?)')
  for (const assetId of collectAssetIds(objects)) {
    if (known.get(assetId)) insert.run(noteId, assetId)
  }
}

export function saveNote(db: Db, req: NoteSaveRequest, now: number = Date.now()): NoteSaveResult {
  const contentJson = JSON.stringify(req.content)
  if (Buffer.byteLength(contentJson, 'utf8') > NOTE_CONTENT_MAX_BYTES) {
    throw new IpcException('VALIDATION', 'This note is too large to save (limit: 10 MB).')
  }
  // Appearance is saved with the content but stays in its own column. Left out = unchanged.
  const styleJson = req.style === undefined ? null : JSON.stringify(req.style)
  if (styleJson !== null && Buffer.byteLength(styleJson, 'utf8') > MAX_STYLE_BYTES) {
    throw new IpcException('VALIDATION', 'This page’s appearance settings are too large to save.')
  }
  // Objects are saved with the page. Left out = unchanged; present = replaces them all.
  const objectsJson = req.objects === undefined ? null : JSON.stringify(req.objects)
  if (objectsJson !== null && Buffer.byteLength(objectsJson, 'utf8') > OBJECT_LIMITS.maxBytes) {
    throw new IpcException('VALIDATION', 'The objects on this page are too large to save.')
  }
  const title = req.title.trim()
  const { plainText, excerpt, wordCount } = summarizeNoteDoc(req.content)

  const save = db.transaction((): NoteSaveResult => {
    keepRecoveryCopy(db, req.id, req.expectedRevision, req.objects !== undefined, now)

    // A new width is merged into the stored geometry, so the other fields are kept as they were.
    let layoutJson: string | null = null
    if (req.layout !== undefined) {
      const stored = db.prepare('SELECT layout_json FROM notes WHERE id = ?').get(req.id) as
        { layout_json: string } | undefined
      const current = parseStoredLayout(stored?.layout_json ?? '{}').layout
      layoutJson = JSON.stringify({ ...current, width: req.layout.width })
    }
    const info = db
      .prepare(
        `UPDATE notes
            SET title = ?, content_json = ?, plain_text = ?, excerpt = ?, word_count = ?,
                style_json = COALESCE(?, style_json),
                layout_json = COALESCE(?, layout_json),
                objects_json = COALESCE(?, objects_json),
                revision = revision + 1, updated_at = ?
          WHERE id = ? AND deleted_at IS NULL AND revision = ?`
      )
      .run(
        title,
        contentJson,
        plainText,
        excerpt,
        wordCount,
        styleJson,
        layoutJson,
        objectsJson,
        now,
        req.id,
        req.expectedRevision
      )

    if (info.changes === 0) {
      const existing = db.prepare('SELECT deleted_at FROM notes WHERE id = ?').get(req.id) as
        { deleted_at: number | null } | undefined
      if (!existing || existing.deleted_at !== null) throw notFound()
      throw new IpcException(
        'CONFLICT',
        'This note was changed somewhere else. Reload it before saving again.'
      )
    }

    if (req.objects !== undefined) syncAssetRefs(db, req.id, req.objects)

    const row = db.prepare('SELECT seq FROM notes WHERE id = ?').get(req.id) as { seq: number }
    reindex(db, row.seq, req.id, title, plainText)

    return {
      id: req.id,
      revision: req.expectedRevision + 1,
      updatedAt: now,
      title,
      excerpt,
      wordCount
    }
  })
  return save()
}

export function deleteNote(db: Db, id: string, now: number = Date.now()): NoteDeleteResponse {
  const remove = db.transaction((): NoteDeleteResponse => {
    const row = db.prepare('SELECT seq FROM notes WHERE id = ? AND deleted_at IS NULL').get(id) as
      { seq: number } | undefined
    if (!row) throw notFound()
    db.prepare('UPDATE notes SET deleted_at = ? WHERE id = ?').run(now, id)
    db.prepare('DELETE FROM notes_fts WHERE rowid = ?').run(row.seq)
    return { id }
  })
  return remove()
}

/** Favoriting is metadata: it does not change `updated_at` or `revision`, so it never causes a save conflict. */
export function setNoteFavorite(db: Db, id: string, value: boolean): NoteSetFavoriteResponse {
  const info = db
    .prepare('UPDATE notes SET is_favorite = ? WHERE id = ? AND deleted_at IS NULL')
    .run(value ? 1 : 0, id)
  if (info.changes === 0) throw notFound()
  return { id, isFavorite: value }
}
