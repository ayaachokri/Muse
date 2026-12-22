import { useEffect, useState } from 'react'
import type { RecoveryCopy, RecoveryPage as RecoveryPageItem } from '@shared/model/recovery'
import { Badge, Button, ButtonLink, Dialog, EmptyState, PageHeader } from '../../design-system'
import { formatWhen, plural } from '../backups/format'
import { NotebookArt } from '../notebooks/Art'
import styles from './RecoveryPage.module.css'

const BRIDGE_DOWN = 'Could not reach MUSE’s storage.'
const REASONS: Record<RecoveryCopy['reason'], string> = {
  interval: 'Automatic copy',
  manual: 'Kept before a repair',
  'pre-restore': 'Kept before a copy was put back',
  'theme-apply': 'Before a change of look',
  'pre-delete': 'Before the page was deleted'
}
const nameOf = (title: string): string => title || 'Untitled page'

/** Earlier states of a page that MUSE kept while you wrote. Putting one back is itself undoable. */
export function RecoveryPage() {
  const [pages, setPages] = useState<RecoveryPageItem[] | null>(null)
  const [chosen, setChosen] = useState<RecoveryPageItem | null>(null)
  const [copies, setCopies] = useState<RecoveryCopy[] | null>(null)
  const [asked, setAsked] = useState<RecoveryCopy | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let cancelled = false
    window.muse.recovery
      .pages()
      .catch(() => null)
      .then((r) => {
        if (cancelled) return
        if (r?.ok) setPages(r.data.pages)
        else setError(r ? r.error.message : BRIDGE_DOWN)
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const noteId = chosen?.noteId
  useEffect(() => {
    if (!noteId) return
    let cancelled = false
    window.muse.recovery
      .list({ noteId })
      .catch(() => null)
      .then((r) => {
        if (cancelled) return
        if (r?.ok) setCopies(r.data.copies)
        else setError(r ? r.error.message : BRIDGE_DOWN)
      })
    return () => {
      cancelled = true
    }
  }, [noteId, version])

  const choose = (page: RecoveryPageItem) => {
    setChosen(page)
    setCopies(null)
    setMessage(null)
    setError(null)
  }

  const putBack = async () => {
    if (!asked || !chosen) return
    setBusy(true)
    setError(null)
    const result = await window.muse.recovery
      .restore({ noteId: chosen.noteId, copyId: asked.id })
      .catch(() => null)
    if (result?.ok) {
      setMessage(
        `The copy from ${formatWhen(asked.createdAt)} is back on “${nameOf(asked.title)}”. What was there before is kept as a copy.`
      )
    } else setError(result ? result.error.message : BRIDGE_DOWN)
    setAsked(null)
    reload()
    setBusy(false)
  }

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Recovery"
        description="While you write, MUSE keeps earlier copies of each page. Put one back if you want to go back in time."
      />
      <p role="status" className={styles.message}>
        {message}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      {pages && pages.length === 0 && (
        <EmptyState
          art={<NotebookArt />}
          title="No recovery copies yet"
          text="MUSE keeps a copy of a page every so often as you write, so there is nothing here until a page has been edited for a while."
        />
      )}

      {pages && pages.length > 0 && (
        <div className={styles.layout}>
          <ul className={styles.list} aria-label="Pages with recovery copies">
            {pages.map((p) => (
              <li key={p.noteId} className={styles.item}>
                <button
                  type="button"
                  className={styles.pick}
                  aria-current={chosen?.noteId === p.noteId}
                  onClick={() => choose(p)}
                >
                  <p className={styles.name}>{nameOf(p.title)}</p>
                  <p className={styles.meta}>
                    {plural(p.copies, 'copy', 'copies')} · latest {formatWhen(p.latestAt)}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          <section aria-label="Copies of the chosen page">
            {!chosen && <p className={styles.meta}>Choose a page to see its copies.</p>}
            {chosen && (
              <>
                <h2 className={styles.heading}>{nameOf(chosen.title)}</h2>
                {copies && copies.length === 0 && <p className={styles.meta}>No copies.</p>}
                {copies?.map((c) => (
                  <div key={c.id} className={styles.copy}>
                    <div className={styles.copyText}>
                      <p className={styles.name}>{formatWhen(c.createdAt)}</p>
                      <p className={styles.meta}>
                        {REASONS[c.reason]} · {plural(c.wordCount, 'word')}
                        {c.objectCount > 0 && ` · ${plural(c.objectCount, 'object')}`}
                      </p>
                      <p className={styles.excerpt}>
                        {c.title && <strong>{c.title}. </strong>}
                        {c.excerpt || 'No text on this copy.'}
                      </p>
                    </div>
                    {c.damaged && <Badge tone="warning">Some objects repaired</Badge>}
                    <Button
                      size="sm"
                      disabled={busy}
                      aria-label={`Put back the copy from ${formatWhen(c.createdAt)}`}
                      onClick={() => setAsked(c)}
                    >
                      Put this copy back
                    </Button>
                  </div>
                ))}
                {message && (
                  <p>
                    <ButtonLink size="sm" to={`/notebooks/${chosen.noteId}`}>
                      Open the page
                    </ButtonLink>
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {asked && (
        <Dialog
          tag="Reversible"
          title="Put this copy back?"
          onClose={() => {
            if (!busy) setAsked(null)
          }}
          actions={
            <>
              <Button data-autofocus="" disabled={busy} onClick={() => setAsked(null)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void putBack()}>
                Put it back
              </Button>
            </>
          }
        >
          <p>
            The page will go back to how it was on {formatWhen(asked.createdAt)}. What it holds now
            is kept as a copy here, so you can undo this.
          </p>
        </Dialog>
      )}
    </>
  )
}
