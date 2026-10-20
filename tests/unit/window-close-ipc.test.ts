import { describe, expect, it } from 'vitest'
import { Channels, Events } from '../../src/shared/ipc/channels'
import { contract } from '../../src/shared/ipc/contract'
import { dispatch } from '../../src/main/ipc/dispatch'

const ctx = { senderUrl: 'app://x', isTrusted: () => true }
const never = (() => {
  throw new Error('handler must not run for invalid requests')
}) as never
const run = (channel: keyof typeof contract, raw: unknown) =>
  dispatch(channel as never, ctx, raw, never)

describe('window close channels', () => {
  it('are in the contract; the push event is not (it is not request/response)', () => {
    expect(Object.keys(contract)).toContain(Channels.windowSetDirty)
    expect(Object.keys(contract)).toContain(Channels.windowCloseResponse)
    expect(Object.keys(contract)).not.toContain(Events.windowCloseRequested)
    expect(Object.values(Channels)).not.toContain(Events.windowCloseRequested)
  })

  it('setDirty accepts only a boolean', async () => {
    for (const bad of [
      {},
      { dirty: 'yes' },
      { dirty: 1 },
      { dirty: null },
      { dirty: true, x: 1 },
      undefined,
      'dirty'
    ]) {
      expect((await run(Channels.windowSetDirty, bad)).ok, JSON.stringify(bad)).toBe(false)
    }
    for (const dirty of [true, false]) {
      const r = await dispatch(Channels.windowSetDirty, ctx, { dirty }, () => ({
        acknowledged: true as const
      }))
      expect(r).toEqual({ ok: true, data: { acknowledged: true } })
    }
  })

  it('closeResponse accepts only the three known decisions', async () => {
    for (const bad of [
      {},
      { decision: 'maybe' },
      { decision: 'CLOSE' },
      { decision: 1 },
      { decision: 'close', x: 1 }
    ]) {
      expect((await run(Channels.windowCloseResponse, bad)).ok, JSON.stringify(bad)).toBe(false)
    }
    for (const decision of ['showing', 'close', 'cancel']) {
      const r = await dispatch(Channels.windowCloseResponse, ctx, { decision }, () => ({
        acknowledged: true as const
      }))
      expect(r.ok).toBe(true)
    }
  })

  it('refuse untrusted senders', async () => {
    const r = await dispatch(
      Channels.windowCloseResponse,
      { senderUrl: 'https://evil.example', isTrusted: () => false },
      { decision: 'close' },
      () => ({ acknowledged: true as const })
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
  })
})
