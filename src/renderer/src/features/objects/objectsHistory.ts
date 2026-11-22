import type { SceneObject } from '@shared/model/objects'

/**
 * Undo and redo for the objects on a page, kept apart from the text's own undo.
 *
 * Every entry is a whole list of objects as it was. Lists are never changed in place, so an
 * entry shares most of its objects with its neighbours and costs almost nothing to keep.
 */
type Snapshot = readonly SceneObject[]

export interface History {
  past: readonly Snapshot[]
  future: readonly Snapshot[]
  /** What the last recorded change was, so a run of the same kind can be folded into one step. */
  lastKey: string | null
  lastTime: number
}

export const MAX_HISTORY = 100
/** Changes of the same kind closer together than this (milliseconds) count as one step. */
export const MERGE_WINDOW = 800

export const emptyHistory = (): History => ({ past: [], future: [], lastKey: null, lastTime: 0 })

/**
 * Note that the objects are about to change from `before`. A change with a `key` that follows a
 * change with the same key within the merge window is folded into it, so ten arrow-key nudges or
 * a burst of typing undo as one step. Any new change clears what could have been redone.
 */
export function record(h: History, before: Snapshot, key: string | null, now: number): History {
  const merge = key !== null && key === h.lastKey && now - h.lastTime < MERGE_WINDOW
  if (merge) return { ...h, future: [], lastTime: now }
  const past = [...h.past, before]
  return {
    past: past.length > MAX_HISTORY ? past.slice(past.length - MAX_HISTORY) : past,
    future: [],
    lastKey: key,
    lastTime: now
  }
}

export interface Step {
  history: History
  objects: Snapshot
}

/** Go back one step. `current` is what is on the page now; it becomes the thing to redo. */
export function undo(h: History, current: Snapshot): Step | null {
  const previous = h.past[h.past.length - 1]
  if (!previous) return null
  return {
    objects: previous,
    history: {
      past: h.past.slice(0, -1),
      future: [...h.future, current],
      lastKey: null,
      lastTime: 0
    }
  }
}

export function redo(h: History, current: Snapshot): Step | null {
  const next = h.future[h.future.length - 1]
  if (!next) return null
  return {
    objects: next,
    history: {
      past: [...h.past, current],
      future: h.future.slice(0, -1),
      lastKey: null,
      lastTime: 0
    }
  }
}
