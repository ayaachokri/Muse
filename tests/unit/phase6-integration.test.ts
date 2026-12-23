import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, deleteNote, getNote, listNotes, saveNote } from '../../src/main/db/notes'
import { createFolder, getLibrary, organizeNote } from '../../src/main/db/library'
import { listTrash, purgeNotes, restoreNote } from '../../src/main/db/trash'
import { searchNotes } from '../../src/main/db/search'
import { listRecoveryCopies, restoreRecoveryCopy } from '../../src/main/db/recovery'
import { REVISION_POLICY } from '../../src/main/db/revisions'
import { renderForFormat } from '../../src/main/export/export'
import { importTextFiles } from '../../src/main/import/importFiles'
import { importPagesFromBackup } from '../../src/main/import/importBackup'
import { createBackup, stageBackup } from '../../src/main/backup/backup'
import { BackupService } from '../../src/main/backup/service'
import { applyPendingRestore } from '../../src/main/backup/pending'
import { importImageBytes } from '../../src/main/assets/import'
import { getDbHealth } from '../../src/main/db/health'
import { loadMigrations } from '../../src/main/db/migrate'
import { png } from './helpers-images'
import type { NoteDoc } from '../../src/shared/model/noteDoc'

const text = (t: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
})
const find = (db: Db, query: string, includeArchived = false) =>
  searchNotes(db, { query, includeArchived }).results.map((r) => r.id)

let root: string
let db: Db
let assetsDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'muse-phase6-'))
  assetsDir = join(root, 'assets')
  db = openDatabase(join(root, 'muse.db'))
})
afterEach(() => {
  try {
    db.close()
  } catch {
    /* closed */
  }
  rmSync(root, { recursive: true, force: true })
})

/** Everything that must hold after ANY sequence of Phase 6 operations. */
function assertSound(d: Db, where: string): void {
  expect(d.pragma('foreign_key_check'), `${where}: dangling links`).toEqual([])
  expect(d.pragma('quick_check', { simple: true }), `${where}: integrity`).toBe('ok')
  const health = getDbHealth(d)
  expect(health.searchIndexOk, `${where}: search index`).toBe(true)
  // every live page is findable by its own unique token; no trashed page is
  const rows = d.prepare('SELECT id, plain_text, deleted_at FROM notes').all() as {
    id: string
    plain_text: string
    deleted_at: number | null
  }[]
  for (const r of rows) {
    const token = /zq\w+/.exec(r.plain_text)?.[0]
    if (!token) continue
    const hits = find(d, token, true)
    if (hits.length >= 100) continue // result list is capped; a prefix shared by many pages
    if (r.deleted_at === null) expect(hits, `${where}: ${token} findable`).toContain(r.id)
    else expect(hits, `${where}: ${token} (trashed) must not be found`).not.toContain(r.id)
  }
  // picture records point at real pictures, and every referenced picture exists
  const refs = d.prepare('SELECT note_id, asset_id FROM asset_refs').all() as { note_id: string; asset_id: string }[]
  for (const ref of refs) {
    expect(d.prepare('SELECT 1 FROM assets WHERE id = ?').get(ref.asset_id), `${where}: asset row`).toBeTruthy()
    expect(d.prepare('SELECT 1 FROM notes WHERE id = ?').get(ref.note_id), `${where}: ref's page`).toBeTruthy()
  }
}

/** A stable picture of every page and its organization, for "is this the same notebook?" */
function snapshot(d: Db): unknown {
  const pages = d
    .prepare(
      `SELECT id, title, content_json, objects_json, style_json, layout_json, revision,
              created_at, updated_at, deleted_at, archived_at, is_pinned, is_favorite, collection_id
         FROM notes ORDER BY id`
    )
    .all()
  const tags = d
    .prepare('SELECT nt.note_id AS n, t.name AS name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id ORDER BY n, name')
    .all()
  const folders = d.prepare('SELECT id, name, parent_id FROM collections ORDER BY id').all()
  return { pages, tags, folders }
}

describe('Phase 6 features working together', () => {
  it('a notebook lives through organize → trash → recover → export → import → backup → restore', async () => {
    // ── write: folders, tags, pins, a picture, history ──
    const garden = createFolder(db, { name: 'Garden', parentId: null }).id
    const herbs = createFolder(db, { name: 'Herbs', parentId: garden }).id
    const pic = importImageBytes(db, assetsDir, png(4, 4), 'dot.png', 3)
    if (!pic.ok) throw new Error('setup')
    const ids: string[] = []
    const EVERY = REVISION_POLICY.everyMs
    for (let i = 0; i < 12; i++) {
      const id = createNote(db, `Page ${i}`, 1000 + i).id
      const base = 100_000 + i * 10 * EVERY
      saveNote(db, { id, expectedRevision: 1, title: `Page ${i}`, content: text(`zqtoken${i} first draft`) }, base)
      saveNote(db, { id, expectedRevision: 2, title: `Page ${i} v2`, content: text(`zqtoken${i} second draft lavender`),
        objects: i === 0 ? [{ id: crypto.randomUUID(), kind: 'image', layer: 'above', x: 0, y: 0, w: 50, h: 50, rotation: 0, locked: false, opacity: 1, style: {}, source: { type: 'asset', id: pic.info.id }, fit: 'cover', frame: 'none' }] : undefined }, base + EVERY + 1)
      ids.push(id)
    }
    organizeNote(db, { id: ids[0]!, folderId: herbs, tags: ['basil', 'green'], isPinned: true })
    organizeNote(db, { id: ids[1]!, folderId: garden, tags: ['green'] })
    organizeNote(db, { id: ids[2]!, isArchived: true })
    assertSound(db, 'after writing')

    // ── search sees organization ──
    expect(find(db, 'lavender')).toHaveLength(11) // the archived page is left out by default
    expect(searchNotes(db, { query: 'lavender', includeArchived: true }).results).toHaveLength(12)
    expect(searchNotes(db, { query: 'lavender', folderId: garden }).total).toBeGreaterThanOrEqual(1)

    // ── trash and recover ──
    deleteNote(db, ids[3]!, 5)
    deleteNote(db, ids[4]!, 5)
    expect(find(db, 'zqtoken3')).toEqual([])
    assertSound(db, 'after trashing')
    restoreNote(db, ids[3]!)
    expect(find(db, 'zqtoken3')).toEqual([ids[3]])
    purgeNotes(db, [ids[4]!])
    expect(listTrash(db)).toEqual([])
    expect(db.prepare('SELECT count(*) AS n FROM note_revisions WHERE note_id = ?').get(ids[4]!)).toEqual({ n: 0 })
    assertSound(db, 'after restore and purge')

    // ── recovery copy: go back in time, then forward again ──
    const copies = listRecoveryCopies(db, ids[5]!).copies
    const early = copies.find((c) => c.excerpt.includes('first draft'))!
    restoreRecoveryCopy(db, ids[5]!, early.id, 9_999_999)
    expect(getNote(db, ids[5]!).excerpt).toContain('first draft')
    expect(find(db, 'lavender')).not.toContain(ids[5])
    const kept = listRecoveryCopies(db, ids[5]!).copies.find((c) => c.reason === 'pre-restore')!
    restoreRecoveryCopy(db, ids[5]!, kept.id, 9_999_999 + 1)
    expect(find(db, 'lavender')).toContain(ids[5])
    assertSound(db, 'after recovery round trip')

    // ── export → import: the words survive the trip through a file ──
    const md = renderForFormat(db, assetsDir, ids[6]!, 'md')
    const mdFile = join(root, 'Page 6 export.md')
    writeFileSync(mdFile, md.text)
    const before = find(db, 'zqtoken6')
    const imported = importTextFiles(db, [mdFile], 7_000_000)
    expect(imported.imported).toHaveLength(1)
    const back = find(db, 'zqtoken6')
    expect(back).toHaveLength(before.length + 1)
    expect(getNote(db, imported.imported[0]!.id).title).toBe('Page 6 v2')
    for (const html of ['html', 'txt'] as const) expect(renderForFormat(db, assetsDir, ids[7]!, html).text).toContain('zqtoken7')
    assertSound(db, 'after export/import')

    // ── backup the whole notebook, then wreck it ──
    const svc = new BackupService({ db, userData: root, assetsDir, appVersion: '1' })
    const file = join(root, 'full.musebackup')
    const summary = await svc.createTo(file, 8_000_000)
    const goldenRows = JSON.stringify(snapshot(db))
    expect(summary.pageCount).toBe(12 /* 12 − 1 purged + 1 imported */)
    expect(summary.pictureCount).toBe(1)

    for (const id of ids.slice(8)) deleteNote(db, id, 9)
    createNote(db, 'Wreckage', 9_000_000)
    createFolder(db, { name: 'Wreck folder', parentId: null })
    organizeNote(db, { id: ids[0]!, isPinned: false, tags: [] })
    expect(JSON.stringify(snapshot(db))).not.toBe(goldenRows)

    // ── restore through the real two-step path: stage, safety backup, note, swap at next start ──
    const staged = svc.stage(file)
    expect(staged.summary.pageCount).toBe(12)
    await svc.prepareRestore(staged.token, 9_100_000)
    db.close()
    expect(applyPendingRestore(root, 'muse.db', assetsDir, 9_200_000)).toEqual({ applied: true })
    db = openDatabase(join(root, 'muse.db'))
    expect(JSON.stringify(snapshot(db))).toBe(goldenRows) // byte-for-byte the backed-up notebook
    assertSound(db, 'after restore')
    expect(existsSync(join(assetsDir, pic.info.id.slice(0, 2), `${pic.info.id}.png`))).toBe(true)

    // ── undo the restore: the wreckage returns as copies, nothing is overwritten ──
    const svc2 = new BackupService({ db, userData: root, assetsDir, appVersion: '1' })
    const safety = svc2.status().files.find((f) => f.source === 'safety')!
    const staged2 = svc2.stage(svc2.resolve('safety', safety.name))
    const added = svc2.importPages(staged2.token, 9_300_000)
    expect(added.pages).toBeGreaterThan(0)
    expect(listNotes(db, {}).some((n) => n.title === 'Wreckage')).toBe(true)
    expect(getLibrary(db).folders.some((f) => f.name.startsWith('From backup'))).toBe(true)
    assertSound(db, 'after undoing the restore')
  })

  it('a backup of an older notebook (before folders and search) restores and upgrades cleanly', async () => {
    // Build a database frozen at schema version 1 using the real first migration.
    const oldPath = join(root, 'old.db')
    const old = openDatabase(oldPath, { migrations: loadMigrations().slice(0, 1) })
    old
      .prepare(
        `INSERT INTO notes (id, title, content_json, plain_text, excerpt, style_json, layout_json, created_at, updated_at)
         VALUES ('6f1c2b52-8d7e-4a4c-9a55-0c1f4b0f9a11', 'From the past', ?, 'zqancient words', 'zqancient words', '{}', '{}', 10, 10)`
      )
      .run(JSON.stringify(text('zqancient words')))
    expect(old.pragma('user_version', { simple: true })).toBe(1)
    const file = join(root, 'old.musebackup')
    await createBackup(old, assetsDir, file, '0.0.1', 1)
    old.close()

    const staged = stageBackup(file, join(root, 'st'))
    expect(staged.summary.pageCount).toBe(1)
    const svc = new BackupService({ db, userData: root, assetsDir, appVersion: '1' })
    const tok = svc.stage(file)
    await svc.prepareRestore(tok.token)
    db.close()
    expect(applyPendingRestore(root, 'muse.db', assetsDir)).toEqual({ applied: true })
    db = openDatabase(join(root, 'muse.db'))
    expect(db.pragma('user_version', { simple: true })).toBeGreaterThanOrEqual(3)
    expect(find(db, 'zqancient')).toHaveLength(1)
    assertSound(db, 'after upgrading an old backup')
  })

  it('stays fast and sound with a big notebook (2,000 pages)', async () => {
    const insert = db.prepare(
      `INSERT INTO notes (id, title, content_json, plain_text, excerpt, word_count, style_json, layout_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 3, ?, ?, ?, ?)`
    )
    const proto = createNote(db, 'proto', 1)
    const p = db.prepare('SELECT style_json, layout_json FROM notes WHERE id = ?').get(proto.id) as { style_json: string; layout_json: string }
    db.prepare('DELETE FROM notes WHERE id = ?').run(proto.id)
    db.transaction(() => {
      for (let i = 0; i < 2000; i++) {
        const body = `zqbulk${i} some words about gardens and ${i % 7 === 0 ? 'lavender' : 'roses'}`
        insert.run(crypto.randomUUID(), `Bulk ${i}`, JSON.stringify(text(body)), body, body, p.style_json, p.layout_json, 1000 + i, 1000 + i)
      }
    })()
    db.prepare("INSERT INTO notes_fts(notes_fts) VALUES('rebuild')").run()

    const t0 = Date.now()
    const file = join(root, 'big.musebackup')
    const summary = await createBackup(db, assetsDir, file, '1', 1)
    const staged = stageBackup(file, join(root, 'big-stage'))
    const target = openDatabase(join(root, 'target.db'))
    try {
      const r = importPagesFromBackup(target, join(root, 'target-assets'), staged.dir)
      expect(r.pages).toBe(2000)
      expect(searchNotes(target, { query: 'lavender' }).total).toBe(286)
      expect(target.pragma('foreign_key_check')).toEqual([])
      assertSound(target, 'big import')
    } finally {
      target.close()
    }
    expect(summary.pageCount).toBe(2000)
    expect(Date.now() - t0).toBeLessThan(20_000)
  }, 60_000)
})
