import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, getNote, listNotes, saveNote } from '../../src/main/db/notes'
import { ZipReader, ZipWriter, isSafeEntryName } from '../../src/main/backup/zip'
import { createBackup, stageBackup } from '../../src/main/backup/backup'
import { applyPendingRestore, writePendingRestore, stagingPath } from '../../src/main/backup/pending'
import { BackupService, stamp } from '../../src/main/backup/service'
import { importImageBytes } from '../../src/main/assets/import'
import { png } from './helpers-images'
import type { NoteDoc } from '../../src/shared/model/noteDoc'

const text = (t: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
})

let root: string
let db: Db
let assetsDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'muse-backup-'))
  assetsDir = join(root, 'assets')
  db = openDatabase(join(root, 'muse.db'))
})
afterEach(() => {
  try {
    db.close()
  } catch {
    /* already closed */
  }
  rmSync(root, { recursive: true, force: true })
})

const addPage = (title: string, body: string, now = 10) => {
  const n = createNote(db, title, now)
  saveNote(db, { id: n.id, expectedRevision: 1, title, content: text(body) }, now + 1)
  return n.id
}

describe('zip container', () => {
  it('round-trips files, compressed and stored', () => {
    const file = join(root, 'a.zip')
    const w = new ZipWriter(file)
    w.add('one.txt', Buffer.from('hello '.repeat(100)))
    w.add('dir/two.bin', Buffer.from([1, 2, 3]), true)
    w.finish()
    const r = new ZipReader(file)
    expect(r.entries.map((e) => e.name)).toEqual(['one.txt', 'dir/two.bin'])
    expect(r.entries[0]!.read().toString()).toBe('hello '.repeat(100))
    expect([...r.entries[1]!.read()]).toEqual([1, 2, 3])
    r.close()
  })

  it('refuses unsafe names when writing', () => {
    const w = new ZipWriter(join(root, 'b.zip'))
    for (const bad of ['../x', '/abs', 'a/../b', 'a\\b', 'C:/x', '', 'a//b'])
      expect(() => w.add(bad, Buffer.from('x'))).toThrow()
    w.abort()
    expect(isSafeEntryName('assets/ab/cd.png')).toBe(true)
  })

  it('detects a changed byte and a truncated file', () => {
    const file = join(root, 'c.zip')
    const w = new ZipWriter(file)
    w.add('x.txt', Buffer.from('abcdefghij'.repeat(20)), true)
    w.finish()
    const bytes = readFileSync(file)
    const bad = Buffer.from(bytes)
    bad[40] = bad[40]! ^ 0xff
    writeFileSync(join(root, 'bad.zip'), bad)
    const r = new ZipReader(join(root, 'bad.zip'))
    expect(() => r.entries[0]!.read()).toThrow(/damaged/)
    r.close()
    writeFileSync(join(root, 'cut.zip'), bytes.subarray(0, bytes.length - 30))
    expect(() => new ZipReader(join(root, 'cut.zip'))).toThrow()
    writeFileSync(join(root, 'junk.zip'), Buffer.from('not a zip file at all, just text'))
    expect(() => new ZipReader(join(root, 'junk.zip'))).toThrow(/not a MUSE backup/)
  })
})

describe('creating and checking a backup', () => {
  it('holds every page, the trash, and pictures, and stages cleanly', async () => {
    addPage('One', 'lavender')
    const gone = addPage('Two', 'trashed')
    db.prepare('UPDATE notes SET deleted_at = 5 WHERE id = ?').run(gone)
    const pic = importImageBytes(db, assetsDir, png(4, 4), 'p.png', 3)
    expect(pic.ok).toBe(true)

    const dest = join(root, 'out', 'b.musebackup')
    const summary = await createBackup(db, assetsDir, dest, '9.9.9', 1234)
    expect(summary).toMatchObject({ createdAt: 1234, appVersion: '9.9.9', pageCount: 1, trashCount: 1, pictureCount: 1 })
    expect(summary.bytes).toBeGreaterThan(0)
    expect(readdirSync(join(root, 'out'))).toEqual(['b.musebackup']) // no temp files left behind

    const staged = stageBackup(dest, join(root, 'stage'))
    expect(staged.summary).toMatchObject({ pageCount: 1, trashCount: 1, pictureCount: 1 })
    expect(existsSync(join(root, 'stage', 'muse.db'))).toBe(true)
  })

  it('backs up while the database is in use and leaves it untouched', async () => {
    const id = addPage('Live', 'before')
    const before = getNote(db, id)
    await createBackup(db, assetsDir, join(root, 'x.musebackup'), '1', 1)
    expect(getNote(db, id)).toEqual(before)
  })

  it('skips a picture file that is missing from disk instead of failing', async () => {
    const pic = importImageBytes(db, assetsDir, png(4, 4), 'p.png', 3)
    if (!pic.ok) throw new Error('setup')
    rmSync(assetsDir, { recursive: true, force: true })
    const s = await createBackup(db, assetsDir, join(root, 'm.musebackup'), '1', 1)
    expect(s.pictureCount).toBe(0)
  })

  it('refuses files that are not backups, damaged, or from a newer MUSE', async () => {
    const dest = join(root, 'g.musebackup')
    await createBackup(db, assetsDir, dest, '1', 1)

    writeFileSync(join(root, 'junk.musebackup'), 'hello')
    expect(() => stageBackup(join(root, 'junk.musebackup'), join(root, 's1'))).toThrow(/not a MUSE backup/)

    const bytes = readFileSync(dest)
    const flipped = Buffer.from(bytes)
    const at = Math.floor(bytes.length / 2)
    flipped[at] = flipped[at]! ^ 0xff
    writeFileSync(join(root, 'flip.musebackup'), flipped)
    expect(() => stageBackup(join(root, 'flip.musebackup'), join(root, 's2'))).toThrow()
    expect(existsSync(join(root, 's2'))).toBe(false) // nothing half-unpacked is left

    const newer = join(root, 'newer.musebackup')
    const w = new ZipWriter(newer)
    w.add('manifest.json', Buffer.from(JSON.stringify({ format: 'muse-backup', formatVersion: 1, createdAt: 1, appVersion: '1', schemaVersion: 99, pageCount: 0, trashCount: 0, pictureCount: 0 })))
    w.add('muse.db', Buffer.from('x'))
    w.finish()
    expect(() => stageBackup(newer, join(root, 's3'))).toThrow(/newer version/)
  })

  it('refuses a picture whose name does not match its content', async () => {
    const src = join(root, 'o.musebackup')
    await createBackup(db, assetsDir, src, '1', 1)
    const r = new ZipReader(src)
    const bad = join(root, 'badpic.musebackup')
    const w = new ZipWriter(bad)
    for (const e of r.entries) w.add(e.name, e.read())
    w.add(`assets/ab/${'ab'.padEnd(64, '0')}.png`, Buffer.from('not that hash'), true)
    w.finish()
    r.close()
    expect(() => stageBackup(bad, join(root, 's4'))).toThrow(/picture/)
  })
})

describe('restoring', () => {
  it('replaces the data at the next start and keeps the old data aside', async () => {
    const keep = addPage('Original', 'from the backup')
    const pic = importImageBytes(db, assetsDir, png(4, 4), 'p.png', 3)
    if (!pic.ok) throw new Error('setup')
    const file = join(root, 'r.musebackup')
    await createBackup(db, assetsDir, file, '1', 1)

    addPage('Later', 'written after the backup')
    expect(listNotes(db)).toHaveLength(2)

    const svc = new BackupService({ db, userData: root, assetsDir, appVersion: '1' })
    const { token } = svc.stage(file)
    await svc.prepareRestore(token, 50)
    expect(readdirSync(join(root, 'backups')).some((n) => n.startsWith('safety-before-restore-'))).toBe(true)
    db.close()

    // simulate the picture being gone from this PC
    rmSync(assetsDir, { recursive: true, force: true })
    const out = applyPendingRestore(root, 'muse.db', assetsDir, 99)
    expect(out).toEqual({ applied: true })
    expect(existsSync(join(root, 'pending-restore.json'))).toBe(false)
    expect(existsSync(join(root, 'restore-staging'))).toBe(false)
    const aside = readdirSync(join(root, 'backups')).find((n) => n.startsWith('replaced-by-restore-'))
    expect(existsSync(join(root, 'backups', aside!, 'muse.db'))).toBe(true)

    db = openDatabase(join(root, 'muse.db'))
    expect(listNotes(db).map((n) => n.id)).toEqual([keep])
    expect(readFileSync(join(assetsDir, pic.info.id.slice(0, 2), `${pic.info.id}.png`)).length).toBeGreaterThan(0)
    expect(db.pragma('quick_check', { simple: true })).toBe('ok')
    const hit = db.prepare("SELECT count(*) AS n FROM notes_fts WHERE notes_fts MATCH 'backup'").get() as { n: number }
    expect(hit.n).toBe(1) // search works on restored data
  })

  it('does nothing without a note, and refuses a note pointing outside the staging folder', () => {
    db.close()
    expect(applyPendingRestore(root, 'muse.db', assetsDir)).toEqual({ applied: false })
    writeFileSync(join(root, 'pending-restore.json'), JSON.stringify({ token: '../../etc' }))
    const out = applyPendingRestore(root, 'muse.db', assetsDir)
    expect(out).toMatchObject({ applied: false, failed: expect.stringContaining('previous data was kept') })
    expect(existsSync(join(root, 'muse.db'))).toBe(true)
    expect(existsSync(join(root, 'pending-restore.json'))).toBe(false)
  })

  it('puts the old data back if the swap fails part-way', () => {
    addPage('Mine', 'keep me')
    db.close()
    const token = 'a'.repeat(32)
    mkdirSync(stagingPath(root, token), { recursive: true })
    writeFileSync(join(stagingPath(root, token), 'muse.db'), 'x')
    // a directory where the picture file must go makes the copy step fail after the DB is moved? force failure:
    mkdirSync(join(stagingPath(root, token), 'assets', 'ab'), { recursive: true })
    writeFileSync(join(stagingPath(root, token), 'assets', 'ab', 'f.png'), 'x')
    mkdirSync(assetsDir, { recursive: true })
    writeFileSync(join(assetsDir, 'ab'), 'a file where a folder should be')
    writePendingRestore(root, token)
    const out = applyPendingRestore(root, 'muse.db', assetsDir)
    expect(out).toMatchObject({ applied: false })
    db = openDatabase(join(root, 'muse.db'))
    expect(listNotes(db).map((n) => n.title)).toEqual(['Mine'])
  })

  it('will not restore from a token it did not stage, and discard cleans up', async () => {
    const svc = new BackupService({ db, userData: root, assetsDir, appVersion: '1' })
    await expect(svc.prepareRestore('b'.repeat(32))).rejects.toMatchObject({ code: 'NOT_FOUND' })
    const file = join(root, 'd.musebackup')
    await createBackup(db, assetsDir, file, '1', 1)
    const { token } = svc.stage(file)
    expect(existsSync(stagingPath(root, token))).toBe(true)
    svc.discard(token)
    expect(existsSync(stagingPath(root, token))).toBe(false)
    await expect(svc.prepareRestore(token)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('automatic backups', () => {
  const DAY = 24 * 60 * 60_000
  const make = () => new BackupService({ db, userData: root, assetsDir, appVersion: '1' })

  it('runs once a day, keeps the newest 7, and only deletes files it named', async () => {
    const svc = make()
    const folder = svc.folder()
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'my-own-notes.txt'), 'mine')
    writeFileSync(join(folder, 'muse-auto-notes.musebackup'), 'not made by MUSE')

    const base = new Date(2026, 5, 1, 12).getTime()
    expect(await svc.runAutoIfDue(base)).toBe('ran')
    expect(await svc.runAutoIfDue(base + 3_600_000)).toBe('skipped') // same day
    for (let i = 1; i <= 9; i++) {
      expect(await svc.runAutoIfDue(base + i * DAY)).toBe('ran')
    }
    const mine = readdirSync(folder).filter((n) => /^muse-auto-\d{4}-/.test(n))
    expect(mine).toHaveLength(7)
    expect(mine).toContain(`muse-auto-${stamp(base + 9 * DAY)}.musebackup`)
    expect(mine).not.toContain(`muse-auto-${stamp(base)}.musebackup`)
    expect(readdirSync(folder)).toEqual(expect.arrayContaining(['my-own-notes.txt', 'muse-auto-notes.musebackup']))
    expect(svc.status().lastAutoAt).toBe(base + 9 * DAY)
  })

  it('does nothing when switched off, and remembers a failure without throwing', async () => {
    const svc = make()
    svc.setAuto(false)
    expect(await svc.runAutoIfDue(1000)).toBe('skipped')
    expect(svc.status().autoEnabled).toBe(false)

    svc.setAuto(true)
    writeFileSync(join(root, 'afile'), 'x')
    svc.setFolder(join(root, 'afile', 'inside')) // a folder cannot be made inside a file
    expect(await svc.runAutoIfDue(2000)).toBe('failed')
    expect(svc.status().lastError).toMatch(/automatic backup failed/)
    expect(svc.status().lastAutoAt).toBeNull()
    svc.setFolder(null)
    expect(svc.status().lastError).toBeNull()
    expect(svc.status().isDefaultFolder).toBe(true)
    expect(await svc.runAutoIfDue(3000)).toBe('ran')
  })

  it('lists only its own files and resolves them by name alone', async () => {
    const svc = make()
    await svc.runAutoIfDue(Date.now())
    const [file] = svc.status().files
    expect(file).toMatchObject({ source: 'auto' })
    expect(existsSync(svc.resolve('auto', file!.name))).toBe(true)
    for (const bad of ['../muse.db', 'muse-auto-x.musebackup', 'C:\\x.musebackup', file!.name + '/..'])
      expect(() => svc.resolve('auto', bad)).toThrow()
    expect(() => svc.resolve('safety', file!.name)).toThrow()
  })
})
