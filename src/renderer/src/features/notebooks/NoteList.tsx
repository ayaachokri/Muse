import { useState, type ReactNode } from 'react'
import type { NoteSummary } from '@shared/model/notes'
import { Button, EmptyState } from '../../design-system'
import { NotebookArt } from './Art'
import { ConfirmDelete } from './ConfirmDelete'
import { NoteLedger } from './NoteLedger'
import { OrganizeDialog } from './OrganizeDialog'
import { useLibrary } from './useLibrary'
import type { NoteListApi } from './useNoteList'

/** Loading, error, empty and filled states of a list of pages, plus the delete confirmation. */
export function NoteList({
  list,
  empty,
  onOrganized
}: {
  list: NoteListApi
  empty: ReactNode
  /** Folders or tags may have changed. */
  onOrganized?: () => void
}) {
  const [filing, setFiling] = useState<NoteSummary | null>(null)
  const { library, refresh } = useLibrary()
  const [pending, setPending] = useState<NoteSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    const message = await list.remove(pending)
    setBusy(false)
    if (message) setError(message)
    else setPending(null)
  }

  const { state } = list
  if (state.status === 'loading') {
    return (
      <p role="status" style={{ color: 'var(--ui-text-muted)' }}>
        Opening the shelf…
      </p>
    )
  }
  if (state.status === 'error') {
    return (
      <EmptyState
        art={<NotebookArt />}
        title="Your pages couldn’t be loaded"
        text={state.message}
        actions={<Button onClick={list.reload}>Try again</Button>}
      />
    )
  }
  if (state.notes.length === 0) return <>{empty}</>

  return (
    <>
      {list.problem && (
        <p role="alert" style={{ color: 'var(--ui-danger)', marginBottom: 'var(--ui-space-4)' }}>
          {list.problem}
        </p>
      )}
      <NoteLedger
        notes={state.notes}
        onToggleFavorite={(n) => void list.toggleFavorite(n)}
        onOrganize={(n) => {
          refresh()
          setFiling(n)
        }}
        onDelete={(n) => {
          setError(null)
          setPending(n)
        }}
      />
      {filing && (
        <OrganizeDialog
          note={filing}
          library={library}
          onClose={() => setFiling(null)}
          onDone={() => {
            setFiling(null)
            list.reload()
            onOrganized?.()
          }}
        />
      )}
      {pending && (
        <ConfirmDelete
          name={pending.title || 'Untitled page'}
          busy={busy}
          error={error}
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  )
}
