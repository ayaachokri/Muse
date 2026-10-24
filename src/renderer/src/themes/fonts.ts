import { FONT_CHOICES } from '@shared/model/tokenCatalog'
import { firstFamily } from './toCssVars'
export type { FontChoice as FontOption } from '@shared/model/tokenCatalog'

/**
 * Fonts bundled with MUSE (SIL OFL) offered for headings in the gallery's "Mix it" panel.
 * The data lives in the shared catalog (src/shared/model/tokenCatalog.ts), where the main process
 * validates a note's font choice against the same list.
 */
export const HEADING_FONTS = FONT_CHOICES.filter((f) => f.heading)

/** Size factor for whatever font stack a preset uses (1 if it is not in the table). */
export function fontFactor(stack: string): number {
  const name = firstFamily(stack)
  return HEADING_FONTS.find((f) => f.name === name)?.factor ?? 1
}

/** Scale a '8cqw'-style length by `ratio`. Returns the input untouched if it is not in cqw. */
export function scaleCqw(value: string, ratio: number): string {
  const m = /^([\d.]+)cqw$/.exec(value)
  if (!m) return value
  return `${(parseFloat(m[1] as string) * ratio).toFixed(2)}cqw`
}
