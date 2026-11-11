import { z } from 'zod'
import { FONT_STACKS, getTokenDef } from './tokenCatalog'

/**
 * A note's appearance: a preset plus the person's own changes to it.
 *
 *   { themeId: 'cosmic-muse', overrides: { 'font.body.family': "'Spectral', Georgia, serif" } }
 *
 * `overrides` is sparse: a key is present only when the person changed that property, so
 * "reset this property" is simply deleting its key. Stored in `notes.style_json`, separate from
 * the note's content.
 *
 * Nothing here is free-form CSS. Every override must be a catalog token whose value passes
 * that token's spec: a hex colour, a number inside its range, or an exact name from an
 * allow-list (fonts, patterns, frames…). There is no way to smuggle a rule or a url() in.
 */

/** The look of a page with no aesthetic chosen: MUSE's plain bindery paper. */
export const PLAIN_THEME_ID = 'muse.plain@1'

export interface NoteStyle {
  themeId: string
  overrides: Record<string, string>
}

export const DEFAULT_NOTE_STYLE: NoteStyle = { themeId: PLAIN_THEME_ID, overrides: {} }

/** Built-in presets use slugs ('cosmic-muse'); the plain page and user presets use ids like these. */
const THEME_ID = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,99}$/
export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const CQW_LENGTH = /^(\d{1,3}(?:\.\d{1,3})?)cqw$/
const EM_LENGTH = /^(-?\d{1,2}(?:\.\d{1,3})?)em$/
const PLAIN_NUMBER = /^\d{1,4}(?:\.\d{1,3})?$/

export const MAX_STYLE_BYTES = 64 * 1024

export const isValidThemeId = (id: unknown): id is string =>
  typeof id === 'string' && THEME_ID.test(id)

const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** Why `value` is not acceptable for the token at `path`, or null when it is. Never throws. */
export function validateOverride(path: string, value: unknown): string | null {
  const def = getTokenDef(path)
  if (!def) return `"${path}" is not a customizable setting`
  if (typeof value !== 'string') return `${def.label}: value must be text`
  if (value.length === 0 || value.length > 200) return `${def.label}: value has an invalid length`

  const spec = def.spec
  switch (spec.kind) {
    case 'readonly':
      return `${def.label} cannot be customized yet`
    case 'color':
      return HEX_COLOR.test(value) ? null : `${def.label}: use a hex colour such as #a1b2c3`
    case 'length': {
      const m = (spec.unit === 'em' ? EM_LENGTH : CQW_LENGTH).exec(value)
      const n = m ? parseFloat(m[1] as string) : NaN
      if (!m || !Number.isFinite(n)) return `${def.label}: not a valid size`
      return n >= spec.min && n <= spec.max ? null : `${def.label}: out of range`
    }
    case 'number': {
      const n = PLAIN_NUMBER.test(value) ? parseFloat(value) : NaN
      if (!Number.isFinite(n)) return `${def.label}: not a valid number`
      return n >= spec.min && n <= spec.max ? null : `${def.label}: out of range`
    }
    case 'font':
      return FONT_STACKS.has(value) ? null : `${def.label}: not one of MUSE's bundled fonts`
    case 'enum':
      return spec.options.includes(value) ? null : `${def.label}: not an available choice`
  }
}

/**
 * Strict check for anything the renderer sends. Returns a short reason, or null when the style
 * is acceptable. Unknown keys and bad values are refused, never silently repaired.
 */
export function validateNoteStyle(value: unknown): string | null {
  if (!isPlainObject(value)) return 'Style must be an object'
  const keys = Object.keys(value)
  if (keys.some((k) => k !== 'themeId' && k !== 'overrides')) return 'Style has unexpected fields'
  if (!isValidThemeId(value['themeId'])) return 'Style has an invalid theme id'
  const overrides = value['overrides']
  if (!isPlainObject(overrides)) return 'Style overrides must be an object'
  for (const [path, v] of Object.entries(overrides)) {
    const problem = validateOverride(path, v)
    if (problem) return problem
  }
  return null
}

export interface NormalizedStyle {
  style: NoteStyle
  /** True when something stored was invalid and had to be dropped or replaced. */
  repaired: boolean
}

/**
 * Lenient read of what is stored (older versions, hand-edited files, corruption). Keeps every
 * part that is still valid and drops the rest, so a damaged style can never stop a note opening.
 */
export function normalizeStoredStyle(raw: unknown): NormalizedStyle {
  if (!isPlainObject(raw))
    return { style: { ...DEFAULT_NOTE_STYLE, overrides: {} }, repaired: true }

  let repaired = false
  let themeId = PLAIN_THEME_ID
  if (isValidThemeId(raw['themeId'])) themeId = raw['themeId']
  else repaired = true

  const overrides: Record<string, string> = {}
  const stored = raw['overrides']
  if (stored === undefined) repaired = true
  else if (!isPlainObject(stored)) repaired = true
  else {
    for (const [path, v] of Object.entries(stored)) {
      if (validateOverride(path, v) === null) overrides[path] = v as string
      else repaired = true
    }
  }
  if (Object.keys(raw).some((k) => k !== 'themeId' && k !== 'overrides')) repaired = true
  return { style: { themeId, overrides }, repaired }
}

/** Parse the JSON in `notes.style_json` safely. */
export function parseStoredStyle(json: string): NormalizedStyle {
  try {
    return normalizeStoredStyle(JSON.parse(json))
  } catch {
    return { style: { ...DEFAULT_NOTE_STYLE, overrides: {} }, repaired: true }
  }
}

// ───────────────────────── zod ─────────────────────────

/** Strict: what the renderer is allowed to send. */
export const NoteStyleInputSchema = z.custom<NoteStyle>().superRefine((value, ctx) => {
  const problem = validateNoteStyle(value)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})

/** Lenient: what main sends back (it has already normalized what it read). */
export const NoteStyleOutputSchema = z.object({
  themeId: z.string(),
  overrides: z.record(z.string(), z.string())
})
