import { describe, expect, it } from 'vitest'
import { AUTOSAVE, autosaveDelay } from '../../src/renderer/src/features/editor/useAutosave'

describe('autosave timing', () => {
  it('waits for a pause in editing', () => {
    expect(autosaveDelay(1000, 1000)).toBe(AUTOSAVE.quietMs)
  })

  it('shortens the wait as the longest allowed delay approaches', () => {
    expect(autosaveDelay(AUTOSAVE.maxMs - 200, 0)).toBe(200)
  })

  it('saves at once when an edit has waited too long', () => {
    expect(autosaveDelay(AUTOSAVE.maxMs + 5000, 0)).toBe(0)
  })
})
