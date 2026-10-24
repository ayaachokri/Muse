import { describe, expect, it } from 'vitest'
import { Channels } from '../../src/shared/ipc/channels'
import { contract } from '../../src/shared/ipc/contract'
import { IpcException } from '../../src/shared/ipc/result'
import { dispatch } from '../../src/main/ipc/dispatch'

const ID = '3f2b8c4e-5a1d-4e6f-9b7a-1c2d3e4f5a6b'
const ctx = { senderUrl: 'app://x', isTrusted: () => true }
const doc = { type: 'doc', content: [{ type: 'paragraph' }] }

describe('channel list and contract agree', () => {
  it('every channel has a contract entry and vice versa', () => {
    expect(Object.values(Channels).sort()).toEqual(Object.keys(contract).sort())
  })
})

describe('notes request validation (through the real dispatch pipeline)', () => {
  const run = (channel: keyof typeof contract, raw: unknown) =>
    dispatch(channel as never, ctx, raw, (() => {
      throw new Error('handler must not run for invalid requests')
    }) as never)

  it('rejects ids that are not UUIDs', async () => {
    const r = await run(Channels.notesGet, { id: '../../etc/passwd' })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
  })

  it('rejects unexpected fields (strict objects)', async () => {
    expect((await run(Channels.notesGet, { id: ID, extra: 1 })).ok).toBe(false)
    expect((await run(Channels.notesList, { favoritesOnly: true, x: 1 })).ok).toBe(false)
  })

  it('rejects titles over 300 characters and multi-line titles', async () => {
    const base = { id: ID, expectedRevision: 1, content: doc }
    expect((await run(Channels.notesSave, { ...base, title: 'a'.repeat(301) })).ok).toBe(false)
    expect((await run(Channels.notesSave, { ...base, title: 'a\nb' })).ok).toBe(false)
    expect((await run(Channels.notesCreate, { title: 'a\r\nb' })).ok).toBe(false)
  })

  it('rejects a bad revision', async () => {
    const base = { id: ID, title: 't', content: doc }
    for (const expectedRevision of [0, -1, 1.5, '1', undefined]) {
      expect((await run(Channels.notesSave, { ...base, expectedRevision })).ok).toBe(false)
    }
  })

  it('rejects unsupported content with a readable reason', async () => {
    const r = await run(Channels.notesSave, {
      id: ID,
      expectedRevision: 1,
      title: 't',
      content: { type: 'doc', content: [{ type: 'table' }] }
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message).toContain('table')
  })

  it('rejects a save that has no content at all', async () => {
    const r = await run(Channels.notesSave, { id: ID, expectedRevision: 1, title: 't' })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
  })

  it('rejects javascript: links', async () => {
    const r = await run(Channels.notesSave, {
      id: ID,
      expectedRevision: 1,
      title: 't',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'x',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]
              }
            ]
          }
        ]
      }
    })
    expect(r.ok).toBe(false)
  })

  it('accepts a well-formed save request', async () => {
    const r = await dispatch(
      Channels.notesSave,
      ctx,
      { id: ID, expectedRevision: 3, title: 'Hi', content: doc },
      (req) => ({
        id: req.id,
        revision: 4,
        updatedAt: 1,
        title: req.title,
        excerpt: '',
        wordCount: 0
      })
    )
    expect(r).toEqual({
      ok: true,
      data: { id: ID, revision: 4, updatedAt: 1, title: 'Hi', excerpt: '', wordCount: 0 }
    })
  })

  it('accepts list requests with and without a filter', async () => {
    const handler = () => ({ notes: [] })
    expect(await dispatch(Channels.notesList, ctx, {}, handler)).toEqual({
      ok: true,
      data: { notes: [] }
    })
    expect((await dispatch(Channels.notesList, ctx, { favoritesOnly: true }, handler)).ok).toBe(
      true
    )
  })
})

describe('error mapping', () => {
  it('turns an IpcException into its own safe error', async () => {
    const r = await dispatch(Channels.notesGet, ctx, { id: ID }, () => {
      throw new IpcException('NOT_FOUND', 'That note no longer exists.')
    })
    expect(r).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'That note no longer exists.' }
    })
  })

  it('keeps CONFLICT distinguishable', async () => {
    const r = await dispatch(Channels.notesDelete, ctx, { id: ID }, () => {
      throw new IpcException('CONFLICT', 'changed elsewhere')
    })
    expect(r).toMatchObject({ ok: false, error: { code: 'CONFLICT' } })
  })

  it('still hides every other exception behind a generic message', async () => {
    const errors: unknown[] = []
    const r = await dispatch(
      Channels.notesGet,
      { ...ctx, onError: (_c, e) => errors.push(e) },
      { id: ID },
      () => {
        throw new Error('SQLITE_CORRUPT: secret path C:\\Users\\me\\muse.db')
      }
    )
    expect(r).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Internal error.' } })
    expect(errors).toHaveLength(1)
  })

  it('still refuses untrusted senders before anything else', async () => {
    const r = await dispatch(
      Channels.notesList,
      { senderUrl: 'https://evil.example', isTrusted: () => false },
      {},
      () => ({ notes: [] })
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
  })
})

describe('appearance (style) validation through the real dispatch pipeline', () => {
  const run = (raw: unknown) =>
    dispatch(Channels.notesSave, ctx, raw, (() => {
      throw new Error('handler must not run for invalid requests')
    }) as never)
  const base = { id: ID, expectedRevision: 1, title: 't', content: doc }

  it('accepts a request with a valid style, and one without', async () => {
    const handler = (req: { id: string; title: string }) => ({
      id: req.id,
      revision: 2,
      updatedAt: 1,
      title: req.title,
      excerpt: '',
      wordCount: 0
    })
    const withStyle = await dispatch(
      Channels.notesSave,
      ctx,
      { ...base, style: { themeId: 'cosmic-muse', overrides: { 'color.accent': '#a1b2c3' } } },
      handler
    )
    expect(withStyle.ok).toBe(true)
    expect((await dispatch(Channels.notesSave, ctx, base, handler)).ok).toBe(true)
  })

  it('refuses CSS smuggled through colours, lengths, fonts and enums', async () => {
    const attempts = [
      { 'color.accent': 'url(https://evil.example/x.png)' },
      { 'color.accent': '#fff; background: url(x)' },
      { 'font.h1.size': '8cqw; } body { display: none' },
      { 'font.body.family': "Fraunces'; } * { x: y" },
      { 'page.pattern': 'url(x)' },
      { 'object.sticky.shadow': '0 0 4px #000' },
      { 'not.a.token': '#fff' }
    ]
    for (const overrides of attempts) {
      const r = await run({ ...base, style: { themeId: 'cosmic-muse', overrides } })
      expect(r, JSON.stringify(overrides)).toMatchObject({
        ok: false,
        error: { code: 'VALIDATION' }
      })
    }
  })

  it('refuses malformed styles and unsafe theme ids', async () => {
    for (const style of [
      null,
      'forest',
      [],
      {},
      { themeId: 'x' },
      { themeId: '../x', overrides: {} },
      { themeId: 'forest', overrides: {}, css: 'a{}' }
    ]) {
      expect((await run({ ...base, style })).ok, JSON.stringify(style)).toBe(false)
    }
  })

  it('tells the person what is wrong, in words', async () => {
    const r = await run({
      ...base,
      style: { themeId: 'forest', overrides: { 'color.accent': 'red' } }
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message.toLowerCase()).toContain('hex')
  })
})
