import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import Database from 'better-sqlite3'
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BackupManifestSchema,
  type BackupSummary
} from '@shared/model/backup'
import type { Db } from '../db/connection'
import { loadMigrations } from '../db/migrate'
import { assetFilePath, ASSET_EXT_RE, ASSET_ID_RE } from '../assets/paths'
import { ZipReader, ZipWriter } from './zip'

/**
 * A backup is ONE file (a ZIP, extension .musebackup):
 *   manifest.json                  what it is and when it was made
 *   muse.db                        a consistent snapshot of every page, folder, tag and setting
 *   assets/<aa>/<sha256>.<ext>     every picture, named by its own hash
 * Nothing is ever read back unchecked: each entry carries a checksum, each picture's name must
 * match its content, and the snapshot is integrity-checked before a restore may start.
 */

export class BackupError extends Error {}

const MANIFEST = 'manifest.json'
const SNAPSHOT = 'muse.db'
const ASSET_ENTRY = /^assets\/([a-f0-9]{2})\/([a-f0-9]{64})\.([a-z0-9]{1,8})$/
const MAX_SNAPSHOT_BYTES = 1024 ** 3

const count = (db: Db, sql: string): number => (db.prepare(sql).get() as { n: number }).n

/** Write a complete backup of the open database to `dest`. Safe to run while the app is in use. */
export async function createBackup(
  db: Db,
  assetsDir: string,
  dest: string,
  appVersion: string,
  now: number = Date.now()
): Promise<BackupSummary> {
  mkdirSync(dirname(dest), { recursive: true })
  const suffix = randomBytes(4).toString('hex')
  const snapshotPath = `${dest}.${suffix}.snapshot`
  const tmp = `${dest}.${suffix}.tmp`
  let zip: ZipWriter | null = null
  try {
    await db.backup(snapshotPath) // SQLite's own online backup: consistent even mid-write
    zip = new ZipWriter(tmp)

    const assets = db.prepare('SELECT id, ext FROM assets ORDER BY id').all() as {
      id: string
      ext: string
    }[]
    const files: { entry: string; path: string }[] = []
    for (const a of assets) {
      if (!ASSET_ID_RE.test(a.id) || !ASSET_EXT_RE.test(a.ext)) continue
      const path = assetFilePath(assetsDir, a.id, a.ext)
      if (existsSync(path)) files.push({ entry: `assets/${a.id.slice(0, 2)}/${a.id}.${a.ext}`, path })
    }

    const snapshot = new Database(snapshotPath)
    snapshot.pragma('journal_mode = DELETE') // one self-contained file, no -wal/-shm beside it
    let manifest
    try {
      manifest = {
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
        createdAt: now,
        appVersion,
        schemaVersion: snapshot.pragma('user_version', { simple: true }) as number,
        pageCount: count(snapshot as unknown as Db, 'SELECT count(*) AS n FROM notes WHERE deleted_at IS NULL'),
        trashCount: count(snapshot as unknown as Db, 'SELECT count(*) AS n FROM notes WHERE deleted_at IS NOT NULL'),
        pictureCount: files.length
      }
    } finally {
      snapshot.close()
    }

    zip.add(MANIFEST, Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
    zip.add(SNAPSHOT, readWhole(snapshotPath))
    for (const f of files) zip.add(f.entry, readWhole(f.path), true)
    zip.finish()
    zip = null
    renameSync(tmp, dest)
    return { ...manifest, bytes: statSync(dest).size }
  } catch (err) {
    zip?.abort()
    rmSync(tmp, { force: true })
    throw err
  } finally {
    for (const end of ['', '-wal', '-shm']) rmSync(snapshotPath + end, { force: true })
  }
}

const readWhole = (path: string): Buffer => readFileSync(path)

export interface Staged {
  dir: string
  summary: BackupSummary
}

/**
 * Unpack a backup into `stagingDir` and prove it is whole and usable. Nothing outside
 * `stagingDir` is touched. Throws BackupError with a message fit to show the person.
 */
export function stageBackup(file: string, stagingDir: string): Staged {
  let reader: ZipReader
  try {
    reader = new ZipReader(file)
  } catch (err) {
    throw new BackupError(err instanceof Error ? err.message : 'This is not a MUSE backup.')
  }
  try {
    rmSync(stagingDir, { recursive: true, force: true })
    mkdirSync(stagingDir, { recursive: true })

    const byName = new Map(reader.entries.map((e) => [e.name, e]))
    const manifestEntry = byName.get(MANIFEST)
    const snapshotEntry = byName.get(SNAPSHOT)
    if (!manifestEntry || !snapshotEntry) throw new BackupError('This is not a MUSE backup.')

    let manifestRaw: unknown
    try {
      manifestRaw = JSON.parse(manifestEntry.read().toString('utf8'))
    } catch {
      throw new BackupError('This backup file is damaged.')
    }
    const manifest = BackupManifestSchema.safeParse(manifestRaw)
    if (!manifest.success) throw new BackupError('This is not a MUSE backup.')
    if (manifest.data.formatVersion > BACKUP_FORMAT_VERSION) {
      throw new BackupError('This backup was made by a newer version of MUSE. Please update the app.')
    }
    const latest = loadMigrations().length
    if (manifest.data.schemaVersion > latest) {
      throw new BackupError('This backup was made by a newer version of MUSE. Please update the app.')
    }
    if (snapshotEntry.size > MAX_SNAPSHOT_BYTES) throw new BackupError('This backup file is damaged.')

    const dbPath = join(stagingDir, SNAPSHOT)
    writeFileSync(dbPath, snapshotEntry.read())

    const check = new Database(dbPath)
    let pages: number
    let trash: number
    try {
      const version = check.pragma('user_version', { simple: true }) as number
      if (version > latest || version !== manifest.data.schemaVersion) {
        throw new BackupError('This backup file is damaged.')
      }
      if (check.pragma('quick_check', { simple: true }) !== 'ok') {
        throw new BackupError('This backup file is damaged.')
      }
      try {
        pages = count(check as unknown as Db, 'SELECT count(*) AS n FROM notes WHERE deleted_at IS NULL')
        trash = count(check as unknown as Db, 'SELECT count(*) AS n FROM notes WHERE deleted_at IS NOT NULL')
      } catch {
        throw new BackupError('This is not a MUSE backup.')
      }
      check.pragma('wal_checkpoint(TRUNCATE)')
      check.pragma('journal_mode = DELETE')
    } finally {
      check.close()
    }
    rmSync(`${dbPath}-wal`, { force: true })
    rmSync(`${dbPath}-shm`, { force: true })

    let pictures = 0
    for (const entry of reader.entries) {
      if (entry.name === MANIFEST || entry.name === SNAPSHOT) continue
      const m = ASSET_ENTRY.exec(entry.name)
      if (!m || m[2]!.slice(0, 2) !== m[1]) throw new BackupError('This backup file is damaged.')
      const bytes = entry.read()
      if (createHash('sha256').update(bytes).digest('hex') !== m[2]) {
        throw new BackupError(`A picture in this backup is damaged.`)
      }
      const out = join(stagingDir, entry.name)
      mkdirSync(dirname(out), { recursive: true })
      writeFileSync(out, bytes)
      pictures++
    }

    return {
      dir: stagingDir,
      summary: {
        createdAt: manifest.data.createdAt,
        appVersion: manifest.data.appVersion,
        pageCount: pages,
        trashCount: trash,
        pictureCount: pictures,
        bytes: statSync(file).size
      }
    }
  } catch (err) {
    rmSync(stagingDir, { recursive: true, force: true })
    if (err instanceof BackupError) throw err
    throw new BackupError('This backup file is damaged.')
  } finally {
    reader.close()
  }
}

/** Every file name under a folder (one level of folders deep), used to count staged pictures. */
export function listFilesDeep(dir: string): string[] {
  const out: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...listFilesDeep(join(dir, e.name)).map((n) => `${e.name}/${n}`))
    else out.push(e.name)
  }
  return out
}
