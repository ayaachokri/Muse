import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import { createNote, getNote, saveNote } from '../../src/main/db/notes'
import { dispatch } from '../../src/main/ipc/dispatch'
import { Channels } from '../../src/shared/ipc/channels'
import type { IpcException } from '../../src/shared/ipc/result'
import { EMPTY_NOTE_DOC } from '../../src/shared/model/noteDoc'
import { OBJECT_LIMITS, type SceneObject } from '../../src/shared/model/objects'

const HASH = 'c'.repeat(64)
const para = (t: string) => ({
  type: 'doc' as const,
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
})
const box = { x: 10, y: 20, w: 100, h: 80, rotation: 0, locked: false, opacity: 1, style: {} }

const sticky = (t = 'hi'): SceneObject => ({
  id: randomUUID(),
  kind: 'sticky',
  layer: 'above',
  ...box,
  text: para(t)
})
const image = (assetId = HASH): SceneObject => ({
  id: randomUUID(),
  kind: 'image',
  layer: 'below',
  ...box,
  source: { type: 'asset', id: assetId },
  fit: 'cover',
  frame: 'none'
})

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

const addAsset = (id = HASH) =>
  db
    .prepare(
      `INSERT INTO assets (id, kind, mime, ext, byte_size, created_at)
       VALUES (?, 'image', 'image/png', 'png', 10, 1)`
    )
    .run(id)
const refs = (noteId: string) =>
  (
    db.prepare('SELECT asset_id FROM asset_refs WHERE note_id = ?').all(noteId) as {
      asset_id: string
    }[]
  ).map((r) => r.asset_id)

const save = (id: string, rev: number, objects?: SceneObject[]) =>
  saveNote(db, {
    id,
    expectedRevision: rev,
    title: 't',
    content: EMPTY_NOTE_DOC,
    ...(objects === undefined ? {} : { objects })
  })

describe('saving objects with a page', () => {
  it('a new page has none', () => {
    expect(createNote(db, 'x').objects).toEqual([])
  })

  it('stores them and returns them exactly, in order', () => {
    const n = createNote(db, 'x')
    const list = [sticky('one'), image(), sticky('three')]
    save(n.id, n.revision, list)
    expect(getNote(db, n.id).objects).toEqual(list)
  })

  it('leaves them alone when a save does not mention them', () => {
    const n = createNote(db, 'x')
    const list = [sticky()]
    save(n.id, 1, list)
    save(n.id, 2) // text-only save
    expect(getNote(db, n.id).objects).toEqual(list)
  })

  it('an empty list clears them', () => {
    const n = createNote(db, 'x')
    save(n.id, 1, [sticky()])
    save(n.id, 2, [])
    expect(getNote(db, n.id).objects).toEqual([])
  })

  it('a stale save changes nothing, objects included', () => {
    const n = createNote(db, 'x')
    const first = [sticky('kept')]
    save(n.id, 1, first)
    try {
      save(n.id, 1, [sticky('lost')])
      expect.unreachable()
    } catch (e) {
      expect((e as IpcException).code).toBe('CONFLICT')
    }
    expect(getNote(db, n.id).objects).toEqual(first)
  })

  it('refuses a page whose objects are too large, and keeps the old ones', () => {
    const n = createNote(db, 'x')
    const keep = [sticky('keep')]
    save(n.id, 1, keep)
    const huge = Array.from({ length: 100 }, () => sticky('x'.repeat(60_000)))
    try {
      save(n.id, 2, huge)
      expect.unreachable()
    } catch (e) {
      expect((e as IpcException).code).toBe('VALIDATION')
    }
    expect(getNote(db, n.id)).toMatchObject({ objects: keep, revision: 2 })
    expect(OBJECT_LIMITS.maxBytes).toBe(5 * 1024 * 1024)
  })

  it('survives damaged stored objects by opening with the valid ones', () => {
    const n = createNote(db, 'x')
    const good = sticky()
    db.prepare('UPDATE notes SET objects_json = ? WHERE id = ?').run(
      JSON.stringify([good, { kind: 'bogus' }]),
      n.id
    )
    expect(getNote(db, n.id).objects).toEqual([good])
    db.prepare('UPDATE notes SET objects_json = ? WHERE id = ?').run('garbage', n.id)
    expect(getNote(db, n.id).objects).toEqual([])
  })
})

describe('asset references', () => {
  it('records the imported files a page uses, once each', () => {
    addAsset()
    const n = createNote(db, 'x')
    save(n.id, 1, [image(), image()])
    expect(refs(n.id)).toEqual([HASH])
  })

  it('follows the objects: removing the image removes the reference', () => {
    addAsset()
    const n = createNote(db, 'x')
    save(n.id, 1, [image()])
    save(n.id, 2, [sticky()])
    expect(refs(n.id)).toEqual([])
  })

  it('a text-only save keeps the references', () => {
    addAsset()
    const n = createNote(db, 'x')
    save(n.id, 1, [image()])
    save(n.id, 2)
    expect(refs(n.id)).toEqual([HASH])
  })

  it('a file the store does not know does not block the save', () => {
    const n = createNote(db, 'x')
    const list = [image('d'.repeat(64))]
    save(n.id, 1, list)
    expect(getNote(db, n.id).objects).toEqual(list)
    expect(refs(n.id)).toEqual([])
  })

  it('bundled stickers need no asset', () => {
    const n = createNote(db, 'x')
    save(n.id, 1, [
      {
        id: randomUUID(),
        kind: 'sticker',
        layer: 'above',
        ...box,
        source: { type: 'builtin', id: 'star-1' },
        flipX: false
      }
    ])
    expect(refs(n.id)).toEqual([])
  })
})

describe('through the real IPC pipeline', () => {
  const ctx = { senderUrl: 'app://x', isTrusted: () => true }
  const result = {
    id: randomUUID(),
    revision: 2,
    updatedAt: 1,
    title: 't',
    excerpt: '',
    wordCount: 0
  }
  const req = (objects: unknown) => ({
    id: result.id,
    expectedRevision: 1,
    title: 't',
    content: EMPTY_NOTE_DOC,
    objects
  })
  const never = (() => {
    throw new Error('handler must not run')
  }) as never

  it('rejects an invalid object with a readable reason, before any handler runs', async () => {
    const r = await dispatch(Channels.notesSave, ctx, req([{ ...sticky(), x: 99999 }]), never)
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(JSON.stringify(r)).toContain('Object 1: position is out of range')
  })

  it('rejects CSS smuggled in through an object', async () => {
    const o = { ...sticky(), style: { fill: 'url(https://evil.example/x)' } }
    expect((await dispatch(Channels.notesSave, ctx, req([o]), never)).ok).toBe(false)
  })

  it('accepts valid objects', async () => {
    const r = await dispatch(Channels.notesSave, ctx, req([sticky()]), () => result)
    expect(r.ok).toBe(true)
  })

  it('a note read back passes the response schema, objects included', async () => {
    const n = createNote(db, 'x')
    save(n.id, 1, [sticky(), image()])
    const r = await dispatch(Channels.notesGet, ctx, { id: n.id }, () => getNote(db, n.id))
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.data as { objects: unknown[] }).objects).toHaveLength(2)
  })
})
