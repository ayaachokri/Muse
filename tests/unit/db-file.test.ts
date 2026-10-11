import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { getSchemaVersion, parseMigrations } from '../../src/main/db/migrate'

const v1 = { './migrations/001_init.sql': 'CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT);' }
const v2 = { ...v1, './migrations/002_more.sql': 'ALTER TABLE t ADD COLUMN extra TEXT;' }

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'muse-test-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('file-backed database', () => {
  it('persists data across close/reopen and uses WAL', () => {
    const file = join(dir, 'sub', 'muse.db') // parent dir is created on demand
    const db = openDatabase(file, { migrations: parseMigrations(v1) })
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal')
    db.prepare('INSERT INTO t (v) VALUES (?)').run('hello')
    db.close()

    const again = openDatabase(file, { migrations: parseMigrations(v1) })
    expect(again.prepare('SELECT v FROM t').get()).toEqual({ v: 'hello' })
    again.close()
  })

  it('takes a backup before upgrading an existing database, not on first creation', () => {
    const file = join(dir, 'muse.db')
    const backupDir = join(dir, 'backups')

    const first = openDatabase(file, { backupDir, migrations: parseMigrations(v1) })
    first.prepare('INSERT INTO t (v) VALUES (?)').run('keep me')
    first.close()
    expect(existsSync(backupDir)).toBe(false) // fresh DB → nothing worth backing up

    const upgraded = openDatabase(file, { backupDir, migrations: parseMigrations(v2) })
    expect(getSchemaVersion(upgraded)).toBe(2)
    upgraded.close()

    const backups = readdirSync(backupDir)
    expect(backups).toEqual(['pre-migration-v1-to-v2.db'])

    // The backup holds the OLD schema + data, so a failed upgrade is recoverable.
    const old = openDatabase(join(backupDir, backups[0] as string), {
      migrations: parseMigrations(v1)
    })
    expect(old.prepare('SELECT v FROM t').get()).toEqual({ v: 'keep me' })
    old.close()
  })

  it('refuses to open a file that is not a SQLite database', async () => {
    const { writeFileSync } = await import('node:fs')
    const file = join(dir, 'garbage.db')
    writeFileSync(file, 'this is definitely not sqlite '.repeat(200))
    expect(() => openDatabase(file, { migrations: parseMigrations(v1) })).toThrow()
  })
})
