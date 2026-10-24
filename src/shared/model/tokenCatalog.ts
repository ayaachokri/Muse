import type { TokenMap } from './tokens'

/**
 * The token catalog: every value a page aesthetic can set, and how each one may be changed.
 *
 * It lives in `src/shared` (not in the renderer's themes folder) because the main process must
 * validate a note's customizations on save, and main may never import renderer code.
 * `renderer/src/themes/catalog.ts` re-exports this file, so there is still ONE theme system.
 * Subset of docs/DATA_MODEL.md §5; it grows as phases need it.
 *
 * Safety by construction: a user's override is never free-form CSS. Each token's `spec` below
 * says what is acceptable (a hex colour, a bounded number, a name from an allow-list), and
 * anything else is refused. See noteStyle.ts.
 */

export type TokenType = 'color' | 'length' | 'font' | 'number' | 'enum' | 'shadow' | 'string'

/** How a user may change a token. `readonly` tokens are set by presets only (for now). */
export type TokenSpec =
  | { kind: 'color' }
  /** A length in `cqw`: 1cqw is 1% of the preview width, rendered as 4px on a real page. */
  | { kind: 'length'; unit: 'cqw'; min: number; max: number; step: number }
  | { kind: 'number'; min: number; max: number; step: number }
  /** One of FONT_CHOICES, by exact stack. */
  | { kind: 'font' }
  | { kind: 'enum'; options: readonly string[] }
  | { kind: 'readonly' }

export interface TokenDef {
  path: string
  type: TokenType
  default: string
  group: string
  label: string
  spec: TokenSpec
}

// ───────────────────────── fonts ─────────────────────────

export interface FontChoice {
  name: string
  stack: string
  /**
   * Rough visual size relative to a standard serif. Used so swapping a heading font keeps the
   * heading about the same apparent size (Press Start 2P is very wide, Caveat is small…).
   */
  factor: number
  /** Part of the gallery's "Mix it" heading list (the original 13). */
  heading: boolean
}

/**
 * Every font a note may use. All are bundled with MUSE (SIL OFL), so they behave the same on
 * every Windows PC. Order matters: the first 13 are the gallery's heading list.
 */
export const FONT_CHOICES: readonly FontChoice[] = [
  { name: 'Fraunces', stack: "'Fraunces', Georgia, serif", factor: 1, heading: true },
  {
    name: 'Cormorant Garamond',
    stack: "'Cormorant Garamond', Georgia, serif",
    factor: 1.15,
    heading: true
  },
  {
    name: 'DM Serif Display',
    stack: "'DM Serif Display', Georgia, serif",
    factor: 1,
    heading: true
  },
  {
    name: 'Instrument Serif',
    stack: "'Instrument Serif', Georgia, serif",
    factor: 1.2,
    heading: true
  },
  {
    name: 'Shippori Mincho',
    stack: "'Shippori Mincho', 'Yu Mincho', serif",
    factor: 0.95,
    heading: true
  },
  { name: 'Caveat', stack: "'Caveat', 'Segoe Script', cursive", factor: 1.2, heading: true },
  { name: 'Press Start 2P', stack: "'Press Start 2P', monospace", factor: 0.55, heading: true },
  {
    name: 'JetBrains Mono',
    stack: "'JetBrains Mono', Consolas, monospace",
    factor: 0.8,
    heading: true
  },
  { name: 'Spectral', stack: "'Spectral', Georgia, serif", factor: 1, heading: true },
  { name: 'Young Serif', stack: "'Young Serif', Georgia, serif", factor: 1, heading: true },
  {
    name: 'IM Fell English',
    stack: "'IM Fell English', Georgia, serif",
    factor: 1.05,
    heading: true
  },
  { name: 'Bebas Neue', stack: "'Bebas Neue', Impact, sans-serif", factor: 1.35, heading: true },
  { name: 'Michroma', stack: "'Michroma', 'Segoe UI', sans-serif", factor: 0.6, heading: true },
  // Used by presets as body, label or heading fonts, so a note can keep or swap to them.
  { name: 'Pixelify Sans', stack: "'Pixelify Sans', monospace", factor: 0.8, heading: false },
  { name: 'Fredoka', stack: "'Fredoka', 'Segoe UI', sans-serif", factor: 1, heading: false },
  { name: 'Nunito', stack: "'Nunito', 'Segoe UI', sans-serif", factor: 1, heading: false },
  {
    name: 'Space Grotesk',
    stack: "'Space Grotesk', 'Segoe UI', sans-serif",
    factor: 0.95,
    heading: false
  },
  {
    name: 'Instrument Sans',
    stack: "'Instrument Sans', system-ui, sans-serif",
    factor: 1,
    heading: false
  },
  { name: 'EB Garamond', stack: "'EB Garamond', Georgia, serif", factor: 1.1, heading: false },
  {
    name: 'Special Elite',
    stack: "'Special Elite', 'Courier New', monospace",
    factor: 0.9,
    heading: false
  },
  {
    name: 'Space Mono',
    stack: "'Space Mono', ui-monospace, Consolas, monospace",
    factor: 0.85,
    heading: false
  },
  {
    name: 'Figtree',
    stack: "'Figtree', 'Segoe UI', system-ui, sans-serif",
    factor: 1,
    heading: false
  }
]

export const FONT_STACKS: ReadonlySet<string> = new Set(FONT_CHOICES.map((f) => f.stack))

// ───────────────────────── enums ─────────────────────────

export const PATTERN_OPTIONS = [
  'none',
  'paper-noise',
  'grid',
  'dots',
  'lines',
  'graph',
  'dither',
  'blobs',
  'starfield'
] as const

export const FRAME_OPTIONS = ['none', 'hairline', 'double', 'dashed', 'pixel'] as const

export const DIVIDER_OPTIONS = ['thin', 'dashed', 'mono', 'ornament', 'brush', 'pixel'] as const

/** Bullet glyphs, written as CSS strings (the form presets use). */
export const BULLET_OPTIONS = [
  '"•"',
  '"♪"',
  '"❦"',
  '"❁"',
  '"❀"',
  '"✦"',
  '"♡"',
  '"●"',
  '"○"',
  '"◆"',
  '"▪"',
  '"■"',
  '"—"',
  '">"'
] as const

// ───────────────────────── tokens ─────────────────────────

const color: TokenSpec = { kind: 'color' }
const colorToken = (path: string, def: string, label: string): TokenDef => ({
  path,
  type: 'color',
  default: def,
  group: path.startsWith('object.') ? 'Objects' : 'Color',
  label,
  spec: color
})

export const TOKEN_CATALOG: readonly TokenDef[] = [
  // Colors
  colorToken('color.desk-bg', '#e7e2d8', 'Desk'),
  colorToken('color.page-bg', '#fbf9f4', 'Page'),
  colorToken('color.text', '#25222a', 'Text'),
  colorToken('color.text-muted', '#6b6560', 'Muted text'),
  colorToken('color.heading', '#25222a', 'Headings'),
  colorToken('color.accent', '#b5472d', 'Accent'),
  colorToken('color.accent-2', '#8a8f98', 'Second accent'),
  colorToken('color.border', '#d8d1c3', 'Borders'),
  colorToken('color.highlight', '#ffe680', 'Highlight'),
  colorToken('color.highlight-text', '#25222a', 'Text on highlight'),
  // Typography
  {
    path: 'font.h1.family',
    type: 'font',
    default: "Georgia, 'Times New Roman', serif",
    group: 'Typography',
    label: 'Heading font',
    spec: { kind: 'font' }
  },
  {
    path: 'font.h1.size',
    type: 'length',
    default: '8cqw',
    group: 'Typography',
    label: 'Heading size',
    spec: { kind: 'length', unit: 'cqw', min: 4, max: 18, step: 0.1 }
  },
  {
    path: 'font.h1.weight',
    type: 'number',
    default: '600',
    group: 'Typography',
    label: 'Heading weight',
    spec: { kind: 'number', min: 300, max: 900, step: 100 }
  },
  {
    path: 'font.h1.line',
    type: 'number',
    default: '1.1',
    group: 'Typography',
    label: 'Heading line height',
    spec: { kind: 'number', min: 0.8, max: 2, step: 0.05 }
  },
  {
    path: 'font.body.family',
    type: 'font',
    default: "system-ui, 'Segoe UI', sans-serif",
    group: 'Typography',
    label: 'Body font',
    spec: { kind: 'font' }
  },
  {
    path: 'font.body.size',
    type: 'length',
    default: '4.4cqw',
    group: 'Typography',
    label: 'Body size',
    spec: { kind: 'length', unit: 'cqw', min: 3, max: 8, step: 0.1 }
  },
  {
    path: 'font.label.family',
    type: 'font',
    default: 'ui-monospace, Consolas, monospace',
    group: 'Typography',
    label: 'Label font',
    spec: { kind: 'font' }
  },
  // Page
  {
    path: 'page.radius',
    type: 'length',
    default: '1cqw',
    group: 'Page',
    label: 'Corner radius',
    spec: { kind: 'length', unit: 'cqw', min: 0, max: 8, step: 0.25 }
  },
  {
    path: 'page.pattern',
    type: 'enum',
    default: 'none',
    group: 'Page',
    label: 'Background pattern',
    spec: { kind: 'enum', options: PATTERN_OPTIONS }
  },
  // Decoration
  {
    path: 'decor.frame',
    type: 'enum',
    default: 'none',
    group: 'Decoration',
    label: 'Frame',
    spec: { kind: 'enum', options: FRAME_OPTIONS }
  },
  {
    path: 'decor.divider',
    type: 'enum',
    default: 'thin',
    group: 'Decoration',
    label: 'Divider',
    spec: { kind: 'enum', options: DIVIDER_OPTIONS }
  },
  {
    path: 'decor.bullet',
    type: 'string',
    default: '"•"',
    group: 'Decoration',
    label: 'Bullet',
    spec: { kind: 'enum', options: BULLET_OPTIONS }
  },
  // Objects
  colorToken('object.sticky.bg', '#ffe680', 'Sticky note'),
  colorToken('object.sticky.text', '#25222a', 'Sticky text'),
  {
    path: 'object.sticky.shadow',
    type: 'shadow',
    default: '0.4cqw 0.8cqw 1.6cqw rgb(0 0 0 / 0.2)',
    group: 'Objects',
    label: 'Sticky shadow',
    spec: { kind: 'readonly' }
  }
]

export const CATALOG_PATHS: ReadonlySet<string> = new Set(TOKEN_CATALOG.map((t) => t.path))

/** Fallback values for every token. Lowest layer of the cascade. */
export const TOKEN_DEFAULTS: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_CATALOG.map((t) => [t.path, t.default])
)

export const isKnownToken = (path: string): boolean => CATALOG_PATHS.has(path)

export const getTokenDef = (path: string): TokenDef | undefined =>
  TOKEN_CATALOG.find((t) => t.path === path)

export type { TokenMap }
