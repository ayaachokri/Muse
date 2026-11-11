import { describe, expect, it } from 'vitest'
import { Channels } from '../../src/shared/ipc/channels'
import { dispatch } from '../../src/main/ipc/dispatch'
import { IMAGE_LIMITS } from '../../src/shared/model/assets'
import { png } from './helpers-images'

const ctx = { senderUrl: 'app://x', isTrusted: () => true }
const never = (() => {
  throw new Error('handler must not run for invalid requests')
}) as never
const run = (channel: (typeof Channels)[keyof typeof Channels], raw: unknown) =>
  dispatch(channel as never, ctx, raw, never)

describe('assets:importBytes validation (real dispatch pipeline)', () => {
  const bytes = png(4, 4)
  it.each([
    ['bytes as text', { name: 'a.png', bytes: 'iVBORw0KGgo=' }],
    ['bytes as a plain array', { name: 'a.png', bytes: [1, 2, 3] }],
    ['no bytes', { name: 'a.png' }],
    ['a file path in the request', { name: 'a.png', bytes, path: 'C:\\Windows\\win.ini' }],
    ['a path instead of bytes', { name: 'a.png', bytes: 'C:\\Windows\\win.ini' }],
    ['a name that is not text', { name: 5, bytes }],
    ['an absurdly long name', { name: 'a'.repeat(1001), bytes }],
    ['bytes over 25 MB', { name: 'a.png', bytes: new Uint8Array(IMAGE_LIMITS.maxBytes + 1) }]
  ])('rejects %s', async (_n, raw) => {
    expect(await run(Channels.assetsImportBytes, raw)).toMatchObject({
      ok: false,
      error: { code: 'VALIDATION' }
    })
  })

  it('says so in words when a picture is too large', async () => {
    const r = await run(Channels.assetsImportBytes, {
      name: 'a.png',
      bytes: new Uint8Array(IMAGE_LIMITS.maxBytes + 1)
    })
    expect(JSON.stringify(r)).toContain('larger than 25 MB')
  })

  it('accepts bytes, including a Node Buffer', async () => {
    const response = { imported: [], rejected: [], canceled: false }
    for (const b of [bytes, Buffer.from(bytes)]) {
      const r = await dispatch(
        Channels.assetsImportBytes,
        ctx,
        { name: 'a.png', bytes: b },
        () => response
      )
      expect(r.ok).toBe(true)
    }
  })
})

describe('assets:getInfo and assets:importFromDialog validation', () => {
  it('only accepts a hash for getInfo', async () => {
    for (const id of ['../../etc/passwd', 'abc', 'G'.repeat(64), '', 5]) {
      expect((await run(Channels.assetsGetInfo, { id })).ok).toBe(false)
    }
    expect((await run(Channels.assetsGetInfo, { id: 'a'.repeat(64), extra: 1 })).ok).toBe(false)
  })

  it('takes no input at all for the picker: the page cannot steer it', async () => {
    expect((await run(Channels.assetsImportFromDialog, { path: 'C:\\' })).ok).toBe(false)
    expect((await run(Channels.assetsImportFromDialog, {})).ok).toBe(false)
  })

  it('refuses a response that does not match its schema', async () => {
    const r = await dispatch(Channels.assetsGetInfo, ctx, { id: 'a'.repeat(64) }, (() => ({
      id: 'a'.repeat(64),
      width: 'wide'
    })) as never)
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } })
  })
})
