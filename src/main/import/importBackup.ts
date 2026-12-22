import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import Database from 'better-sqlite3'
import type { ImportBackupPagesResponse } from '@shared/model/importPages'
import { validateNoteDoc, type NoteDoc } from '@shared/model/noteDoc'
import { parseStoredLayout } from '@shared/model/noteLayout'
import { collectAssetIds, parseStoredObjects } from '@shared/model/objects'
import { DEFAULT_NOTE_STYLE, parseStoredStyle } from '@shared/model/noteStyle'
import { MAX_USER_THEMES, USER_THEME_PREFIX } from '@shared/model/userTheme'
import type { Db } from '../db/connection'
import { ASSET_EXT_RE, ASSET_ID_RE, assetFilePath } from '../assets/paths'
import { importFolderName, insertPages, type NewPage } from './insert'

interface SrcNote {
  id: string
  title: string
  content_json: string
  objects_json: string
  style_json: string
  layout_json: string
  created_at: number
  updated_at: number
}

/**
 * Add every page of an unpacked, already-checked backup to this notebook as NEW pages in a new
 * folder. Nothing that is here already is changed or replaced. The Trash of the backup is left behind.
 */
export function importPagesFromBackup(
  db: Db,
  assetsDir: string,
  stagedDir: string,
  now: number = Date.now()
): ImportBackupPagesResponse {
  // One transaction: if anything fails, no page, picture record or preset is left half-added.
  return db.transaction(() => importInner(db, assetsDir, stagedDir, now))()
}

function importInner(
  db: Db,
  assetsDir: string,
  stagedDir: string,
  now: number = Date.now()
): ImportBackupPagesResponse {
  const src = new Database(join(stagedDir, 'muse.db'), { readonly: true, fileMustExist: true })
  try {
    const rows = src
      .prepare(
        `SELECT id, title, content_json, objects_json, style_json, layout_json, created_at, updated_at
           FROM notes WHERE deleted_at IS NULL ORDER BY created_at, seq`
      )
      .all() as SrcNote[]
    const tagsOf = src.prepare(
      'SELECT t.name AS name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = ?'
    )
    const assetRow = src.prepare(
      'SELECT id, kind, mime, ext, byte_size, width, height, original_name, created_at FROM assets WHERE id = ?'
    )
    const themeRow = src.prepare('SELECT * FROM themes WHERE id = ?')
    const userThemeCount = () =>
      (db.prepare('SELECT count(*) AS n FROM themes').get() as { n: number }).n

    const skipped: ImportBackupPagesResponse['skipped'] = []
    const notes: string[] = []
    const pages: NewPage[] = []
    const picturesAdded = new Set<string>()
    let looksReset = 0

    for (const r of rows) {
      const name = r.title.trim() || 'Untitled page'
      let doc: NoteDoc
      try {
        doc = JSON.parse(r.content_json) as NoteDoc
      } catch {
        skipped.push({ name, reason: 'This page could not be read.' })
        continue
      }
      if (validateNoteDoc(doc) !== null) {
        skipped.push({ name, reason: 'This page could not be read.' })
        continue
      }
      const objects = parseStoredObjects(r.objects_json).objects
      let style = parseStoredStyle(r.style_json).style
      const layout = parseStoredLayout(r.layout_json).layout

      // A saved preset the page used travels with it; if there is no room for it, the page gets the plain look.
      if (style.themeId.startsWith(USER_THEME_PREFIX)) {
        const have = db.prepare('SELECT 1 FROM themes WHERE id = ?').get(style.themeId)
        const theirs = themeRow.get(style.themeId) as Record<string, unknown> | undefined
        if (!have) {
          if (theirs && userThemeCount() < MAX_USER_THEMES) {
            db.prepare(
              `INSERT INTO themes (id, name, based_on, tokens_json, schema_ver, created_at, updated_at)
               VALUES (@id, @name, @based_on, @tokens_json, @schema_ver, @created_at, @updated_at)`
            ).run(theirs)
          } else {
            style = { ...DEFAULT_NOTE_STYLE, overrides: {} }
            looksReset++
          }
        }
      }

      // Pictures first, so the page's references are recorded when it is added.
      for (const assetId of collectAssetIds(objects)) {
        if (picturesAdded.has(assetId) || !ASSET_ID_RE.test(assetId)) continue
        const a = assetRow.get(assetId) as
          | {
              id: string
              kind: string
              mime: string
              ext: string
              byte_size: number
              width: number | null
              height: number | null
              original_name: string | null
              created_at: number
            }
          | undefined
        if (!a || !ASSET_EXT_RE.test(a.ext)) continue
        const from = join(stagedDir, 'assets', a.id.slice(0, 2), `${a.id}.${a.ext}`)
        if (!existsSync(from)) continue
        const to = assetFilePath(assetsDir, a.id, a.ext)
        if (!existsSync(to)) {
          mkdirSync(dirname(to), { recursive: true })
          copyFileSync(from, to)
        }
        db.prepare(
          `INSERT OR IGNORE INTO assets (id, kind, mime, ext, byte_size, width, height, original_name, created_at)
           VALUES (@id, @kind, @mime, @ext, @byte_size, @width, @height, @original_name, @created_at)`
        ).run(a)
        picturesAdded.add(a.id)
      }

      pages.push({
        title: r.title,
        doc,
        objects,
        style,
        layout,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        tags: (tagsOf.all(r.id) as { name: string }[]).map((t) => t.name)
      })
    }
    if (looksReset > 0) {
      notes.push(
        `${looksReset} ${looksReset === 1 ? 'page' : 'pages'} used saved looks that did not fit here and got the plain look.`
      )
    }
    const folderName = pages.length > 0 ? importFolderName('From backup', now) : null
    insertPages(db, pages, folderName ?? '', now)
    return { folderName, pages: pages.length, pictures: picturesAdded.size, skipped, notes }
  } finally {
    src.close()
  }
}
