import type { TokenMap } from '@shared/model/tokens'

export type TokenType = 'color' | 'length' | 'font' | 'number' | 'enum' | 'shadow' | 'string'

export interface TokenDef {
  path: string
  type: TokenType
  default: string
  group: string
  label: string
}

/**
 * Every token a page aesthetic may set. The catalog guarantees each token has a value
 * (see resolve.ts), so a missing token in a preset can never produce a broken page.
 * Subset of docs/DATA_MODEL.md §5 — grows as phases need it.
 */
export const TOKEN_CATALOG: readonly TokenDef[] = [
  // Colors
  { path: 'color.desk-bg', type: 'color', default: '#e7e2d8', group: 'Color', label: 'Desk' },
  { path: 'color.page-bg', type: 'color', default: '#fbf9f4', group: 'Color', label: 'Page' },
  { path: 'color.text', type: 'color', default: '#25222a', group: 'Color', label: 'Text' },
  {
    path: 'color.text-muted',
    type: 'color',
    default: '#6b6560',
    group: 'Color',
    label: 'Muted text'
  },
  { path: 'color.heading', type: 'color', default: '#25222a', group: 'Color', label: 'Headings' },
  { path: 'color.accent', type: 'color', default: '#b5472d', group: 'Color', label: 'Accent' },
  {
    path: 'color.accent-2',
    type: 'color',
    default: '#8a8f98',
    group: 'Color',
    label: 'Second accent'
  },
  { path: 'color.border', type: 'color', default: '#d8d1c3', group: 'Color', label: 'Borders' },
  {
    path: 'color.highlight',
    type: 'color',
    default: '#ffe680',
    group: 'Color',
    label: 'Highlight'
  },
  {
    path: 'color.highlight-text',
    type: 'color',
    default: '#25222a',
    group: 'Color',
    label: 'Text on highlight'
  },
  // Typography
  {
    path: 'font.h1.family',
    type: 'font',
    default: "Georgia, 'Times New Roman', serif",
    group: 'Typography',
    label: 'Heading font'
  },
  {
    path: 'font.h1.size',
    type: 'length',
    default: '8cqw',
    group: 'Typography',
    label: 'Heading size'
  },
  {
    path: 'font.h1.weight',
    type: 'number',
    default: '600',
    group: 'Typography',
    label: 'Heading weight'
  },
  {
    path: 'font.h1.line',
    type: 'number',
    default: '1.1',
    group: 'Typography',
    label: 'Heading line height'
  },
  {
    path: 'font.body.family',
    type: 'font',
    default: "system-ui, 'Segoe UI', sans-serif",
    group: 'Typography',
    label: 'Body font'
  },
  {
    path: 'font.body.size',
    type: 'length',
    default: '4.4cqw',
    group: 'Typography',
    label: 'Body size'
  },
  {
    path: 'font.label.family',
    type: 'font',
    default: 'ui-monospace, Consolas, monospace',
    group: 'Typography',
    label: 'Label font'
  },
  // Page
  { path: 'page.radius', type: 'length', default: '1cqw', group: 'Page', label: 'Corner radius' },
  {
    path: 'page.pattern',
    type: 'enum',
    default: 'none',
    group: 'Page',
    label: 'Background pattern'
  },
  // Decoration
  { path: 'decor.frame', type: 'enum', default: 'none', group: 'Decoration', label: 'Frame' },
  { path: 'decor.divider', type: 'enum', default: 'thin', group: 'Decoration', label: 'Divider' },
  { path: 'decor.bullet', type: 'string', default: '"•"', group: 'Decoration', label: 'Bullet' },
  // Objects
  {
    path: 'object.sticky.bg',
    type: 'color',
    default: '#ffe680',
    group: 'Objects',
    label: 'Sticky note'
  },
  {
    path: 'object.sticky.text',
    type: 'color',
    default: '#25222a',
    group: 'Objects',
    label: 'Sticky text'
  },
  {
    path: 'object.sticky.shadow',
    type: 'shadow',
    default: '0.4cqw 0.8cqw 1.6cqw rgb(0 0 0 / 0.2)',
    group: 'Objects',
    label: 'Sticky shadow'
  }
]

export const CATALOG_PATHS: ReadonlySet<string> = new Set(TOKEN_CATALOG.map((t) => t.path))

/** Fallback values for every token. Lowest layer of the cascade. */
export const TOKEN_DEFAULTS: Readonly<Record<string, string>> = Object.fromEntries(
  TOKEN_CATALOG.map((t) => [t.path, t.default])
)

export const isKnownToken = (path: string): boolean => CATALOG_PATHS.has(path)

export type { TokenMap }
