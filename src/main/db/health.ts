import type { Db } from './connection'
import type { DbHealth } from '@shared/ipc/contract'
import { getSchemaVersion } from './migrate'

export function getDbHealth(db: Db): DbHealth {
  const tables = db
    .prepare(
      `SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
    )
    .get() as { n: number }
  const version = db.prepare('SELECT sqlite_version() AS v').get() as { v: string }
  const notes = db.prepare('SELECT count(*) AS n FROM notes').get() as { n: number }

  let searchIndexOk = true
  try {
    db.prepare('SELECT count(*) FROM notes_fts').get()
  } catch {
    searchIndexOk = false
  }

  return {
    schemaVersion: getSchemaVersion(db),
    journalMode: String(db.pragma('journal_mode', { simple: true })),
    foreignKeys: db.pragma('foreign_keys', { simple: true }) === 1,
    sqliteVersion: version.v,
    tables: tables.n,
    searchIndexOk,
    noteCount: notes.n
  }
}
