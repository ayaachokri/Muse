import { useEffect, useState } from 'react'
import type { TrashedNote } from '@shared/model/trash'
import { Button, Dialog, EmptyState, PageHeader } from '../../design-system'
import { NotebookArt } from '../notebooks/Art'
import { formatNoteDate } from '../notebooks/formatNoteDate'
import styles from './TrashPage.module.css'

const BRIDGE_DOWN = 'Could not reach MUSE’s storage.'
const nameOf = (note: TrashedNote): string => note.title || 'Untitled page'

/** Deleted pages wait here until they are restored or removed for good. */
export function TrashPage() {
  const [notes, setNotes] = useState<TrashedNote[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The pages a permanent removal is being asked about: exactly the ones named on screen.
  const [doomed, setDoomed] = useState<TrashedNote[] | null>(null)
  const [busy, setBusy] = useState(false)

  // Bumped after every change, so the list always shows what is really stored.
  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)
  useEffect(() => {
    let cancelled = false
    window.muse.trash
      .list()
      .catch(() => null)
      .then((result) => {
        if (cancelled) return
        if (result?.ok) setNotes(result.data.notes)
        else setError(result ? result.error.message : BRIDGE_DOWN)
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const restore = async (note: TrashedNote) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    const result = await window.muse.trash.restore({ id: note.id }).catch(() => null)
    if (result?.ok) setMessage(`“${nameOf(note)}” is back in your notebook.`)
    else setError(result ? result.error.message : BRIDGE_DOWN)
    reload()
    setBusy(false)
  }

  const purge = async () => {
    if (!doomed) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const result = await window.muse.trash.purge({ ids: doomed.map((n) => n.id) }).catch(() => null)
    if (result?.ok) setMessage('Removed for good.')
    else setError(result ? result.error.message : BRIDGE_DOWN)
    setDoomed(null)
    reload()
    setBusy(false)
  }

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Trash"
        description="Deleted pages wait here, with everything on them, until you remove them."
        actions={
          notes && notes.length > 0 ? (
            <Button disabled={busy} onClick={() => setDoomed(notes)}>
              Empty Trash
            </Button>
          ) : undefined
        }
      />
      <p role="status" className={styles.message}>
        {message}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      {notes && notes.length === 0 && (
        <EmptyState
          art={<NotebookArt />}
          title="Nothing in the Trash"
          text="Pages you delete will be kept here until you decide what to do with them."
        />
      )}

      {notes && notes.length > 0 && (
        <ul className={styles.list}>
          {notes.map((note) => (
            <li key={note.id} className={styles.row}>
              <div className={styles.text}>
                <p className={styles.name}>{nameOf(note)}</p>
                <p className={styles.meta}>
                  Deleted {formatNoteDate(note.deletedAt)}
                  {note.excerpt && ` · ${note.excerpt}`}
                </p>
              </div>
              <Button
                size="sm"
                disabled={busy}
                aria-label={`Restore ${nameOf(note)}`}
                onClick={() => void restore(note)}
              >
                Restore
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={`Delete ${nameOf(note)} forever`}
                onClick={() => setDoomed([note])}
              >
                Delete forever
              </Button>
            </li>
          ))}
        </ul>
      )}

      {doomed && (
        <Dialog
          tag="Permanent"
          tone="danger"
          title={
            doomed.length === 1
              ? `Delete “${nameOf(doomed[0]!)}” forever?`
              : `Delete ${doomed.length} pages forever?`
          }
          onClose={() => {
            if (!busy) setDoomed(null)
          }}
          actions={
            <>
              <Button data-autofocus="" disabled={busy} onClick={() => setDoomed(null)}>
                Keep
              </Button>
              <Button
                variant="primary"
                className={styles.danger}
                disabled={busy}
                onClick={() => void purge()}
              >
                Delete forever
              </Button>
            </>
          }
        >
          <p>This cannot be undone from inside MUSE.</p>
        </Dialog>
      )}
    </>
  )
}
