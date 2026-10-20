/**
 * Save bookkeeping for one open note, kept free of React and Electron so it can be unit-tested.
 *
 * Every edit increments `editSeq`. A save remembers the `editSeq` it captured; when it succeeds
 * the note counts as clean only if nothing was typed while the save was in flight.
 */

export interface SessionState {
  /** The revision the main process last confirmed. Sent back with every save. */
  revision: number
  editSeq: number
  /** The `editSeq` that is safely stored. */
  savedSeq: number
  saving: boolean
  savedAt: number | null
  error: { code: string; message: string } | null
}

export type SessionAction =
  | { type: 'edited' }
  | { type: 'saveStarted' }
  | { type: 'saveSucceeded'; seq: number; revision: number; savedAt: number }
  | { type: 'saveFailed'; code: string; message: string }
  | { type: 'revisionAdopted'; revision: number }
  | { type: 'reloaded'; revision: number; savedAt: number }
  /** The page is gone (deleted): nothing is left to save. */
  | { type: 'discarded' }

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict'

export function initialSession(revision: number, savedAt: number): SessionState {
  return { revision, editSeq: 0, savedSeq: 0, saving: false, savedAt, error: null }
}

export const isDirty = (s: SessionState): boolean => s.editSeq !== s.savedSeq

export function statusOf(s: SessionState): SaveStatus {
  if (s.error) return s.error.code === 'CONFLICT' ? 'conflict' : 'error'
  if (s.saving) return 'saving'
  return isDirty(s) ? 'dirty' : 'saved'
}

export function sessionReducer(s: SessionState, a: SessionAction): SessionState {
  switch (a.type) {
    case 'edited':
      return { ...s, editSeq: s.editSeq + 1 }
    case 'saveStarted':
      return { ...s, saving: true, error: null }
    case 'saveSucceeded':
      return {
        ...s,
        saving: false,
        error: null,
        revision: a.revision,
        savedSeq: Math.max(s.savedSeq, a.seq),
        savedAt: a.savedAt
      }
    case 'saveFailed':
      return { ...s, saving: false, error: { code: a.code, message: a.message } }
    case 'revisionAdopted':
      return { ...s, revision: a.revision, error: null }
    case 'discarded':
      return { ...s, savedSeq: s.editSeq, saving: false, error: null }
    case 'reloaded':
      // The stored version replaced what was on screen: nothing is pending any more.
      return {
        ...s,
        revision: a.revision,
        savedAt: a.savedAt,
        editSeq: s.editSeq + 1,
        savedSeq: s.editSeq + 1,
        saving: false,
        error: null
      }
  }
}
