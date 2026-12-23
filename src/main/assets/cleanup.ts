/**
 * Removing pictures nothing uses any more. Deliberately cautious: a picture is kept if its id
 * appears in ANY text column of any other table (pages, Trash, recovery copies, saved looks,
 * settings, and whatever a later migration adds), or if it was added within the last hour.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Db } from '../db/connection'
import { assetFilePath } from './paths'

const GRACE_MS = 60 * 60_000
const ID_IN_TEXT = /[a-f0-9]{64}/g

export interface UnusedAsset {
  id: string
  ext: string
  byteSize: number
}

export function findUnusedAssets(db: Db, now: number = Date.now()): UnusedAsset[] {
  const used = new Set<string>()
  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'assets'`)
    .all() as { name: string }[]
  for (const { name } of tables) {
    const rows = db.prepare(`SELECT * FROM "${name.replace(/"/g, '""')}"`).iterate()
    for (const row of rows as Iterable<Record<string, unknown>>) {
      for (const value of Object.values(row)) {
        if (typeof value !== 'string') continue
        for (const id of value.match(ID_IN_TEXT) ?? []) used.add(id)
      }
    }
  }
  const all = db
    .prepare('SELECT id, ext, byte_size AS byteSize FROM assets WHERE created_at < ?')
    .all(now - GRACE_MS) as UnusedAsset[]
  return all.filter((a) => !used.has(a.id))
}

/** Rows go first, in one transaction; a file that cannot be deleted is merely left behind. */
export function removeAssets(db: Db, assetsDir: string, assets: readonly UnusedAsset[]): void {
  const remove = db.prepare('DELETE FROM assets WHERE id = ?')
  db.transaction(() => assets.forEach((a) => remove.run(a.id)))()
  for (const a of assets) {
    try {
      rmSync(assetFilePath(assetsDir, a.id, a.ext), { force: true })
      rmSync(join(`${assetsDir}-previews`, `${a.id}.${a.ext}`), { force: true })
    } catch {
      /* the file stays on disk; nothing refers to it */
    }
  }
}
