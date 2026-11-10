import { useRef, type CSSProperties, type KeyboardEvent } from 'react'
import type { UserTheme } from '@shared/model/userTheme'
import { chipColors } from '../presets/chipColors'
import { RibbonIcon } from './icons'
import styles from './MyPresets.module.css'

export function MyPresets({
  themes,
  status,
  selectedId,
  favorites,
  onSelect
}: {
  themes: readonly UserTheme[]
  status: 'loading' | 'ready' | 'error'
  selectedId: string
  /** Ids that carry a ribbon. */
  favorites: ReadonlySet<string>
  onSelect: (id: string) => void
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const selected = themes.findIndex((t) => t.id === selectedId)

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const last = themes.length - 1
    const moves: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last
    }
    const next = moves[e.key]
    const target = next === undefined ? undefined : themes[next]
    if (!target) return
    e.preventDefault()
    onSelect(target.id)
    refs.current[next as number]?.focus()
  }

  return (
    <div className={styles.mine} role="group" aria-label="My presets">
      <span className={styles.cap}>My presets</span>
      {themes.length === 0 ? (
        <p className={styles.hint} role="status">
          {status === 'loading'
            ? 'Loading your presets…'
            : status === 'error'
              ? 'Your presets couldn’t be loaded.'
              : 'None yet. In Customize, “Save as preset…” keeps a look you made.'}
        </p>
      ) : (
        <div className={styles.tags}>
          {themes.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              className={styles.tag}
              aria-pressed={t.id === selectedId}
              tabIndex={i === (selected >= 0 ? selected : 0) ? 0 : -1}
              title={favorites.has(t.id) ? `${t.name} (favorite)` : t.name}
              onClick={() => onSelect(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span className={styles.chips} aria-hidden="true">
                {chipColors(t.id, themes).map((c, n) => (
                  <i key={n} style={{ background: c } as CSSProperties} />
                ))}
              </span>
              <span className={styles.name}>{t.name}</span>
              {favorites.has(t.id) && (
                <span className={styles.fav} aria-label="favorite" role="img">
                  <RibbonIcon filled />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
