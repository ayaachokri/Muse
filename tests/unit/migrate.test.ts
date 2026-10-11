import { describe, expect, it, vi } from 'vitest'
import Database from 'better-sqlite3'
import { openDatabase } from '../../src/main/db/connection'
import { getDbHealth } from '../../src/main/db/health'
import {
  getSchemaVersion,
  loadMigrations,
  parseMigrations,
  runMigrations
} from '../../src/main/db/migrate'

const memDb = () => openDatabase(':memory:')

describe('migrations', () => {
  it('bundles at least the initial migration, contiguous from 001', () => {
    const migrations = loadMigrations()
    expect(migrations.length).toBeGreaterThanOrEqual(1)
    expect(migrations[0]?.name).toBe('init')
  })

  it('fresh database migrates to the latest schema version', () => {
    const db = memDb()
    expect(getSchemaVersion(db)).toBe(loadMigrations().length)
  })

  it('creates every table from DATA_MODEL.md', () => {
    const db = memDb()
    const names = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as { name: string }[]
    ).map((r) => r.name)
    for (const t of [
      'collections',
      'notes',
      'tags',
      'note_tags',
      'themes',
      'theme_favorites',
      'assets',
      'asset_refs',
      'note_revisions',
      'settings',
      'notes_fts'
    ]) {
      expect(names).toContain(t)
    }
  })

  it('is idempotent: running again applies nothing', () => {
    const db = memDb()
    const migrations = loadMigrations()
    const result = runMigrations(db, migrations)
    expect(result.from).toBe(result.to)
    expect(getSchemaVersion(db)).toBe(migrations.length)
  })

  it('refuses a database created by a newer app version', () => {
    const db = new Database(':memory:')
    db.pragma('user_version = 999')
    expect(() => runMigrations(db, loadMigrations())).toThrow(/newer version of MUSE/)
  })

  it('rolls back a failing migration and leaves the version unchanged', () => {
    const db = new Database(':memory:')
    const migrations = parseMigrations({
      './migrations/001_a.sql': 'CREATE TABLE a (id INTEGER);',
      './migrations/002_b.sql': 'CREATE TABLE b (id INTEGER); THIS IS NOT SQL;'
    })
    expect(() => runMigrations(db, migrations)).toThrow()
    expect(getSchemaVersion(db)).toBe(1) // 001 committed, 002 rolled back
    const tables = db.prepare(`SELECT name FROM sqlite_master WHERE name='b'`).all()
    expect(tables).toHaveLength(0)
  })

  it('rejects gaps and bad file names', () => {
    expect(() => parseMigrations({ './m/002_x.sql': '' })).toThrow(/contiguous/)
    expect(() => parseMigrations({ './m/init.sql': '' })).toThrow(/Invalid migration file name/)
  })

  it('calls beforeApply once, only when something is pending', () => {
    const db = new Database(':memory:')
    const migrations = loadMigrations()
    const hook = vi.fn()
    runMigrations(db, migrations, { beforeApply: hook })
    runMigrations(db, migrations, { beforeApply: hook })
    expect(hook).toHaveBeenCalledTimes(1)
  })
})

describe('schema behavior', () => {
  const now = Date.now()
  const insertNote = (db: ReturnType<typeof memDb>, id: string, collection: string | null = null) =>
    db
      .prepare(
        `INSERT INTO notes (id, collection_id, title, content_json, style_json, layout_json, created_at, updated_at)
         VALUES (?, ?, 'T', '{}', '{}', '{}', ?, ?)`
      )
      .run(id, collection, now, now)

  it('enforces foreign keys and cascades note_tags on note delete', () => {
    const db = memDb()
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
    insertNote(db, 'n1')
    db.prepare(`INSERT INTO tags (id, name) VALUES ('t1', 'uni')`).run()
    db.prepare(`INSERT INTO note_tags (note_id, tag_id) VALUES ('n1','t1')`).run()
    db.prepare(`DELETE FROM notes WHERE id='n1'`).run()
    expect(db.prepare('SELECT count(*) AS n FROM note_tags').get()).toEqual({ n: 0 })
    expect(() =>
      db.prepare(`INSERT INTO note_tags (note_id, tag_id) VALUES ('ghost','t1')`).run()
    ).toThrow()
  })

  it('deleting a collection keeps its notes (collection_id → NULL)', () => {
    const db = memDb()
    db.prepare(
      `INSERT INTO collections (id, name, created_at, updated_at) VALUES ('c1','Uni',?,?)`
    ).run(now, now)
    insertNote(db, 'n1', 'c1')
    db.prepare(`DELETE FROM collections WHERE id='c1'`).run()
    expect(db.prepare(`SELECT collection_id FROM notes WHERE id='n1'`).get()).toEqual({
      collection_id: null
    })
  })

  it('tag names are unique case-insensitively', () => {
    const db = memDb()
    db.prepare(`INSERT INTO tags (id, name) VALUES ('1','Exam')`).run()
    expect(() => db.prepare(`INSERT INTO tags (id, name) VALUES ('2','exam')`).run()).toThrow()
  })

  it('FTS5 trigram finds English substrings and CJK text', () => {
    const db = memDb()
    const add = db.prepare('INSERT INTO notes_fts (note_id, title, body) VALUES (?,?,?)')
    add.run('a', 'Operating Systems', 'Deadlock needs four conditions')
    add.run('b', '日本語ノート', '今日は東京で勉強しました')
    add.run('c', '中文笔记', '这是一个关于数据库的笔记')
    const hit = (q: string) =>
      (
        db.prepare('SELECT note_id FROM notes_fts WHERE notes_fts MATCH ?').all(`"${q}"`) as {
          note_id: string
        }[]
      ).map((r) => r.note_id)
    expect(hit('dead')).toEqual(['a']) // case-insensitive substring
    expect(hit('東京で')).toEqual(['b']) // Japanese substring (3 chars)
    expect(hit('東京で勉強')).toEqual(['b'])
    expect(hit('東京')).toEqual([]) // trigram needs >= 3 chars -> app must fall back to LIKE (risk R11)
    expect(hit('东京で')).toEqual([]) // simplified variant is a different string: no false hit
    expect(hit('数据库')).toEqual(['c'])
  })

  it('health report reflects a healthy fresh database', () => {
    const health = getDbHealth(memDb())
    expect(health.schemaVersion).toBe(loadMigrations().length)
    expect(health.foreignKeys).toBe(true)
    expect(health.searchIndexOk).toBe(true)
    expect(health.noteCount).toBe(0)
  })
})
