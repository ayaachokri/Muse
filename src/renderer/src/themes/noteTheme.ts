import type { NoteStyle } from '@shared/model/noteStyle'
import { PLAIN_THEME_ID } from '@shared/model/noteStyle'
import type { TokenMap } from '@shared/model/tokens'
import { isKnownToken } from './catalog'
import { contrastRatio } from './contrast'
import { AESTHETICS } from './presets'
import { resolveTokens } from './resolve'
import { firstFamily, toCssVars } from './toCssVars'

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

// ───────────────────────── changing a note's aesthetic ─────────────────────────

/**
 * The rule for choosing an aesthetic on a note that may already have tweaks:
 *   keepTweaks = true  → only the preset changes; the person's overrides stay (their font, their
 *                        highlight colour… follow them onto the new aesthetic).
 *   keepTweaks = false → "start fresh": the overrides are cleared, so the note looks exactly
 *                        like the preset.
 * Either way the content is never touched, and nothing is applied until the person says so.
 */
export function applyAesthetic(style: NoteStyle, themeId: string, keepTweaks: boolean): NoteStyle {
  return { themeId, overrides: keepTweaks ? { ...style.overrides } : {} }
}

/** Drop every tweak, keeping the preset: "reset to the preset's defaults". */
export function resetTweaks(style: NoteStyle): NoteStyle {
  return { themeId: style.themeId, overrides: {} }
}

export const sameStyle = (a: NoteStyle, b: NoteStyle): boolean => {
  if (a.themeId !== b.themeId) return false
  const ak = Object.keys(a.overrides)
  const bk = Object.keys(b.overrides)
  return ak.length === bk.length && ak.every((k) => a.overrides[k] === b.overrides[k])
}

// ───────────────────────── colours a real page needs ─────────────────────────

const parseHex = (hex: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1] as string
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

/** Blend two hex colours: t = 0 gives `a`, t = 1 gives `b`. Non-hex input returns `a`. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a)
  const pb = parseHex(b)
  if (!pa || !pb) return a
  const mixed = pa.map((v, i) => Math.round(v + ((pb[i] as number) - v) * t))
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Nudge `fg` toward `toward` only as far as needed for `min`:1 contrast against `bg`.
 * A colour that already passes is returned unchanged. Used so an accent that looks lovely as a
 * decoration (pastel pink on pale pink) never becomes unreadable link text.
 */
export function ensureContrast(fg: string, bg: string, toward: string, min: number): string {
  if (!parseHex(fg) || !parseHex(bg) || !parseHex(toward)) return fg
  if (contrastRatio(fg, bg) >= min) return fg
  for (let i = 1; i <= 20; i++) {
    const c = mixHex(fg, toward, i / 20)
    if (contrastRatio(c, bg) >= min) return c
  }
  return toward
}

/** Pure black or white, whichever reads better on `bg` (always at least 4.58:1 on any colour). */
const onColor = (bg: string): string =>
  !parseHex(bg) || contrastRatio('#ffffff', bg) >= contrastRatio('#000000', bg)
    ? '#ffffff'
    : '#000000'

/** Page colours derived from the tokens so text stays readable whatever the aesthetic. */
export function derivePageColors(tokens: Record<string, string>): Record<string, string> {
  const bg = tokens['color.page-bg'] ?? '#ffffff'
  const text = tokens['color.text'] ?? '#000000'
  const accent = tokens['color.accent'] ?? text
  const marker = ensureContrast(accent, bg, text, 3)
  return {
    '--muse-color-link': ensureContrast(accent, bg, text, 4.5),
    '--muse-color-marker': marker,
    '--muse-color-on-marker': onColor(marker),
    '--muse-color-code-bg': mixHex(bg, text, 0.08)
  }
}

export interface PageStyle {
  /** False for the plain page (no aesthetic, no tweaks): the Phase 3 look is kept as it is. */
  themed: boolean
  /** CSS custom properties for a React `style` prop. */
  vars: Record<string, string>
  pattern: string
  frame: string
  divider: string
}

/** Everything the editor needs to paint a page in a note's style. */
export function toPageStyle(style: NoteStyle): PageStyle {
  const tokens = resolveNoteTokens(style)
  const themed = style.themeId !== PLAIN_THEME_ID || Object.keys(style.overrides).length > 0
  return {
    themed,
    vars: themed ? { ...toPageCssVars(tokens), ...derivePageColors(tokens) } : {},
    pattern: tokens['page.pattern'] ?? 'none',
    frame: tokens['decor.frame'] ?? 'none',
    divider: tokens['decor.divider'] ?? 'thin'
  }
}

// ───────────────────────── what an aesthetic gives a real page ─────────────────────────

const PATTERN_NAMES: Record<string, string> = {
  'paper-noise': 'paper grain',
  grid: 'grid',
  dots: 'dot pattern',
  lines: 'ruled lines',
  graph: 'graph paper',
  dither: 'dither pattern',
  blobs: 'soft shapes',
  starfield: 'starfield'
}
const FRAME_NAMES: Record<string, string> = {
  hairline: 'hairline frame',
  double: 'double frame',
  dashed: 'dashed frame',
  pixel: 'pixel frame'
}
const DIVIDER_NAMES: Record<string, string> = {
  thin: 'thin rule',
  dashed: 'dashed rule',
  mono: 'mono rule',
  ornament: 'ornament rule',
  brush: 'brush rule',
  pixel: 'pixel rule'
}

/**
 * What a REAL page gets from these tokens, in words: its fonts, pattern, frame, divider and bullet.
 * (The gallery's bespoke specimen illustrations are not part of a page, so they are not listed.)
 */
export function describeMaterials(tokens: Record<string, string>): string[] {
  const out: string[] = []
  const h1 = tokens['font.h1.family']
  const body = tokens['font.body.family']
  if (h1) out.push(`${firstFamily(h1)} headings`)
  if (body) out.push(`${firstFamily(body)} text`)
  const pattern = PATTERN_NAMES[tokens['page.pattern'] ?? '']
  if (pattern) out.push(pattern)
  const frame = FRAME_NAMES[tokens['decor.frame'] ?? '']
  if (frame) out.push(frame)
  const divider = DIVIDER_NAMES[tokens['decor.divider'] ?? '']
  if (divider) out.push(divider)
  const bullet = (tokens['decor.bullet'] ?? '').replace(/^"|"$/g, '')
  if (bullet) out.push(`${bullet} bullets`)
  return out
}
