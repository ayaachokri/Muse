import { describe, expect, it } from 'vitest'
import {
  initialSession,
  isDirty,
  sessionReducer,
  statusOf,
  type SessionAction,
  type SessionState
} from '../../src/renderer/src/features/editor/sessionReducer'

const run = (s: SessionState, ...actions: SessionAction[]) => actions.reduce(sessionReducer, s)
const fresh = () => initialSession(1, 1000)

describe('save state', () => {
  it('starts saved and clean', () => {
    const s = fresh()
    expect(statusOf(s)).toBe('saved')
    expect(isDirty(s)).toBe(false)
  })

  it('an edit makes the note dirty', () => {
    const s = run(fresh(), { type: 'edited' })
    expect(statusOf(s)).toBe('dirty')
    expect(isDirty(s)).toBe(true)
  })

  it('a successful save of the latest edit makes it clean and stores the new revision', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveStarted' })
    expect(statusOf(s)).toBe('saving')
    s = run(s, { type: 'saveSucceeded', seq: 1, revision: 2, savedAt: 2000 })
    expect(statusOf(s)).toBe('saved')
    expect(s).toMatchObject({ revision: 2, savedAt: 2000 })
  })

  it('typing during a save keeps the note dirty after the save returns', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveStarted' })
    const captured = s.editSeq // the save captured this
    s = run(s, { type: 'edited' }) // user kept typing
    s = run(s, { type: 'saveSucceeded', seq: captured, revision: 2, savedAt: 2000 })
    expect(isDirty(s)).toBe(true)
    expect(statusOf(s)).toBe('dirty')
    expect(s.revision).toBe(2) // the next save must use the new revision
  })

  it('an out-of-order, older save result never makes things look newer than they are', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'edited' })
    s = run(s, { type: 'saveSucceeded', seq: 2, revision: 3, savedAt: 3000 })
    s = run(s, { type: 'saveSucceeded', seq: 1, revision: 2, savedAt: 2000 })
    expect(s.savedSeq).toBe(2)
  })

  it('a failed save keeps the note dirty and reports the problem', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveStarted' })
    s = run(s, { type: 'saveFailed', code: 'INTERNAL', message: 'Disk full' })
    expect(statusOf(s)).toBe('error')
    expect(isDirty(s)).toBe(true)
    expect(s.error?.message).toBe('Disk full')
  })

  it('a conflict is reported as its own status', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveStarted' })
    s = run(s, { type: 'saveFailed', code: 'CONFLICT', message: 'changed' })
    expect(statusOf(s)).toBe('conflict')
  })

  it('starting a new save clears the previous error', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveFailed', code: 'INTERNAL', message: 'x' })
    s = run(s, { type: 'saveStarted' })
    expect(s.error).toBeNull()
    expect(statusOf(s)).toBe('saving')
  })

  it('adopting a fresh revision after a conflict lets the next save go through', () => {
    let s = run(fresh(), { type: 'edited' }, { type: 'saveFailed', code: 'CONFLICT', message: 'c' })
    s = run(s, { type: 'revisionAdopted', revision: 7 })
    expect(s.revision).toBe(7)
    expect(s.error).toBeNull()
    expect(isDirty(s)).toBe(true) // my edits are still unsaved
  })

  it('reloading the stored version discards pending edits cleanly', () => {
    let s = run(
      fresh(),
      { type: 'edited' },
      { type: 'edited' },
      { type: 'saveFailed', code: 'CONFLICT', message: 'c' }
    )
    s = run(s, { type: 'reloaded', revision: 5, savedAt: 5000 })
    expect(isDirty(s)).toBe(false)
    expect(statusOf(s)).toBe('saved')
    expect(s.revision).toBe(5)
  })

  it('discarding (the page was deleted) leaves nothing to save and clears any error', () => {
    let s = run(
      fresh(),
      { type: 'edited' },
      { type: 'edited' },
      { type: 'saveFailed', code: 'NOT_FOUND', message: 'gone' }
    )
    s = run(s, { type: 'discarded' })
    expect(isDirty(s)).toBe(false)
    expect(statusOf(s)).toBe('saved')
    expect(s.error).toBeNull()
    expect(s.saving).toBe(false)
  })
})
