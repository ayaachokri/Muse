import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname } from 'node:path'
import type { Db } from '../db/connection'
import { IpcException } from '@shared/ipc/result'
import {
  IMAGE_FORMATS_LABEL,
  IMAGE_LIMITS,
  type AssetInfo,
  type AssetRejection,
  type AssetsImportResponse
} from '@shared/model/assets'
import { assetFilePath } from './paths'
import { sniffImage } from './sniff'

/**
 * Bringing pictures into MUSE. The file is identified from its bytes, named by its SHA-256 hash
 * and stored untouched under `assets/<first two hex>/<hash>.<ext>`. The same picture imported twice
 * is stored once. Nothing here ever takes a path from the page: either main opened the picker
 * itself, or the page sent bytes.
 */

interface AssetRow {
  id: string
  mime: string
  ext: string
  byte_size: number
  width: number | null
  height: number | null
  original_name: string | null
}

export type ImportOutcome = { ok: true; info: AssetInfo } | { ok: false; reason: string }

const MB = 1024 * 1024
const tooLarge = `This picture is larger than ${IMAGE_LIMITS.maxBytes / MB} MB.`
const notAnImage = `This is not a ${IMAGE_FORMATS_LABEL} picture.`
const tooManyPixels = `This picture is larger than ${IMAGE_LIMITS.maxDimension} pixels on a side or over ${IMAGE_LIMITS.maxPixels / 1_000_000} megapixels.`

/** A file name fit to store and show: no folders, no control characters, a sane length. */
export function cleanFileName(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const base = (raw.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return base === '' ? null : base.slice(0, IMAGE_LIMITS.maxNameLength)
}

/** Write via a temporary file and rename, so a crash can never leave a half-written picture. */
function storeFile(path: string, bytes: Uint8Array): void {
  if (existsSync(path) && statSync(path).size === bytes.byteLength) return // already there
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmp, bytes)
    renameSync(tmp, path)
  } catch (err) {
    rmSync(tmp, { force: true })
    throw err
  }
}

function toInfo(assetsDir: string, row: AssetRow): AssetInfo {
  return {
    id: row.id,
    mime: row.mime,
    width: row.width,
    height: row.height,
    byteSize: row.byte_size,
    name: row.original_name,
    missing: !existsSync(assetFilePath(assetsDir, row.id, row.ext))
  }
}

export function importImageBytes(
  db: Db,
  assetsDir: string,
  bytes: Uint8Array,
  rawName: string,
  now: number = Date.now()
): ImportOutcome {
  if (bytes.byteLength === 0) return { ok: false, reason: 'This file is empty.' }
  if (bytes.byteLength > IMAGE_LIMITS.maxBytes) return { ok: false, reason: tooLarge }

  const sniffed = sniffImage(bytes)
  if (!sniffed.ok) {
    return { ok: false, reason: sniffed.reason === 'dimensions' ? tooManyPixels : notAnImage }
  }
  const { mime, ext, width, height } = sniffed.image
  const id = createHash('sha256').update(bytes).digest('hex')

  storeFile(assetFilePath(assetsDir, id, ext), bytes)
  db.prepare(
    `INSERT OR IGNORE INTO assets (id, kind, mime, ext, byte_size, width, height, original_name, created_at)
     VALUES (?, 'image', ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, mime, ext, bytes.byteLength, width, height, cleanFileName(rawName), now)

  const row = db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as AssetRow
  return { ok: true, info: toInfo(assetsDir, row) }
}

export function getAssetInfo(db: Db, assetsDir: string, id: string): AssetInfo {
  const row = db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as AssetRow | undefined
  if (!row) throw new IpcException('NOT_FOUND', 'That picture is not in MUSE’s library.')
  return toInfo(assetsDir, row)
}

/** The page sent bytes (drop or paste): one file in, the same response shape as the picker. */
export function importBytesResponse(
  db: Db,
  assetsDir: string,
  rawName: string,
  bytes: Uint8Array
): AssetsImportResponse {
  const name = cleanFileName(rawName) ?? 'Picture'
  try {
    const out = importImageBytes(db, assetsDir, bytes, rawName)
    return out.ok
      ? { imported: [out.info], rejected: [], canceled: false }
      : { imported: [], rejected: [{ name, reason: out.reason }], canceled: false }
  } catch {
    return {
      imported: [],
      rejected: [{ name, reason: 'MUSE could not save this picture.' }],
      canceled: false
    }
  }
}

/**
 * Files chosen in the picker. Each is checked on disk BEFORE it is read, so a huge or odd file
 * is refused without loading it into memory. One bad file never stops the others.
 */
export function importFiles(
  db: Db,
  assetsDir: string,
  paths: readonly string[]
): AssetsImportResponse {
  const imported: AssetInfo[] = []
  const rejected: AssetRejection[] = []
  const take = paths.slice(0, IMAGE_LIMITS.maxFilesPerPick)

  for (const path of take) {
    const name = cleanFileName(basename(path)) ?? 'Picture'
    try {
      const stat = statSync(path)
      if (!stat.isFile()) {
        rejected.push({ name, reason: 'This is not a file.' })
        continue
      }
      if (stat.size > IMAGE_LIMITS.maxBytes) {
        rejected.push({ name, reason: tooLarge })
        continue
      }
      const out = importImageBytes(db, assetsDir, readFileSync(path), basename(path))
      if (out.ok) imported.push(out.info)
      else rejected.push({ name, reason: out.reason })
    } catch {
      rejected.push({ name, reason: 'MUSE could not read this file.' })
    }
  }
  for (const path of paths.slice(IMAGE_LIMITS.maxFilesPerPick)) {
    rejected.push({
      name: cleanFileName(basename(path)) ?? 'Picture',
      reason: `Only ${IMAGE_LIMITS.maxFilesPerPick} pictures can be added at once.`
    })
  }
  return { imported, rejected, canceled: false }
}
