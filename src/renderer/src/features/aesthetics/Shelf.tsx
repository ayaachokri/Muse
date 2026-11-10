import { useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { fontFactor } from '../../themes/fonts'
import { resolveTokens } from '../../themes/resolve'
import { toCssVars } from '../../themes/toCssVars'
import type { AestheticPreset } from '../../themes/types'
import styles from './Shelf.module.css'

export const tabId = (id: string) => `spine-${id}`
export const panelId = 'studio-panel'

/** Deterministic variety so the shelf looks lived-in, not machine-stamped. */
const heights = [226, 204, 218, 196, 232, 208, 222, 200]

export function Shelf({
  items,
  selectedId,
  plannedCount,
  onSelect,
  favorites,
  compact = false
}: {
  items: readonly AestheticPreset[]
  /** An id that is not in `items` (or '') means nothing is selected; the first spine stays reachable by keyboard. */
  selectedId: string
  plannedCount: number
  onSelect: (id: string) => void
  /** Ids with a ribbon hanging from the spine. */
  favorites?: ReadonlySet<string>
  /** A smaller shelf that fits a page-width panel (used when choosing a note's aesthetic). */
  compact?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const hasSelection = items.some((a) => a.id === selectedId)

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const last = items.length - 1
    const moves: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last
    }
    const next = moves[e.key]
    if (next === undefined) return
    e.preventDefault()
    const target = items[next]
    if (target) {
      onSelect(target.id)
      refs.current[next]?.focus()
    }
  }

  return (
    <div className={styles.wrap} data-size={compact ? 'compact' : undefined}>
      <div className={styles.shelf} role="tablist" aria-label="Aesthetics shelf">
        {items.map((a, i) => {
          const t = resolveTokens(a.tokens)
          const selected = a.id === selectedId
          const favorite = favorites?.has(a.id) ?? false
          const size = Math.round(15 * fontFactor(t['font.h1.family'] ?? ''))
          const style = {
            ...toCssVars(t),
            height: Math.round((heights[i % heights.length] ?? 210) * (compact ? 0.6 : 1)),
            '--spine-size': `${Math.max(9, Math.round(size * (compact ? 0.82 : 1)))}px`
          } as CSSProperties
          return (
            <button
              key={a.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="tab"
              id={tabId(a.id)}
              aria-selected={selected}
              aria-controls={panelId}
              aria-label={favorite ? `${a.name}, favorite` : a.name}
              tabIndex={selected || (!hasSelection && i === 0) ? 0 : -1}
              className={styles.spine}
              style={style}
              onClick={() => onSelect(a.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span className={styles.no} aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className={styles.title} aria-hidden="true">
                {a.spineLabel}
              </span>
              <span className={styles.crest} aria-hidden="true" />
              {favorite && <span className={styles.ribbon} aria-hidden="true" />}
            </button>
          )
        })}
        {plannedCount > items.length && (
          <div className={styles.endcap}>
            <span>{plannedCount - items.length} more on the way</span>
          </div>
        )}
      </div>
      <div className={styles.plank} aria-hidden="true" />
    </div>
  )
}
