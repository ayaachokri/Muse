import type { TokenMap } from '@shared/model/tokens'

/** 'color.page-bg' → '--muse-color-page-bg'. The page layer's namespace (chrome uses --ui-*). */
export const tokenToCssVar = (path: string): string => `--muse-${path.replaceAll('.', '-')}`

/** Flatten a token map into CSS custom properties, ready for a React `style` prop. */
export function toCssVars(tokens: TokenMap): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [path, value] of Object.entries(tokens)) {
    if (value !== undefined) vars[tokenToCssVar(path)] = value
  }
  return vars
}

/** "'Press Start 2P', monospace" → "Press Start 2P" (first family, unquoted). For labels in the UI. */
export function firstFamily(stack: string): string {
  const first = stack.split(',')[0] ?? stack
  return first.trim().replace(/^['"]|['"]$/g, '')
}
