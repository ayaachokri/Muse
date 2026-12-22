import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, getNote, listNotes, saveNote } from '../../src/main/db/notes'
import { createBackup, stageBackup } from '../../src/main/backup/backup'
import { importTextFiles } from '../../src/main/import/importFiles'
import { importPagesFromBackup } from '../../src/main/import/importBackup'
import { importImageBytes } from '../../src/main/assets/import'
import { getLibrary } from '../../src/main/db/library'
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
  root = mkdtempSync(join(tmpdir(), 'muse-import-'))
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
const file = (name: string, body: string | Buffer) => {
  const p = join(root, name)
  writeFileSync(p, body)
  return p
}

describe('importing text files', () => {
  it('makes one page per file in one new folder, searchable, with notes about what was simplified', () => {
    const out = importTextFiles(
      db,
      [file('Plan.md', '# Big Plan\n\nlavender **fields**\n\n> quoted'), file('todo.txt', 'milk\n\neggs')],
      new Date(2026, 11, 22, 12, 5).getTime()
    )
    expect(out.imported.map((p) => p.title)).toEqual(['Big Plan', 'todo'])
    expect(out.imported[0]!.notes.join(' ')).toMatch(/quote/)
    expect(out.skipped).toEqual([])
    expect(out.folderName).toMatch(/^Imported 22 Dec 2026, \d\d:\d\d$/)

    const folders = getLibrary(db).folders
    expect(folders).toHaveLength(1)
    const pages = listNotes(db, {})
    expect(pages).toHaveLength(2)
    const note = getNote(db, out.imported[0]!.id)
    expect(note.wordCount).toBeGreaterThan(0)
    const hit = db.prepare("SELECT count(*) AS n FROM notes_fts WHERE notes_fts MATCH 'lavender'").get() as { n: number }
    expect(hit.n).toBe(1)
    expect(db.pragma('foreign_key_check')).toEqual([])
  })

  it('lists files it cannot use and still imports the rest; imports nothing and makes no folder when none work', () => {
    const out = importTextFiles(db, [
      file('good.md', 'hi'),
      file('pic.png', Buffer.from(png(2, 2))),
      file('bin.txt', Buffer.from([1, 2, 0, 3, 4])),
      join(root, 'missing.md'),
      file('big.md', 'x'.repeat(5 * 1024 * 1024 + 1))
    ])
    expect(out.imported.map((p) => p.title)).toEqual(['good'])
    expect(out.skipped.map((s) => s.name).sort()).toEqual(['big.md', 'bin.txt', 'missing.md', 'pic.png'])
    expect(out.skipped.find((s) => s.name === 'bin.txt')!.reason).toMatch(/text file/)

    const none = importTextFiles(db, [file('only.png', Buffer.from(png(2, 2)))])
    expect(none.folderName).toBeNull()
    expect(none.imported).toEqual([])
    expect(getLibrary(db).folders).toHaveLength(1) // only the first import's folder
  })

  it('reads UTF-8 with a BOM, and older Windows-1252 files', () => {
    const out = importTextFiles(db, [
      file('bom.txt', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('café ☕')])),
      file('old.txt', Buffer.from([0x63, 0x61, 0x66, 0xe9])) // "café" in Windows-1252
    ])
    expect(getNote(db, out.imported[0]!.id).excerpt).toBe('café ☕')
    expect(getNote(db, out.imported[1]!.id).excerpt).toBe('café')
  })

  it('refuses more than 200 files at once, and the same file twice', () => {
    const p = file('a.md', 'x')
    const many = Array.from({ length: 205 }, (_, i) => file(`f${i}.md`, `n${i}`))
    const out = importTextFiles(db, [p, p, ...many])
    expect(out.imported).toHaveLength(200)
    expect(out.skipped).toHaveLength(6)
  })

  it('does not touch existing pages or folders', () => {
    const keep = createNote(db, 'Mine', 5).id
    importTextFiles(db, [file('a.md', 'x')])
    expect(getNote(db, keep).title).toBe('Mine')
    expect(listNotes(db, {})).toHaveLength(2)
  })
})

describe('adding the pages of a backup', () => {
  async function makeBackup() {
    const a = createNote(db, 'Alpha', 100).id
    saveNote(db, { id: a, expectedRevision: 1, title: 'Alpha', content: text('first words') }, 101)
    const pic = importImageBytes(db, assetsDir, png(4, 4), 'dog.png', 3)
    if (!pic.ok) throw new Error('setup')
    const b = createNote(db, 'Beta', 200).id
    saveNote(
      db,
      {
        id: b,
        expectedRevision: 1,
        title: 'Beta',
        content: text('second words'),
        objects: [
          {
            id: crypto.randomUUID(),
            kind: 'image',
            layer: 'above',
            x: 10, y: 10, w: 100, h: 100, rotation: 0, locked: false, opacity: 1, style: {},
            source: { type: 'asset', id: pic.info.id }, fit: 'cover', frame: 'none'
          }
        ]
      },
      201
    )
    const trashed = createNote(db, 'Gone', 300).id
    db.prepare('UPDATE notes SET deleted_at = 5 WHERE id = ?').run(trashed)
    db.prepare("INSERT INTO tags (id, name) VALUES ('t1', 'garden')").run()
    db.prepare('INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)').run(a, 't1')
    const dest = join(root, 'b.musebackup')
    await createBackup(db, assetsDir, dest, '1', 1)
    return { dest, pic: pic.info.id }
  }

  it('adds pages, tags and pictures as new pages in a new folder, keeping dates, and leaves the Trash behind', async () => {
    const { dest, pic } = await makeBackup()
    // a different notebook receives them
    const other = openDatabase(join(root, 'other.db'))
    const otherAssets = join(root, 'other-assets')
    try {
      const keep = createNote(other, 'Already here', 9).id
      const staged = stageBackup(dest, join(root, 'stage'))
      const r = importPagesFromBackup(other, otherAssets, staged.dir, new Date(2026, 0, 2, 3, 4).getTime())
      expect(r).toMatchObject({ pages: 2, pictures: 1, skipped: [] })
      expect(r.folderName).toBe('From backup 2 Jan 2026, 03:04')

      const all = listNotes(other, {})
      expect(all.map((n) => n.title).sort()).toEqual(['Alpha', 'Already here', 'Beta'])
      expect(getNote(other, keep).title).toBe('Already here')
      const alpha = all.find((n) => n.title === 'Alpha')!
      expect(alpha.id).not.toBe(keep)
      expect(getNote(other, alpha.id)).toMatchObject({ createdAt: 100, excerpt: 'first words' })
      expect(getLibrary(other).tags.map((t) => t.name)).toEqual(['garden'])
      expect(existsSync(join(otherAssets, pic.slice(0, 2), `${pic}.png`))).toBe(true)
      const beta = getNote(other, all.find((n) => n.title === 'Beta')!.id)
      expect(beta.objects).toHaveLength(1)
      expect(other.prepare('SELECT count(*) AS n FROM asset_refs WHERE note_id = ?').get(beta.id)).toEqual({ n: 1 })
      expect(other.pragma('foreign_key_check')).toEqual([])
      const hit = other.prepare("SELECT count(*) AS n FROM notes_fts WHERE notes_fts MATCH 'second'").get() as { n: number }
      expect(hit.n).toBe(1)
    } finally {
      other.close()
    }
  })

  it('importing into the same notebook makes copies and changes nothing that is there', async () => {
    const { dest } = await makeBackup()
    const before = listNotes(db, {}).map((n) => [n.id, n.title, n.updatedAt])
    const staged = stageBackup(dest, join(root, 'stage2'))
    const r = importPagesFromBackup(db, assetsDir, staged.dir)
    expect(r.pages).toBe(2)
    const after = listNotes(db, {})
    expect(after).toHaveLength(before.length + 2)
    for (const [id, title, updatedAt] of before) {
      expect(after.find((n) => n.id === id)).toMatchObject({ title, updatedAt })
    }
  })

  it('an unreadable page is skipped and named, the rest are added', async () => {
    const { dest } = await makeBackup()
    const staged = stageBackup(dest, join(root, 'stage3'))
    const Database = (await import('better-sqlite3')).default
    const s = new Database(join(staged.dir, 'muse.db'))
    s.prepare("UPDATE notes SET content_json = '{nope' WHERE title = 'Alpha'").run()
    s.close()
    const other = openDatabase(join(root, 'o2.db'))
    try {
      const r = importPagesFromBackup(other, join(root, 'oa'), staged.dir)
      expect(r.pages).toBe(1)
      expect(r.skipped).toEqual([{ name: 'Alpha', reason: 'This page could not be read.' }])
    } finally {
      other.close()
    }
  })

  it('reports an empty backup without making a folder', async () => {
    await createBackup(db, assetsDir, join(root, 'e.musebackup'), '1', 1)
    const staged = stageBackup(join(root, 'e.musebackup'), join(root, 'stage4'))
    const r = importPagesFromBackup(db, assetsDir, staged.dir)
    expect(r).toMatchObject({ pages: 0, folderName: null })
    expect(getLibrary(db).folders).toEqual([])
    expect(readFileSync(join(root, 'e.musebackup')).length).toBeGreaterThan(0)
  })
})
