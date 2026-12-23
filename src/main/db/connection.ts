import Database from 'better-sqlite3'
import type { Database as Db } from 'better-sqlite3'
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadMigrations, runMigrations, type Migration } from './migrate'
import { ensureSearchIndex } from './searchIndex'

export type { Db }

export interface OpenOptions {
  /** Directory for pre-migration backups. Omit for in-memory/test databases. */
  backupDir?: string
  migrations?: Migration[]
}

/**
 * Open (creating if needed), configure, integrity-check and migrate the database.
 * Throws on corruption or on a database from a newer app version.
 */
export function openDatabase(file: string, options: OpenOptions = {}): Db {
  const inMemory = file === ':memory:'
  if (!inMemory) mkdirSync(dirname(file), { recursive: true })

  const db = new Database(file)
  try {
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = FULL') // a saved page must survive a power cut
    db.pragma('foreign_keys = ON')
    db.pragma('busy_timeout = 3000')

    const check = db.pragma('quick_check', { simple: true })
    if (check !== 'ok') throw new Error(`Database integrity check failed: ${String(check)}`)

    const migrations = options.migrations ?? loadMigrations()
    runMigrations(db, migrations, {
      beforeApply: (from, to) => {
        // Only back up a database that already holds data (from > 0).
        if (from > 0 && !inMemory && options.backupDir) {
          mkdirSync(options.backupDir, { recursive: true })
          db.pragma('wal_checkpoint(TRUNCATE)')
          const dest = join(options.backupDir, `pre-migration-v${from}-to-v${to}.db`)
          if (!existsSync(dest)) copyFileSync(file, dest)
        }
      }
    })
    if (!options.migrations) ensureSearchIndex(db)
    return db
  } catch (err) {
    db.close()
    throw err
  }
}
