import { z } from 'zod'
import { isValidThemeId, PLAIN_THEME_ID, validateOverride } from './noteStyle'

/**
 * Saved presets ("My presets"): a person's own look, kept in the `themes` table.
 *
 * A preset is a self-contained snapshot of token values. It does not point at the aesthetic it
 * started from (`basedOn` is a memo for the person, never used to resolve a look), so changing
 * or removing anything else can never change what a preset looks like.
 *
 * Its tokens obey exactly the same rules as a page's tweaks (hex colours, bounded numbers,
 * allow-listed fonts and choices): there is no free-form CSS, so a preset can't carry one in.
 */

/** Ids of saved presets start with this; built-in aesthetics use plain slugs ('cosmic-muse'). */
export const USER_THEME_PREFIX = 'user.'
export const USER_THEME_NAME_MAX = 60
/** A sanity cap, not a product limit anyone should meet. */
export const MAX_USER_THEMES = 100
export const MAX_THEME_BYTES = 64 * 1024

export const isUserThemeId = (id: unknown): id is string =>
  isValidThemeId(id) && id.startsWith(USER_THEME_PREFIX)

export interface UserTheme {
  id: string
  name: string
  /** The aesthetic or preset it was started from, for the person's own reference. */
  basedOn: string | null
  tokens: Record<string, string>
  isFavorite: boolean
  createdAt: number
  updatedAt: number
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** Why `tokens` is not an acceptable preset body, or null when it is. Never throws. */
export function validateThemeTokens(tokens: unknown): string | null {
  if (!isPlainObject(tokens)) return 'A preset’s settings must be an object'
  for (const [path, value] of Object.entries(tokens)) {
    const problem = validateOverride(path, value)
    if (problem) return problem
  }
  return null
}

/**
 * Lenient read of stored tokens: keeps every entry that is still valid and drops the rest, so a
 * damaged row can never stop the preset list (or a delete) from working.
 */
export function normalizeStoredTokens(raw: unknown): Record<string, string> {
  const tokens: Record<string, string> = {}
  if (!isPlainObject(raw)) return tokens
  for (const [path, value] of Object.entries(raw)) {
    if (validateOverride(path, value) === null) tokens[path] = value as string
  }
  return tokens
}

/** Parse the JSON in `themes.tokens_json` safely. */
export function parseStoredTokens(json: string): Record<string, string> {
  try {
    return normalizeStoredTokens(JSON.parse(json))
  } catch {
    return {}
  }
}

// ───────────────────────── zod ─────────────────────────

const Millis = z.number().int().nonnegative()

const ThemeNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the preset a name.')
  .max(USER_THEME_NAME_MAX, `Names can be at most ${USER_THEME_NAME_MAX} characters.`)
  .refine((n) => !/[\r\n]/.test(n), 'A name must be a single line.')

const AnyThemeIdSchema = z.string().refine(isValidThemeId, 'Not a valid aesthetic id.')

/** Strict: what the renderer is allowed to send. */
const ThemeTokensInputSchema = z.custom<Record<string, string>>().superRefine((value, ctx) => {
  const problem = validateThemeTokens(value)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})

/** Lenient: what main sends back (it has already normalized what it read). */
export const UserThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  basedOn: z.string().nullable(),
  tokens: z.record(z.string(), z.string()),
  isFavorite: z.boolean(),
  createdAt: Millis,
  updatedAt: Millis
})

export const ThemesListResponseSchema = z.object({
  /** Saved presets, newest first. */
  themes: z.array(UserThemeSchema),
  /** Built-in aesthetics (by slug) the person has favorited. Saved presets carry `isFavorite`. */
  favoriteBuiltIns: z.array(z.string())
})
export type ThemesListResponse = z.infer<typeof ThemesListResponseSchema>

export const ThemeCreateRequestSchema = z.strictObject({
  name: ThemeNameSchema,
  basedOn: AnyThemeIdSchema.nullable(),
  tokens: ThemeTokensInputSchema
})
export type ThemeCreateRequest = z.infer<typeof ThemeCreateRequestSchema>

export const ThemeDeleteRequestSchema = z.strictObject({
  id: z.string().refine(isUserThemeId, 'Only saved presets can be deleted.')
})
export type ThemeDeleteRequest = z.infer<typeof ThemeDeleteRequestSchema>

export const ThemeDeleteResponseSchema = z.object({
  id: z.string(),
  /** How many pages used it and now carry its values as their own tweaks. */
  detachedNotes: z.number().int().nonnegative()
})
export type ThemeDeleteResponse = z.infer<typeof ThemeDeleteResponseSchema>

export const ThemeSetFavoriteRequestSchema = z.strictObject({
  themeId: AnyThemeIdSchema.refine(
    (id) => id !== PLAIN_THEME_ID,
    'Plain paper is not an aesthetic.'
  ),
  value: z.boolean()
})
export type ThemeSetFavoriteRequest = z.infer<typeof ThemeSetFavoriteRequestSchema>

export const ThemeSetFavoriteResponseSchema = z.object({
  themeId: z.string(),
  isFavorite: z.boolean()
})
export type ThemeSetFavoriteResponse = z.infer<typeof ThemeSetFavoriteResponseSchema>
