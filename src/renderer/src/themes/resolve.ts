import type { TokenMap } from '@shared/model/tokens'
import { TOKEN_DEFAULTS } from './catalog'
import { bestTextColor, isHexColor } from './contrast'

const REF = /^\{([a-z0-9.-]+)\}$/i
const MAX_DEPTH = 5

/**
 * The cascade, lowest → highest priority:
 *   catalog defaults  <  preset tokens  <  the user's overrides
 * Values written as '{color.accent}' are references and are expanded (cycle-safe, depth-limited).
 * See docs/ARCHITECTURE.md §8.
 */
export function resolveTokens(preset: TokenMap, overrides: TokenMap = {}): Record<string, string> {
  const flat: Record<string, string> = { ...TOKEN_DEFAULTS }
  for (const layer of [preset, overrides]) {
    for (const [path, value] of Object.entries(layer)) {
      if (value !== undefined) flat[path] = value
    }
  }

  const expand = (value: string, depth: number): string => {
    const m = REF.exec(value)
    if (!m) return value
    const target = m[1] as string
    if (depth >= MAX_DEPTH || flat[target] === undefined) return TOKEN_DEFAULTS[target] ?? value
    return expand(flat[target] as string, depth + 1)
  }

  const out: Record<string, string> = {}
  for (const [path, value] of Object.entries(flat)) out[path] = expand(value, 0)
  return out
}

/**
 * When a user picks a new highlight or sticky color, keep its text readable automatically.
 * Only fills in a text color the user did not choose themselves.
 */
export function withReadableText(overrides: TokenMap): TokenMap {
  const next: TokenMap = { ...overrides }
  const pairs: [bg: string, text: string][] = [
    ['color.highlight', 'color.highlight-text'],
    ['object.sticky.bg', 'object.sticky.text']
  ]
  for (const [bgPath, textPath] of pairs) {
    const bg = next[bgPath]
    if (bg && isHexColor(bg)) next[textPath] = bestTextColor(bg)
    else delete next[textPath]
  }
  return next
}

/** Overrides that actually differ from the preset (the "customized" dot). */
export const isCustomized = (overrides: TokenMap, path: string): boolean =>
  overrides[path] !== undefined

/** Remove a set of tokens from the overrides (the ↺ reset). */
export function resetTokens(overrides: TokenMap, paths: string[]): TokenMap {
  const next: TokenMap = { ...overrides }
  for (const p of paths) delete next[p]
  return next
}
