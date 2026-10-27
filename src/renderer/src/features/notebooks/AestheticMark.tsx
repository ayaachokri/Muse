import type { CSSProperties } from 'react'
import { PLAIN_THEME_ID } from '@shared/model/noteStyle'
import { findAesthetic } from '../../themes/noteTheme'
import { resolveTokens } from '../../themes/resolve'
import styles from './AestheticMark.module.css'

const colorsOf = new Map<string, CSSProperties>()
function colorsFor(themeId: string): CSSProperties | null {
  const preset = findAesthetic(themeId)
  if (!preset) return null
  let cached = colorsOf.get(themeId)
  if (!cached) {
    const t = resolveTokens(preset.tokens)
    cached = {
      '--mark-bg': t['color.page-bg'],
      '--mark-a': t['color.accent'],
      '--mark-b': t['color.accent-2'],
      '--mark-ink': t['color.heading']
    } as CSSProperties
    colorsOf.set(themeId, cached)
  }
  return cached
}

/**
 * A miniature notebook spine in the aesthetic's own colours, with its name. Pages with no
 * aesthetic show nothing (plain paper is the default and needs no label).
 */
export function AestheticMark({ themeId, tweakCount }: { themeId: string; tweakCount: number }) {
  if (themeId === PLAIN_THEME_ID) {
    return tweakCount > 0 ? <span className={styles.label}>{tweaks(tweakCount)}</span> : null
  }
  const preset = findAesthetic(themeId)
  const colors = colorsFor(themeId)
  return (
    <span className={styles.wrap}>
      <span
        className={`${styles.spine} ${colors ? '' : styles.missing}`}
        style={colors ?? undefined}
        aria-hidden="true"
      />
      <span className={styles.label}>
        {preset ? preset.name : 'Aesthetic unavailable'}
        {tweakCount > 0 ? ` · ${tweaks(tweakCount)}` : ''}
      </span>
    </span>
  )
}

const tweaks = (n: number) => `${n} ${n === 1 ? 'tweak' : 'tweaks'}`
