import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { dirname, basename } from 'node:path'
import type { ExportFormat } from '@shared/model/exportPage'
import {
  renderHtml,
  renderMarkdown,
  renderPlainText,
  type ExportInput,
  type ExportPicture
} from '@shared/export/render'
import type { Db } from '../db/connection'
import { getNote } from '../db/notes'
import { assetFilePath, ASSET_EXT_RE, ASSET_ID_RE } from '../assets/paths'

const EMBEDDABLE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
/** A page whose embedded pictures would pass this is exported without the rest of them. */
const MAX_EMBED_BYTES = 80 * 1024 * 1024

/** The page as stored, plus the pictures it uses (read from disk only when they will be embedded). */
export function loadExportInput(db: Db, assetsDir: string, id: string, embed: boolean): ExportInput {
  const note = getNote(db, id)
  const pictures = new Map<string, ExportPicture>()
  const lookup = db.prepare('SELECT mime, ext, original_name FROM assets WHERE id = ?')
  let budget = MAX_EMBED_BYTES
  for (const o of note.objects) {
    if ((o.kind !== 'image' && o.kind !== 'sticker') || o.source.type !== 'asset') continue
    const assetId = o.source.id
    if (pictures.has(assetId) || !ASSET_ID_RE.test(assetId)) continue
    const row = lookup.get(assetId) as
      | { mime: string; ext: string; original_name: string | null }
      | undefined
    if (!row || !ASSET_EXT_RE.test(row.ext)) continue
    const path = assetFilePath(assetsDir, assetId, row.ext)
    if (!existsSync(path)) continue // not there: counted as "could not be found"
    const name = row.original_name?.trim() || `picture.${row.ext}`
    if (!embed) {
      pictures.set(assetId, { name })
      continue
    }
    if (!EMBEDDABLE.has(row.mime)) continue
    const bytes = readFileSync(path)
    if (bytes.length > budget) continue
    budget -= bytes.length
    pictures.set(assetId, {
      name,
      dataUri: `data:${row.mime};base64,${bytes.toString('base64')}`
    })
  }
  return {
    title: note.title,
    content: note.content,
    objects: note.objects,
    pictures,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt
  }
}

export function renderForFormat(
  db: Db,
  assetsDir: string,
  id: string,
  format: Exclude<ExportFormat, 'pdf'>
): { text: string; notes: string[] } {
  const input = loadExportInput(db, assetsDir, id, format === 'html')
  if (format === 'html') return renderHtml(input)
  return format === 'md' ? renderMarkdown(input) : renderPlainText(input)
}

/** Write next to the destination first and rename, so a failure never leaves half a file. */
export function writeFileAtomic(dest: string, data: string | Buffer): void {
  const tmp = `${dest}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmp, data)
    renameSync(tmp, dest)
  } catch (err) {
    rmSync(tmp, { force: true })
    throw err
  }
}

export const fileLabel = (path: string): string => basename(path)
export const folderOf = (path: string): string => dirname(path)
