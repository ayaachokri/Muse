import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { findUnusedAssets, removeAssets } from '../../src/main/assets/cleanup'
import { assetFilePath } from '../../src/main/assets/paths'

const id = (c: string): string => c.repeat(64)

describe('unused picture cleanup', () => {
  it('keeps anything referred to anywhere, and anything recent', () => {
    const root = mkdtempSync(join(tmpdir(), 'muse-clean-'))
    const assets = join(root, 'assets')
    const db = openDatabase(join(root, 'muse.db'))
    const add = db.prepare(
      `INSERT INTO assets (id, kind, mime, ext, byte_size, created_at)
       VALUES (?, 'image', 'image/png', 'png', 10, ?)`
    )
    for (const c of ['a', 'b', 'c']) {
      add.run(id(c), 0)
      mkdirSync(dirname(assetFilePath(assets, id(c), 'png')), { recursive: true })
      writeFileSync(assetFilePath(assets, id(c), 'png'), 'x')
    }
    add.run(id('d'), Date.now()) // just added: not yet saved on a page
    db.prepare('INSERT INTO settings VALUES (?, ?, 0)').run('probe', JSON.stringify({ bg: id('a') }))
    db.prepare(
      `INSERT INTO themes (id, name, tokens_json, created_at, updated_at) VALUES ('t', 'T', ?, 0, 0)`
    ).run(JSON.stringify({ image: `muse-asset://${id('b')}` }))

    const unused = findUnusedAssets(db)
    expect(unused.map((a) => a.id)).toEqual([id('c')])
    removeAssets(db, assets, unused)
    expect(existsSync(assetFilePath(assets, id('c'), 'png'))).toBe(false)
    expect(existsSync(assetFilePath(assets, id('a'), 'png'))).toBe(true)
    expect(db.prepare('SELECT COUNT(*) AS n FROM assets').get()).toEqual({ n: 3 })
    db.close()
  })
})
