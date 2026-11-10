import type { UserTheme } from '@shared/model/userTheme'
import { findUserTheme, resolveNoteTokens } from '../../themes/noteTheme'

/**
 * The three colours that tell an aesthetic or preset apart at a glance (its page, its accent,
 * its text), for the little striped swatches. Computed once per preset: the dock re-renders on
 * every keystroke, and re-resolving 100 presets each time was measurably slow. A saved preset
 * never changes once stored, so it is cached by id and the time it was last updated.
 */
const cache = new Map<string, readonly string[]>()

export function chipColors(themeId: string, themes: readonly UserTheme[]): readonly string[] {
  const saved = findUserTheme(themeId, themes)
  const key = saved ? `${saved.id}:${saved.updatedAt}` : themeId
  let colors = cache.get(key)
  if (!colors) {
    const t = resolveNoteTokens({ themeId, overrides: {} }, themes)
    colors = [t['color.page-bg'], t['color.accent'], t['color.text']].filter(
      (c): c is string => !!c
    )
    cache.set(key, colors)
  }
  return colors
}
