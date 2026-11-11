import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  truncateSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  cleanFileName,
  getAssetInfo,
  importBytesResponse,
  importFiles,
  importImageBytes
} from '../../src/main/assets/import'
import { assetFilePath } from '../../src/main/assets/paths'
import { openDatabase, type Db } from '../../src/main/db/connection'
import type { IpcException } from '../../src/shared/ipc/result'
import {
  AssetInfoSchema,
  AssetsImportResponseSchema,
  IMAGE_LIMITS
} from '../../src/shared/model/assets'
import { gif, jpeg, png, text } from './helpers-images'

let db: Db
let dir: string
let assets: string
beforeEach(() => {
  db = openDatabase(':memory:')
  dir = mkdtempSync(join(tmpdir(), 'muse-assets-'))
  assets = join(dir, 'assets')
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
const rows = () => db.prepare('SELECT * FROM assets').all() as Record<string, unknown>[]
const filesUnder = (d: string): string[] =>
  existsSync(d)
    ? readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? filesUnder(join(d, e.name)) : [join(d, e.name)]
      )
    : []

describe('importImageBytes', () => {
  it('stores the original bytes under their hash and records the picture', () => {
    const bytes = png(640, 480, 500)
    const out = importImageBytes(db, assets, bytes, 'holiday.png', 1234)
    expect(out.ok).toBe(true)
    if (!out.ok) return
    const id = sha(bytes)
    expect(out.info).toEqual({
      id,
      mime: 'image/png',
      width: 640,
      height: 480,
      byteSize: bytes.byteLength,
      name: 'holiday.png',
      missing: false
    })
    const file = assetFilePath(assets, id, 'png')
    expect(file).toContain(join(assets, id.slice(0, 2)))
    expect(Buffer.compare(readFileSync(file), Buffer.from(bytes))).toBe(0) // untouched
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toMatchObject({ kind: 'image', ext: 'png', created_at: 1234 })
    expect(AssetInfoSchema.safeParse(out.info).success).toBe(true)
  })

  it('identifies a picture by its content, whatever it is called', () => {
    const out = importImageBytes(db, assets, gif(10, 10), 'definitely-a-png.png')
    expect(out.ok && out.info.mime).toBe('image/gif')
    expect(filesUnder(assets)[0]).toMatch(/\.gif$/)
  })

  it('stores the same picture once, and keeps the first name', () => {
    const bytes = jpeg(100, 100)
    const a = importImageBytes(db, assets, bytes, 'first.jpg')
    const b = importImageBytes(db, assets, Uint8Array.from(bytes), 'second.jpg')
    expect(a.ok && b.ok && a.info.id === b.info.id).toBe(true)
    expect(b.ok && b.info.name).toBe('first.jpg')
    expect(rows()).toHaveLength(1)
    expect(filesUnder(assets)).toHaveLength(1)
  })

  it('stores different pictures separately', () => {
    importImageBytes(db, assets, png(10, 10, 1), 'a.png')
    importImageBytes(db, assets, png(10, 10, 2), 'b.png')
    expect(rows()).toHaveLength(2)
    expect(filesUnder(assets)).toHaveLength(2)
  })

  it('leaves no temporary file behind', () => {
    importImageBytes(db, assets, png(5, 5), 'a.png')
    expect(filesUnder(assets).some((f) => f.endsWith('.tmp'))).toBe(false)
  })

  it('refuses what is not a picture, and writes nothing', () => {
    for (const bad of [
      text('just a note'),
      new Uint8Array(0),
      Buffer.alloc(IMAGE_LIMITS.maxBytes + 1)
    ]) {
      expect(importImageBytes(db, assets, bad, 'x.png').ok).toBe(false)
    }
    expect(importImageBytes(db, assets, png(99999, 5), 'x.png')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('pixels')
    })
    expect(rows()).toHaveLength(0)
    expect(filesUnder(assets)).toHaveLength(0)
  })

  it('gives plain reasons', () => {
    expect(importImageBytes(db, assets, text('x'), 'x')).toEqual({
      ok: false,
      reason: 'This is not a PNG, JPEG, GIF or WebP picture.'
    })
    expect(importImageBytes(db, assets, new Uint8Array(0), 'x')).toEqual({
      ok: false,
      reason: 'This file is empty.'
    })
  })

  it('restores a picture whose file went missing', () => {
    const bytes = png(8, 8, 3)
    const first = importImageBytes(db, assets, bytes, 'a.png')
    if (!first.ok) throw new Error('import failed')
    rmSync(assetFilePath(assets, first.info.id, 'png'))
    expect(getAssetInfo(db, assets, first.info.id).missing).toBe(true)
    const again = importImageBytes(db, assets, bytes, 'a.png')
    expect(again.ok && again.info.missing).toBe(false)
    expect(rows()).toHaveLength(1)
  })
})

describe('cleanFileName', () => {
  it.each([
    ['C:\\Users\\me\\Pictures\\holiday.png', 'holiday.png'],
    ['/home/me/cat.jpg', 'cat.jpg'],
    ['..\\..\\evil.png', 'evil.png'],
    ['../../evil.png', 'evil.png'],
    ['  spaced.png  ', 'spaced.png'],
    ['bell\u0007.png', 'bell.png'],
    ['', null],
    ['folder/', null],
    ['   ', null]
  ])('%j → %j', (raw, expected) => expect(cleanFileName(raw)).toBe(expected))
  it('limits the length', () => {
    expect(cleanFileName('a'.repeat(500))).toHaveLength(IMAGE_LIMITS.maxNameLength)
  })
})

describe('importBytesResponse (drop and paste)', () => {
  it('reports a picture as imported', () => {
    const r = importBytesResponse(db, assets, 'pasted.png', png(4, 4))
    expect(AssetsImportResponseSchema.safeParse(r).success).toBe(true)
    expect(r).toMatchObject({ canceled: false, rejected: [] })
    expect(r.imported).toHaveLength(1)
  })
  it('reports a refusal by name, not as an error', () => {
    expect(importBytesResponse(db, assets, 'C:\\x\\notes.txt', text('hi'))).toEqual({
      imported: [],
      rejected: [{ name: 'notes.txt', reason: 'This is not a PNG, JPEG, GIF or WebP picture.' }],
      canceled: false
    })
  })
  it('names an unnamed picture', () => {
    expect(importBytesResponse(db, assets, '', text('hi')).rejected[0]?.name).toBe('Picture')
  })
  it('turns a disk failure into a plain refusal', () => {
    writeFileSync(assets, 'a file where the folder should be') // makes the folder impossible to create
    const r = importBytesResponse(db, assets, 'a.png', png(4, 4))
    expect(r.imported).toEqual([])
    expect(r.rejected[0]?.reason).toBe('MUSE could not save this picture.')
    expect(rows()).toHaveLength(0)
  })
})

describe('importFiles (the picker)', () => {
  const put = (name: string, bytes: Uint8Array) => {
    const p = join(dir, name)
    writeFileSync(p, bytes)
    return p
  }

  it('imports the good files and names the bad ones, never their folder', () => {
    const good = put('good.png', png(30, 20))
    const fake = put('fake.png', text('not really a png'))
    const folder = join(dir, 'a-folder.png')
    mkdirSync(folder)
    const missing = join(dir, 'gone.png')
    const r = importFiles(db, assets, [good, fake, folder, missing])
    expect(AssetsImportResponseSchema.safeParse(r).success).toBe(true)
    expect(r.imported.map((i) => i.name)).toEqual(['good.png'])
    expect(r.rejected).toEqual([
      { name: 'fake.png', reason: 'This is not a PNG, JPEG, GIF or WebP picture.' },
      { name: 'a-folder.png', reason: 'This is not a file.' },
      { name: 'gone.png', reason: 'MUSE could not read this file.' }
    ])
    expect(JSON.stringify(r)).not.toContain(dir)
  })

  it('refuses an over-size file from its size on disk, without reading it', () => {
    const big = join(dir, 'big.png')
    writeFileSync(big, png(10, 10))
    truncateSync(big, IMAGE_LIMITS.maxBytes + 1) // sparse: instant, and never read
    expect(importFiles(db, assets, [big]).rejected).toEqual([
      { name: 'big.png', reason: 'This picture is larger than 25 MB.' }
    ])
    expect(rows()).toHaveLength(0)
  })

  it('takes at most 20 at once and says so', () => {
    const paths = Array.from({ length: 22 }, (_v, i) => put(`p${i}.png`, png(10, 10, i + 1)))
    const r = importFiles(db, assets, paths)
    expect(r.imported).toHaveLength(20)
    expect(r.rejected.map((x) => x.name)).toEqual(['p20.png', 'p21.png'])
    expect(r.rejected[0]?.reason).toBe('Only 20 pictures can be added at once.')
  })
})

describe('getAssetInfo', () => {
  it('says NOT_FOUND for a picture MUSE does not know', () => {
    try {
      getAssetInfo(db, assets, 'f'.repeat(64))
      expect.unreachable()
    } catch (e) {
      expect((e as IpcException).code).toBe('NOT_FOUND')
    }
  })
  it('reports a row stored without a size', () => {
    db.prepare(
      `INSERT INTO assets (id, kind, mime, ext, byte_size, created_at) VALUES (?, 'image', 'image/png', 'png', 5, 1)`
    ).run('e'.repeat(64))
    const info = getAssetInfo(db, assets, 'e'.repeat(64))
    expect(info).toMatchObject({ width: null, height: null, missing: true, name: null })
    expect(AssetInfoSchema.safeParse(info).success).toBe(true)
  })
})
