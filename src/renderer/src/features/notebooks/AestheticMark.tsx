import type { CSSProperties } from 'react'
import { PLAIN_THEME_ID } from '@shared/model/noteStyle'
import type { UserTheme } from '@shared/model/userTheme'
import { findAesthetic, findUserTheme, resolveNoteTokens } from '../../themes/noteTheme'
import { usePresets } from '../presets/PresetsProvider'
import { resolveTokens } from '../../themes/resolve'
import styles from './AestheticMark.module.css'

const colorsOf = new Map<string, CSSProperties>()
function colorsFor(themeId: string, saved?: UserTheme): CSSProperties | null {
  const preset = findAesthetic(themeId)
  if (!preset && !saved) return null
  // a saved preset is keyed by when it last changed, so an edit would show up
  const key = saved ? `${saved.id}:${saved.updatedAt}` : themeId
  let cached = colorsOf.get(key)
  if (!cached) {
    const t = preset
      ? resolveTokens(preset.tokens)
      : resolveNoteTokens({ themeId, overrides: {} }, saved ? [saved] : [])
    cached = {
      '--mark-bg': t['color.page-bg'],
      '--mark-a': t['color.accent'],
      '--mark-b': t['color.accent-2'],
      '--mark-ink': t['color.heading']
    } as CSSProperties
    colorsOf.set(key, cached)
  }
  return cached
}

/**
 * A miniature notebook spine in the aesthetic's own colours, with its name. Pages with no
 * aesthetic show nothing (plain paper is the default and needs no label).
 */
export function AestheticMark({ themeId, tweakCount }: { themeId: string; tweakCount: number }) {
  const { themes } = usePresets()
  if (themeId === PLAIN_THEME_ID) {
    return tweakCount > 0 ? <span className={styles.label}>{tweaks(tweakCount)}</span> : null
  }
  const preset = findAesthetic(themeId)
  const saved = preset ? undefined : findUserTheme(themeId, themes)
  const colors = colorsFor(themeId, saved)
  return (
    <span className={styles.wrap}>
      <span
        className={`${styles.spine} ${colors ? '' : styles.missing}`}
        style={colors ?? undefined}
        aria-hidden="true"
      />
      <span className={styles.label}>
        {preset ? preset.name : saved ? saved.name : 'Aesthetic unavailable'}
        {tweakCount > 0 ? ` · ${tweaks(tweakCount)}` : ''}
      </span>
    </span>
  )
}

const tweaks = (n: number) => `${n} ${n === 1 ? 'tweak' : 'tweaks'}`
