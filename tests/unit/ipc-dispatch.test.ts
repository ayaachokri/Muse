import { describe, expect, it, vi } from 'vitest'
import { dispatch, type DispatchContext } from '../../src/main/ipc/dispatch'
import { Channels } from '../../src/shared/ipc/channels'

const trusted: DispatchContext = { senderUrl: 'app://ok', isTrusted: () => true }
const info = {
  name: 'MUSE',
  version: '0.1.0',
  electron: '44',
  chrome: '1',
  node: '24',
  platform: 'win32',
  packaged: false
}

describe('dispatch', () => {
  it('returns ok data for a valid call', async () => {
    const r = await dispatch(Channels.appInfo, trusted, undefined, () => info)
    expect(r).toEqual({ ok: true, data: info })
  })

  it('rejects untrusted senders before touching the handler', async () => {
    const handler = vi.fn(() => info)
    const r = await dispatch(
      Channels.appInfo,
      { senderUrl: 'https://evil.example', isTrusted: () => false },
      undefined,
      handler
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects malformed payloads with VALIDATION and never runs the handler', async () => {
    const handler = vi.fn(() => info)
    const r = await dispatch(Channels.appInfo, trusted, { unexpected: true }, handler)
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(handler).not.toHaveBeenCalled()
  })

  it('hides exception details behind a generic INTERNAL error', async () => {
    const onError = vi.fn()
    const r = await dispatch(Channels.appInfo, { ...trusted, onError }, undefined, () => {
      throw new Error('secret path C:\\Users\\me\\muse.db')
    })
    expect(r).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Internal error.' } })
    expect(JSON.stringify(r)).not.toContain('secret')
    expect(onError).toHaveBeenCalledOnce()
  })

  it('rejects handler output that violates the response schema', async () => {
    const r = await dispatch(
      Channels.appInfo,
      trusted,
      undefined,
      // @ts-expect-error deliberately wrong shape
      () => ({ name: 'MUSE' })
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } })
  })
})
