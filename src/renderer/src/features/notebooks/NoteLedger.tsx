import { Link } from 'react-router'
import { EXCERPT_LENGTH } from '@shared/model/noteDoc'
import type { NoteSummary } from '@shared/model/notes'
import { formatNoteDate, formatWordCount } from './formatNoteDate'
import styles from './NoteLedger.module.css'

/**
 * The index of pages, set like the contents of a printed book: title, a dotted leader, the date.
 * Not a grid of cards: a ledger reads top to bottom and shows many pages at once.
 */
export function NoteLedger({ notes }: { notes: NoteSummary[] }) {
  return (
    <ol className={styles.ledger}>
      {notes.map((n) => (
        <li key={n.id} className={styles.entry}>
          <Link to={`/notebooks/${n.id}`} className={styles.link}>
            <span className={styles.line}>
              <span className={`${styles.name} ${n.title ? '' : styles.untitled}`}>
                {n.title || 'Untitled page'}
              </span>
              <span className={styles.leader} aria-hidden="true" />
              <time className={styles.date} dateTime={new Date(n.updatedAt).toISOString()}>
                {formatNoteDate(n.updatedAt)}
              </time>
            </span>
            <span className={styles.excerpt}>
              {n.excerpt
                ? n.excerpt.length >= EXCERPT_LENGTH
                  ? `${n.excerpt}…`
                  : n.excerpt
                : 'Nothing written yet'}
            </span>
            <span className={styles.meta}>{formatWordCount(n.wordCount)}</span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
