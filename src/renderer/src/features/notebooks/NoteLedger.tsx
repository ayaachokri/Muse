import { Link } from 'react-router'
import { EXCERPT_LENGTH } from '@shared/model/noteDoc'
import type { NoteSummary } from '@shared/model/notes'
import { IconButton } from '../../design-system'
import { RibbonIcon, TearOutIcon } from '../editor/icons'
import { AestheticMark } from './AestheticMark'
import { formatNoteDate, formatWordCount } from './formatNoteDate'
import styles from './NoteLedger.module.css'

/**
 * The index of pages, set like the contents of a printed book: title, a dotted leader, the date.
 * Not a grid of cards: a ledger reads top to bottom and shows many pages at once.
 */
export function NoteLedger({
  notes,
  onToggleFavorite,
  onDelete,
  onOrganize
}: {
  notes: NoteSummary[]
  onToggleFavorite: (note: NoteSummary) => void
  onDelete: (note: NoteSummary) => void
  onOrganize: (note: NoteSummary) => void
}) {
  return (
    <ol className={styles.ledger}>
      {notes.map((n) => {
        const name = n.title || 'Untitled page'
        return (
          <li key={n.id} className={styles.entry}>
            <Link to={`/notebooks/${n.id}`} className={styles.link}>
              <span className={styles.line}>
                <span className={`${styles.name} ${n.title ? '' : styles.untitled}`}>{name}</span>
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
              <span className={styles.meta}>
                <AestheticMark themeId={n.themeId} tweakCount={n.tweakCount} />
                <span>{formatWordCount(n.wordCount)}</span>
                {n.isPinned && <span>Pinned</span>}
                {n.tags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </span>
            </Link>
            <div className={styles.actions}>
              <IconButton
                className={styles.act}
                label={`Organize “${name}”`}
                onClick={() => onOrganize(n)}
              >
                <span aria-hidden="true">⋯</span>
              </IconButton>
              <IconButton
                className={styles.act}
                label={
                  n.isFavorite ? `Remove “${name}” from favorites` : `Add “${name}” to favorites`
                }
                pressed={n.isFavorite}
                onClick={() => onToggleFavorite(n)}
              >
                <RibbonIcon filled={n.isFavorite} />
              </IconButton>
              <IconButton
                className={styles.act}
                tone="danger"
                label={`Delete “${name}”`}
                onClick={() => onDelete(n)}
              >
                <TearOutIcon />
              </IconButton>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
