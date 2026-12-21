import { useCallback, useEffect, useState } from 'react'
import type { NoteSummary, NotesListRequest } from '@shared/model/notes'

export type NoteListState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; notes: NoteSummary[] }

export interface NoteListApi {
  state: NoteListState
  /** A short message about the last favorite change that failed, if any. */
  problem: string | null
  reload: () => void
  toggleFavorite: (note: NoteSummary) => Promise<void>
  /** Resolves to null on success, or a message to show. */
  remove: (note: NoteSummary) => Promise<string | null>
}

const BRIDGE_DOWN = 'Could not reach MUSE’s storage.'

/** Loads the page list and keeps it in step with favorite and delete actions. */
export function useNoteList(favoritesOnly: boolean, filter: NotesListRequest = {}): NoteListApi {
  // As text, so a new object with the same choices does not reload the list.
  const query = JSON.stringify(favoritesOnly ? { ...filter, favoritesOnly: true } : filter)
  const [state, setState] = useState<NoteListState>({ status: 'loading' })
  const [nonce, setNonce] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.muse.notes
      .list(JSON.parse(query) as NotesListRequest)
      .then((r) => {
        if (cancelled) return
        setState(
          r.ok
            ? { status: 'ready', notes: r.data.notes }
            : { status: 'error', message: r.error.message }
        )
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', message: BRIDGE_DOWN })
      })
    return () => {
      cancelled = true
    }
  }, [query, nonce])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setNonce((n) => n + 1)
  }, [])

  const toggleFavorite = useCallback(
    async (note: NoteSummary) => {
      const next = !note.isFavorite
      setProblem(null)
      // Show the change at once; undo it if storage says no.
      setState((s) =>
        s.status !== 'ready'
          ? s
          : {
              status: 'ready',
              notes:
                favoritesOnly && !next
                  ? s.notes.filter((n) => n.id !== note.id)
                  : s.notes.map((n) => (n.id === note.id ? { ...n, isFavorite: next } : n))
            }
      )
      const result = await window.muse.notes
        .setFavorite({ id: note.id, value: next })
        .catch(() => null)
      if (result?.ok) return
      setProblem(result && !result.ok ? result.error.message : BRIDGE_DOWN)
      setNonce((n) => n + 1) // reload the truth
    },
    [favoritesOnly]
  )

  const remove = useCallback(async (note: NoteSummary): Promise<string | null> => {
    const result = await window.muse.notes.delete({ id: note.id }).catch(() => null)
    // "Not found" means it is already gone, which is what was asked for.
    if (result && (result.ok || result.error.code === 'NOT_FOUND')) {
      setState((s) =>
        s.status === 'ready'
          ? { status: 'ready', notes: s.notes.filter((n) => n.id !== note.id) }
          : s
      )
      return null
    }
    return result && !result.ok ? result.error.message : BRIDGE_DOWN
  }, [])

  return { state, problem, reload, toggleFavorite, remove }
}
