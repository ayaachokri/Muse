import { describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/db/connection'
import { getSetting, setSetting } from '../../src/main/db/settings'
import { dispatch, type DispatchContext } from '../../src/main/ipc/dispatch'
import { Channels } from '../../src/shared/ipc/channels'

const ctx: DispatchContext = { senderUrl: 'app://ok', isTrusted: () => true }

describe('settings repository', () => {
  it('returns null for an unset key, then stores and updates a value', () => {
    const db = openDatabase(':memory:')
    expect(getSetting(db, 'app.theme')).toBeNull()
    setSetting(db, 'app.theme', 'ink')
    expect(getSetting(db, 'app.theme')).toBe('ink')
    setSetting(db, 'app.theme', 'paper')
    expect(getSetting(db, 'app.theme')).toBe('paper')
    expect(db.prepare('SELECT count(*) AS n FROM settings').get()).toEqual({ n: 1 })
  })

  it('treats corrupted stored JSON as unset instead of crashing', () => {
    const db = openDatabase(':memory:')
    db.prepare(
      `INSERT INTO settings (key, value_json, updated_at) VALUES ('app.theme', '{oops', 0)`
    ).run()
    expect(getSetting(db, 'app.theme')).toBeNull()
  })
})

describe('settings IPC validation', () => {
  it('accepts a valid write', async () => {
    const r = await dispatch(
      Channels.settingsSet,
      ctx,
      { key: 'app.theme', value: 'ink' },
      (w) => ({
        key: w.key,
        value: w.value
      })
    )
    expect(r).toEqual({ ok: true, data: { key: 'app.theme', value: 'ink' } })
  })

  it.each([
    ['unknown key', { key: 'app.hack', value: 'ink' }],
    ['invalid theme value', { key: 'app.theme', value: 'neon' }],
    ['non-string value', { key: 'app.theme', value: { x: 1 } }],
    ['missing value', { key: 'app.theme' }],
    ['an unexpected extra field', { key: 'app.theme', value: 'ink', admin: true }],
    ['not an object', 'app.theme']
  ])('rejects %s before the handler runs', async (_n, payload) => {
    let ran = false
    const r = await dispatch(Channels.settingsSet, ctx, payload, (w) => {
      ran = true
      return { key: w.key, value: w.value }
    })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(ran).toBe(false)
  })

  it('rejects reading an unknown key', async () => {
    const r = await dispatch(Channels.settingsGet, ctx, { key: 'nope' }, ({ key }) => ({
      key,
      value: null
    }))
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
  })
})
