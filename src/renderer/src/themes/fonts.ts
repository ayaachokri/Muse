import { firstFamily } from './toCssVars'

export interface FontOption {
  name: string
  stack: string
  /**
   * Rough visual size relative to a standard serif. Used so swapping a heading font keeps the
   * heading about the same apparent size (Press Start 2P is very wide, Caveat is small…).
   */
  factor: number
}

/** Fonts bundled with MUSE (SIL OFL). */
export const HEADING_FONTS: readonly FontOption[] = [
  { name: 'Fraunces', stack: "'Fraunces', Georgia, serif", factor: 1 },
  { name: 'Cormorant Garamond', stack: "'Cormorant Garamond', Georgia, serif", factor: 1.15 },
  { name: 'DM Serif Display', stack: "'DM Serif Display', Georgia, serif", factor: 1 },
  { name: 'Instrument Serif', stack: "'Instrument Serif', Georgia, serif", factor: 1.2 },
  { name: 'Shippori Mincho', stack: "'Shippori Mincho', 'Yu Mincho', serif", factor: 0.95 },
  { name: 'Caveat', stack: "'Caveat', 'Segoe Script', cursive", factor: 1.2 },
  { name: 'Press Start 2P', stack: "'Press Start 2P', monospace", factor: 0.55 },
  { name: 'JetBrains Mono', stack: "'JetBrains Mono', Consolas, monospace", factor: 0.8 },
  { name: 'Spectral', stack: "'Spectral', Georgia, serif", factor: 1 },
  { name: 'Young Serif', stack: "'Young Serif', Georgia, serif", factor: 1 },
  { name: 'IM Fell English', stack: "'IM Fell English', Georgia, serif", factor: 1.05 },
  { name: 'Bebas Neue', stack: "'Bebas Neue', Impact, sans-serif", factor: 1.35 },
  { name: 'Michroma', stack: "'Michroma', 'Segoe UI', sans-serif", factor: 0.6 }
]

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
