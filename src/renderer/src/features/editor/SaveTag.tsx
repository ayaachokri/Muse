import { formatClock } from '../notebooks/formatNoteDate'
import type { SaveStatus } from './sessionReducer'
import styles from './SaveTag.module.css'

const TEXT: Record<SaveStatus, string> = {
  saved: 'Saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Not saved',
  conflict: 'Out of date'
}

/** A label-maker strip that always says, in words, whether the page is safely stored. */
export function SaveTag({ status, savedAt }: { status: SaveStatus; savedAt: number | null }) {
  return (
    <p className={`${styles.tag} ${styles[status]}`} role="status" aria-live="polite">
      <span>{TEXT[status]}</span>
      {status === 'saved' && savedAt !== null && (
        <time className={styles.time} dateTime={new Date(savedAt).toISOString()}>
          {formatClock(savedAt)}
        </time>
      )}
    </p>
  )
}
