import { useCallback } from 'react'
import { useLocation, useParams } from 'react-router'
import { ButtonLink, EmptyState } from '../../design-system'
import { useIpc } from '../../lib/useIpc'
import { NotebookArt } from '../notebooks/Art'
import { NoteEditor } from './NoteEditor'

/** Route: /notebooks/:noteId. Loads the page, then hands it to the editor. */
export function EditorPage() {
  const { noteId = '' } = useParams()
  const location = useLocation()
  const startFocused = (location.state as { fresh?: boolean } | null)?.fresh === true

  const load = useCallback(() => window.muse.notes.get({ id: noteId }), [noteId])
  const loaded = useIpc(load)

  // While the next page is loading, never show the previous one.
  const stale = loaded.state === 'done' && loaded.result.ok && loaded.result.data.id !== noteId
  if (loaded.state === 'loading' || stale) {
    return (
      <p role="status" style={{ color: 'var(--ui-text-muted)' }}>
        Opening the page…
      </p>
    )
  }

  if (!loaded.result.ok) {
    const missing = loaded.result.error.code === 'NOT_FOUND'
    return (
      <EmptyState
        art={<NotebookArt />}
        title={missing ? 'That page isn’t here' : 'This page couldn’t be opened'}
        text={
          missing
            ? 'It may have been deleted. The rest of your notebook is untouched.'
            : loaded.result.error.message
        }
        actions={
          <ButtonLink to="/notebooks" variant="primary">
            Back to notebooks
          </ButtonLink>
        }
      />
    )
  }

  return (
    <NoteEditor key={loaded.result.data.id} note={loaded.result.data} startFocused={startFocused} />
  )
}
