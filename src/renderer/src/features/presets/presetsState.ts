import { USER_THEME_NAME_MAX, type UserTheme } from '@shared/model/userTheme'
import type { NoteStyle } from '@shared/model/noteStyle'
import { describeNoteStyle } from '../../themes/noteTheme'

/** What the app knows about the person's presets. Pure helpers: the provider owns the React part. */
export interface PresetsData {
  /** Saved presets, newest first (the order `themes:list` returns them in). */
  themes: readonly UserTheme[]
  /** Built-in aesthetics the person has favorited (shown in Task 4's favorites UI). */
  favoriteBuiltIns: readonly string[]
}

export const NO_PRESETS: PresetsData = { themes: [], favoriteBuiltIns: [] }

/** A newly saved preset goes to the front. Saving the same id again replaces it. */
export const withTheme = (data: PresetsData, theme: UserTheme): PresetsData => ({
  ...data,
  themes: [theme, ...data.themes.filter((t) => t.id !== theme.id)]
})

export const withoutTheme = (data: PresetsData, id: string): PresetsData => ({
  ...data,
  themes: data.themes.filter((t) => t.id !== id)
})

const fits = (name: string): string => name.slice(0, USER_THEME_NAME_MAX).trim()

/**
 * A starting name for "Save as preset…": "My Forest Aesthetic" for a page in an aesthetic,
 * "My plain paper" for none, numbered ("… 2") if the person already has one of that name.
 * The person can change it; it only has to be a good first guess.
 */
export function suggestPresetName(style: NoteStyle, themes: readonly UserTheme[]): string {
  const d = describeNoteStyle(style, themes)
  const base =
    d.kind === 'preset' ? `My ${d.name}` : d.kind === 'plain' ? 'My plain paper' : 'My preset'
  const taken = new Set(themes.map((t) => t.name.trim().toLowerCase()))
  let candidate = fits(base)
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) {
    const suffix = ` ${n}`
    candidate = fits(base.slice(0, USER_THEME_NAME_MAX - suffix.length)) + suffix
  }
  return candidate
}

/** Whether an aesthetic (built-in slug or saved preset id) is one of the person's favorites. */
export function isFavoriteTheme(data: PresetsData, themeId: string): boolean {
  return (
    data.favoriteBuiltIns.includes(themeId) ||
    data.themes.some((t) => t.id === themeId && t.isFavorite)
  )
}

/** Every favorited id, built-in and saved, for marking spines and tags. */
export function favoriteIdSet(data: PresetsData): ReadonlySet<string> {
  return new Set([
    ...data.favoriteBuiltIns,
    ...data.themes.filter((t) => t.isFavorite).map((t) => t.id)
  ])
}

/**
 * Record a favorite change. A saved preset carries its own flag; a built-in aesthetic is kept in
 * a sorted list of slugs (the same shape `themes:list` returns). Idempotent.
 */
export function withFavorite(data: PresetsData, themeId: string, value: boolean): PresetsData {
  if (data.themes.some((t) => t.id === themeId)) {
    return {
      ...data,
      themes: data.themes.map((t) => (t.id === themeId ? { ...t, isFavorite: value } : t))
    }
  }
  const rest = data.favoriteBuiltIns.filter((id) => id !== themeId)
  return { ...data, favoriteBuiltIns: value ? [...rest, themeId].sort() : rest }
}

export interface FavoriteAesthetic {
  id: string
  name: string
  /** True for one of the person's own presets; false for a built-in aesthetic. */
  saved: boolean
}

/**
 * The favorites strip, in a steady order: built-in aesthetics in shelf order, then the person's
 * own presets (newest first). A favorited slug the app no longer ships is simply left out.
 */
export function favoriteAesthetics(
  data: PresetsData,
  catalog: readonly { id: string; name: string }[]
): FavoriteAesthetic[] {
  const builtIns = catalog
    .filter((a) => data.favoriteBuiltIns.includes(a.id))
    .map((a) => ({ id: a.id, name: a.name, saved: false }))
  const mine = data.themes
    .filter((t) => t.isFavorite)
    .map((t) => ({ id: t.id, name: t.name, saved: true }))
  return [...builtIns, ...mine]
}

/** "1 page uses it" / "3 pages use it" for the delete explanation. */
export function pagesUsing(notes: readonly { themeId: string }[], themeId: string): number {
  return notes.filter((n) => n.themeId === themeId).length
}
