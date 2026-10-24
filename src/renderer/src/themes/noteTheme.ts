import type { NoteStyle } from '@shared/model/noteStyle'
import { PLAIN_THEME_ID } from '@shared/model/noteStyle'
import type { TokenMap } from '@shared/model/tokens'
import { isKnownToken } from './catalog'
import { AESTHETICS } from './presets'
import { resolveTokens } from './resolve'
import { toCssVars } from './toCssVars'

/**
 * From a note's stored style to the CSS variables that paint its page.
 * Pure functions (no React, no DOM), so they are unit-tested and reused by every screen that
 * shows a page: the editor, the ledger marks, and later the preview and export.
 */

/** How many real pixels one catalog `cqw` becomes on a page (presets are tuned on a ~380px preview). */
export const PAGE_UNIT_PX = 4

export function findAesthetic(themeId: string) {
  return AESTHETICS.find((a) => a.id === themeId)
}

/**
 * The cascade for a real note: catalog defaults < the preset's tokens < the person's overrides.
 * An unknown theme id (a preset that no longer exists) quietly falls back to the catalog
 * defaults, so a note always renders. Overrides for unknown tokens are ignored.
 */
export function resolveNoteTokens(style: NoteStyle): Record<string, string> {
  const preset = findAesthetic(style.themeId)?.tokens ?? {}
  const overrides: TokenMap = {}
  for (const [path, value] of Object.entries(style.overrides)) {
    if (isKnownToken(path)) overrides[path] = value
  }
  return resolveTokens(preset, overrides)
}

const trim = (n: number): string => String(Math.round(n * 100) / 100)

/** '8cqw' → '32px'; also inside longer values such as shadows. Values without cqw pass through. */
export function cqwToPx(value: string, unit: number = PAGE_UNIT_PX): string {
  return value.replace(
    /(-?\d*\.?\d+)cqw/g,
    (_match, n: string) => `${trim(parseFloat(n) * unit)}px`
  )
}

/** The page's CSS custom properties (`--muse-*`), in real pixels, ready for a React `style` prop. */
export function toPageCssVars(tokens: Record<string, string>): Record<string, string> {
  const px: Record<string, string> = {}
  for (const [path, value] of Object.entries(tokens)) px[path] = cqwToPx(value)
  return toCssVars(px)
}

export type StyleDescription =
  | { kind: 'plain'; tweakCount: number }
  | { kind: 'preset'; name: string; tweakCount: number }
  /** The preset this note used is gone; the page renders with catalog defaults. */
  | { kind: 'missing'; tweakCount: number }

/** A short, honest description of a note's look, for labels and the picker. */
export function describeNoteStyle(style: NoteStyle): StyleDescription {
  const tweakCount = Object.keys(style.overrides).length
  if (style.themeId === PLAIN_THEME_ID) return { kind: 'plain', tweakCount }
  const preset = findAesthetic(style.themeId)
  return preset
    ? { kind: 'preset', name: preset.name, tweakCount }
    : { kind: 'missing', tweakCount }
}
