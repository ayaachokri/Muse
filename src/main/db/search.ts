import {
  SEARCH_LIMITS,
  searchTerms,
  snippetOf,
  type SearchRequest,
  type SearchResponse
} from '@shared/model/search'
import type { Db } from './connection'

interface Row {
  id: string
  title: string
  body: string
  folder: string | null
  archived_at: number | null
  updated_at: number
  tags_json: string
}

const like = (term: string): string => `%${term.replace(/[\\%_]/g, '\\$&')}%`

/**
 * Every word must appear in the title, the writing, a tag or the folder name. Words of three
 * letters or more use the trigram index; shorter ones cannot, and are matched by scanning.
 */
export function searchNotes(db: Db, req: SearchRequest): SearchResponse {
  const terms = searchTerms(req.query)
  if (terms.length === 0) return { total: 0, results: [] }

  const where = ['n.deleted_at IS NULL']
  const params: unknown[] = []
  for (const term of terms) {
    const inText =
      [...term].length >= 3
        ? 'n.seq IN (SELECT rowid FROM notes_fts WHERE notes_fts MATCH ?)'
        : `n.seq IN (SELECT rowid FROM notes_fts
             WHERE title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')`
    where.push(`(${inText}
      OR n.id IN (SELECT nt.note_id FROM note_tags nt JOIN tags t ON t.id = nt.tag_id
                   WHERE t.name LIKE ? ESCAPE '\\')
      OR n.collection_id IN (SELECT id FROM collections WHERE name LIKE ? ESCAPE '\\'))`)
    if ([...term].length >= 3) params.push(`"${term.replaceAll('"', '""')}"`)
    else params.push(like(term), like(term))
    params.push(like(term), like(term))
  }
  if (!req.includeArchived) where.push('n.archived_at IS NULL')
  if (req.folderId === null) where.push('n.collection_id IS NULL')
  else if (req.folderId !== undefined) {
    where.push('n.collection_id = ?')
    params.push(req.folderId)
  }
  if (req.tagId !== undefined) {
    where.push('n.id IN (SELECT note_id FROM note_tags WHERE tag_id = ?)')
    params.push(req.tagId)
  }
  const condition = where.join(' AND ')

  const { total } = db
    .prepare(`SELECT count(*) AS total FROM notes n WHERE ${condition}`)
    .get(...params) as { total: number }

  const sort = req.sort ?? 'best'
  // "Best" means the more words are in the title, the higher; then the latest edit.
  const inTitle = terms.map(() => `(n.title LIKE ? ESCAPE '\\')`).join(' + ')
  const order = {
    best: `(${inTitle}) DESC, n.updated_at DESC, n.seq DESC`,
    updated: 'n.updated_at DESC, n.seq DESC',
    created: 'n.created_at DESC, n.seq DESC',
    title: `n.title = '', n.title COLLATE NOCASE, n.seq DESC`
  }[sort]

  const rows = db
    .prepare(
      `SELECT n.id, n.title, n.archived_at, n.updated_at,
         (SELECT body FROM notes_fts WHERE rowid = n.seq) AS body,
         (SELECT name FROM collections WHERE id = n.collection_id) AS folder,
         (SELECT json_group_array(t.name) FROM note_tags nt JOIN tags t ON t.id = nt.tag_id
           WHERE nt.note_id = n.id) AS tags_json
       FROM notes n WHERE ${condition} ORDER BY ${order} LIMIT ${SEARCH_LIMITS.results}`
    )
    .all(...params, ...(sort === 'best' ? terms.map(like) : [])) as Row[]

  return {
    total,
    results: rows.map((r) => ({
      id: r.id,
      title: r.title,
      snippet: snippetOf(r.body ?? '', terms),
      tags: JSON.parse(r.tags_json) as string[],
      folder: r.folder,
      isArchived: r.archived_at !== null,
      updatedAt: r.updated_at
    }))
  }
}
