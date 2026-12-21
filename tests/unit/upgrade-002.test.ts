import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { openDatabase } from '../../src/main/db/connection'
import { loadMigrations } from '../../src/main/db/migrate'
import { listNotes } from '../../src/main/db/notes'

it('upgrades a version 1 database, keeping its pages and a backup of it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'muse-002-'))
  try {
    const file = join(dir, 'muse.db')
    const old = openDatabase(file, { migrations: loadMigrations().slice(0, 1) })
    old
      .prepare(
        `INSERT INTO notes (id, title, content_json, style_json, layout_json, created_at, updated_at)
         VALUES ('6f1c2b52-8d7e-4a4c-9a55-0c1f4b0f9a11', 'Old page', '{"type":"doc"}', '{}', '{}', 1, 1)`
      )
      .run()
    old.close()

    const db = openDatabase(file, { backupDir: join(dir, 'backups') })
    expect(listNotes(db).map((n) => [n.title, n.isArchived])).toEqual([['Old page', false]])
    db.close()
    expect(readdirSync(join(dir, 'backups'))).toEqual(['pre-migration-v1-to-v2.db'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
