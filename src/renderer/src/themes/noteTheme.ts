import type { NoteStyle } from '@shared/model/noteStyle'
import { PLAIN_THEME_ID, validateOverride } from '@shared/model/noteStyle'
import { FONT_CHOICES, getTokenDef, TOKEN_CATALOG } from '@shared/model/tokenCatalog'
import type { TokenMap } from '@shared/model/tokens'
import { isUserThemeId, type ThemeCreateRequest, type UserTheme } from '@shared/model/userTheme'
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
 * The person's saved presets ("My presets"), as listed by `themes:list`. Every function below
 * that needs to resolve a look takes them as an OPTIONAL last argument, so code that only knows
 * the built-in aesthetics keeps working exactly as before.
 */
export type UserThemes = readonly UserTheme[]

export function findUserTheme(themeId: string, userThemes: UserThemes = []): UserTheme | undefined {
  return isUserThemeId(themeId) ? userThemes.find((t) => t.id === themeId) : undefined
}

/** Only tokens the catalog knows: a stored value for a retired token is ignored, never rendered. */
const knownTokens = (tokens: Record<string, string>): TokenMap => {
  const known: TokenMap = {}
  for (const [path, value] of Object.entries(tokens)) {
    if (isKnownToken(path)) known[path] = value
  }
  return known
}

/**
 * The cascade for a real note: catalog defaults < the preset's tokens < the person's overrides.
 * The preset is a built-in aesthetic or one of the person's saved presets. An unknown theme id
 * (a preset that no longer exists) quietly falls back to the catalog defaults, so a note always
 * renders. Values for unknown tokens are ignored.
 */
export function resolveNoteTokens(
  style: NoteStyle,
  userThemes: UserThemes = []
): Record<string, string> {
  const builtIn = findAesthetic(style.themeId)
  const preset: TokenMap = builtIn
    ? builtIn.tokens
    : knownTokens(findUserTheme(style.themeId, userThemes)?.tokens ?? {})
  return resolveTokens(preset, knownTokens(style.overrides))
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
  | { kind: 'preset'; name: string; tweakCount: number; saved?: true }
  /** The preset this note used is gone; the page renders with catalog defaults. */
  | { kind: 'missing'; tweakCount: number }

/** A short, honest description of a note's look, for labels and the picker. */
export function describeNoteStyle(style: NoteStyle, userThemes: UserThemes = []): StyleDescription {
  const tweakCount = Object.keys(style.overrides).length
  if (style.themeId === PLAIN_THEME_ID) return { kind: 'plain', tweakCount }
  const preset = findAesthetic(style.themeId)
  if (preset) return { kind: 'preset', name: preset.name, tweakCount }
  const saved = findUserTheme(style.themeId, userThemes)
  return saved
    ? { kind: 'preset', name: saved.name, tweakCount, saved: true }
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

// ───────────────────────── saving and removing presets ─────────────────────────

/** A value in the form a saved preset can hold, or undefined when it cannot be stored. */
function storableValue(path: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  if (validateOverride(path, value) === null) return value
  // Two values the built-in aesthetics use that the strict rules spell differently. Both look
  // exactly the same on the page:
  //  · a bare `0` size is the same as `0cqw`;
  //  · a font stack with extra system fallbacks is stored as MUSE's bundled stack for that font
  //    (the bundled font is what renders; only a macOS-only fallback is left out).
  if (value === '0' && validateOverride(path, '0cqw') === null) return '0cqw'
  if (getTokenDef(path)?.spec.kind === 'font') {
    const family = firstFamily(value)
    const bundled = FONT_CHOICES.find((f) => firstFamily(f.stack) === family)
    if (bundled && validateOverride(path, bundled.stack) === null) return bundled.stack
  }
  return undefined
}

/**
 * Everything that makes a page look the way it does, as a self-contained set of values to keep
 * in a saved preset: the aesthetic's values with the page's own tweaks on top, for every
 * property the person can customize. Nothing is left to inherit from the aesthetic it started
 * from, so a preset keeps its look even if that aesthetic changes in a later version.
 *
 * One exception, on purpose: plain paper's three system-font defaults (Georgia, Segoe UI,
 * Consolas) are not on the bundled-font list a preset may hold, so they stay unset and keep
 * meaning "plain paper's system fonts". The page looks the same either way.
 */
export function snapshotTokens(
  style: NoteStyle,
  userThemes: UserThemes = []
): Record<string, string> {
  const resolved = resolveNoteTokens(style, userThemes)
  const out: Record<string, string> = {}
  for (const def of TOKEN_CATALOG) {
    if (def.spec.kind === 'readonly') continue
    const value = storableValue(def.path, resolved[def.path])
    if (value !== undefined) out[def.path] = value
  }
  return out
}

/** The `themes:create` request for "Save as preset…" on a page with this look. */
export function presetRequestFor(
  name: string,
  style: NoteStyle,
  userThemes: UserThemes = []
): ThemeCreateRequest {
  return {
    name,
    basedOn: style.themeId === PLAIN_THEME_ID ? null : style.themeId,
    tokens: snapshotTokens(style, userThemes)
  }
}

/**
 * What a page's style becomes when the saved preset it uses is deleted: plain paper underneath,
 * with the preset's values as the page's own tweaks (where the page already tweaked a property,
 * its own value wins). The page looks exactly as before. This is the same rule the main process
 * applies to every stored page in `deleteTheme`; the open editor applies it in memory too, so
 * what is on screen and what is stored never disagree. A style that doesn't use the preset is
 * returned untouched.
 */
export function detachPreset(style: NoteStyle, theme: UserTheme): NoteStyle {
  if (style.themeId !== theme.id) return style
  return { themeId: PLAIN_THEME_ID, overrides: { ...theme.tokens, ...style.overrides } }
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
  // A colour the person chose by hand always wins; otherwise it is derived so text stays readable.
  const link = tokens['color.link'] ?? ensureContrast(accent, bg, text, 4.5)
  return {
    '--muse-color-link': link,
    '--muse-color-marker': marker,
    '--muse-color-on-marker': onColor(marker),
    '--muse-color-code-bg': tokens['color.code-bg'] ?? mixHex(bg, text, 0.08),
    '--muse-color-selection': tokens['color.selection'] ?? mixHex(bg, marker, 0.35)
  }
}

export interface PageStyle {
  /** page.shadow and decor.checkbox pick one of a few CSS treatments. */
  shadow: string
  checkbox: string
  /** False for the plain page (no aesthetic, no tweaks): the Phase 3 look is kept as it is. */
  themed: boolean
  /** CSS custom properties for a React `style` prop. */
  vars: Record<string, string>
  pattern: string
  frame: string
  divider: string
}

/** Everything the editor needs to paint a page in a note's style. */
export function toPageStyle(style: NoteStyle, userThemes: UserThemes = []): PageStyle {
  const tokens = resolveNoteTokens(style, userThemes)
  const themed = style.themeId !== PLAIN_THEME_ID || Object.keys(style.overrides).length > 0
  return {
    themed,
    vars: themed ? { ...toPageCssVars(tokens), ...derivePageColors(tokens) } : {},
    shadow: tokens['page.shadow'] ?? 'soft',
    checkbox: tokens['decor.checkbox'] ?? 'square',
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

// ───────────────────────── starting a page from the gallery ─────────────────────────

/**
 * The style for a brand-new page started from the gallery: the chosen aesthetic plus whatever
 * "Mix it" tweaks are on screen. Every tweak is checked against the same rules a saved page
 * must meet. A size that is slightly out of range (the gallery scales heading sizes to suit the
 * chosen font, which can overshoot) is clamped into range rather than lost; anything else that
 * is not valid is dropped.
 */
export function styleForNewPage(
  themeId: string,
  tweaks: Record<string, string | undefined>
): NoteStyle {
  const overrides: Record<string, string> = {}
  for (const [path, raw] of Object.entries(tweaks)) {
    if (raw === undefined) continue
    let value = raw
    const spec = getTokenDef(path)?.spec
    if (spec?.kind === 'length' && validateOverride(path, value) !== null) {
      const n = parseFloat(value)
      if (value.endsWith('cqw') && Number.isFinite(n)) {
        value = `${Math.round(Math.min(spec.max, Math.max(spec.min, n)) * 100) / 100}cqw`
      }
    }
    if (validateOverride(path, value) === null) overrides[path] = value
  }
  return { themeId, overrides }
}
