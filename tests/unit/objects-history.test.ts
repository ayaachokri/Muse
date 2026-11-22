import { describe, expect, it } from 'vitest'
import {
  MAX_HISTORY,
  MERGE_WINDOW,
  emptyHistory,
  record,
  redo,
  undo
} from '../../src/renderer/src/features/objects/objectsHistory'
import type { SceneObject } from '../../src/shared/model/objects'

const snap = (n: number) => [{ id: `obj-${n}` } as unknown as SceneObject]

describe('objects history', () => {
  it('starts empty and cannot go anywhere', () => {
    const h = emptyHistory()
    expect(undo(h, snap(0))).toBeNull()
    expect(redo(h, snap(0))).toBeNull()
  })

  it('undoes and redoes, handing back what was there', () => {
    let h = record(emptyHistory(), snap(1), null, 1000) // changed from 1 …
    const back = undo(h, snap(2)) // … to 2
    expect(back?.objects).toEqual(snap(1))
    h = back!.history
    const forward = redo(h, snap(1))
    expect(forward?.objects).toEqual(snap(2))
    expect(undo(forward!.history, snap(2))?.objects).toEqual(snap(1))
  })

  it('walks back through several steps in order', () => {
    let h = emptyHistory()
    h = record(h, snap(1), null, 0)
    h = record(h, snap(2), null, 10)
    h = record(h, snap(3), null, 20)
    const a = undo(h, snap(4))!
    expect(a.objects).toEqual(snap(3))
    const b = undo(a.history, a.objects)!
    expect(b.objects).toEqual(snap(2))
    const c = undo(b.history, b.objects)!
    expect(c.objects).toEqual(snap(1))
    expect(undo(c.history, c.objects)).toBeNull()
  })

  it('a new change clears what could have been redone', () => {
    let h = record(emptyHistory(), snap(1), null, 0)
    h = undo(h, snap(2))!.history
    expect(h.future).toHaveLength(1)
    h = record(h, snap(1), null, 50)
    expect(h.future).toHaveLength(0)
    expect(redo(h, snap(9))).toBeNull()
  })

  it('folds a run of the same kind into one step, but not a different kind or a slow one', () => {
    let h = record(emptyHistory(), snap(1), 'nudge', 1000)
    h = record(h, snap(2), 'nudge', 1100)
    h = record(h, snap(3), 'nudge', 1100 + MERGE_WINDOW - 1)
    expect(h.past).toEqual([snap(1)]) // all one step, undoing to the very first
    h = record(h, snap(4), 'type', 1200 + MERGE_WINDOW)
    expect(h.past).toHaveLength(2)
    h = record(h, snap(5), 'type', 1200 + MERGE_WINDOW * 3)
    expect(h.past).toHaveLength(3) // too long a pause
  })

  it('changes with no kind never fold together', () => {
    let h = record(emptyHistory(), snap(1), null, 0)
    h = record(h, snap(2), null, 1)
    expect(h.past).toHaveLength(2)
  })

  it('a change folded into a run still clears anything that could have been redone', () => {
    const odd = { past: [snap(1)], future: [snap(9)], lastKey: 'nudge', lastTime: 1000 }
    const h = record(odd, snap(2), 'nudge', 1100)
    expect(h.past).toEqual([snap(1)]) // folded, not a new step
    expect(h.future).toEqual([]) // but redo is gone
  })

  it('undo ends a run, so the next change starts a fresh step', () => {
    let h = record(emptyHistory(), snap(1), 'nudge', 0)
    h = undo(h, snap(2))!.history
    h = record(h, snap(1), 'nudge', 10)
    expect(h.past).toHaveLength(1)
  })

  it('keeps at most MAX_HISTORY steps, dropping the oldest', () => {
    let h = emptyHistory()
    for (let i = 0; i < MAX_HISTORY + 25; i++) h = record(h, snap(i), null, i)
    expect(h.past).toHaveLength(MAX_HISTORY)
    expect(h.past[0]).toEqual(snap(25))
  })

  it('never changes the lists it is given', () => {
    const before = snap(1)
    const frozen = Object.freeze([...before])
    const h = record(emptyHistory(), frozen, null, 0)
    expect(h.past[0]).toBe(frozen)
  })
})
