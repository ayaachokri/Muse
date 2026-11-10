import { contrastRatio } from './contrast'
import { derivePageColors } from './noteTheme'

/**
 * How the customization panel is laid out. The controls themselves are generated from the token
 * catalog's specs (so a token cannot get a control that allows an invalid value); this file only
 * decides which tab and group each token sits in.
 */

export type SectionId = 'type' | 'colour' | 'page' | 'details'

export const SECTIONS: readonly { id: SectionId; label: string }[] = [
  { id: 'type', label: 'Type' },
  { id: 'colour', label: 'Colour' },
  { id: 'page', label: 'Page' },
  { id: 'details', label: 'Details' }
]

export interface PanelGroup {
  section: SectionId
  title: string
  paths: readonly string[]
}

export const PANEL_GROUPS: readonly PanelGroup[] = [
  {
    section: 'type',
    title: 'Headings',
    paths: [
      'font.h1.family',
      'font.h1.size',
      'font.h1.weight',
      'font.h1.line',
      'font.h1.tracking',
      'font.h1.style'
    ]
  },
  {
    section: 'type',
    title: 'Body',
    paths: [
      'font.body.family',
      'font.body.size',
      'font.body.weight',
      'font.body.line',
      'font.body.tracking',
      'font.body.gap'
    ]
  },
  {
    section: 'type',
    title: 'Hierarchy & code',
    paths: ['font.scale.h1', 'font.scale.h2', 'font.scale.h3', 'font.code.family']
  },
  {
    section: 'colour',
    title: 'Text',
    paths: ['color.text', 'color.text-muted', 'color.heading', 'color.link']
  },
  {
    section: 'colour',
    title: 'Page',
    paths: ['color.page-bg', 'color.code-bg', 'color.selection', 'color.desk-bg']
  },
  {
    section: 'colour',
    title: 'Lines & accents',
    paths: ['color.accent', 'color.accent-2', 'color.border']
  },
  {
    section: 'page',
    title: 'Surface',
    paths: ['page.pattern', 'decor.frame', 'page.shadow', 'page.radius']
  },
  { section: 'page', title: 'Margins', paths: ['page.padding-x', 'page.padding-y'] },
  {
    section: 'details',
    title: 'Details',
    paths: ['decor.divider', 'decor.bullet', 'decor.checkbox']
  }
]

/** Tokens that deliberately have no control yet, and why (a test makes sure none is forgotten). */
export const NOT_IN_PANEL: Readonly<Record<string, string>> = {
  'color.highlight': 'There is no highlight feature in the editor yet',
  'color.highlight-text': 'There is no highlight feature in the editor yet',
  'font.label.family': 'Labels are not part of a page’s text',
  'object.sticky.bg': 'Sticky notes arrive in Phase 5',
  'object.sticky.text': 'Sticky notes arrive in Phase 5',
  'object.sticky.shadow': 'Sticky notes arrive in Phase 5'
}

/** The colours that make up a "palette" you can borrow from another aesthetic, as one explicit act. */
export const PALETTE_PATHS = [
  'color.page-bg',
  'color.text',
  'color.text-muted',
  'color.heading',
  'color.accent',
  'color.accent-2',
  'color.border',
  'color.desk-bg'
] as const

/** Derived colours that follow the palette unless set by hand; borrowing a palette clears them. */
export const DERIVED_COLOR_PATHS = ['color.link', 'color.selection', 'color.code-bg'] as const

// ───────────────────────── contrast guidance ─────────────────────────

export type ContrastLevel = 'good' | 'large' | 'low'

export interface ContrastNote {
  ratio: number
  level: ContrastLevel
  /** Plain words, never colour alone: "7.2:1 · good" */
  text: string
}

/** Which colour a token is judged against, and how much contrast it needs. */
const RULES: Record<string, { against: string; need: number; what: string }> = {
  'color.text': { against: 'color.page-bg', need: 4.5, what: 'on the page' },
  'color.text-muted': { against: 'color.page-bg', need: 4.5, what: 'on the page' },
  'color.heading': { against: 'color.page-bg', need: 3, what: 'on the page (large text)' },
  'color.link': { against: 'color.page-bg', need: 4.5, what: 'on the page' },
  'color.accent': { against: 'color.page-bg', need: 3, what: 'on the page' },
  'color.page-bg': { against: 'color.text', need: 4.5, what: 'behind your text' },
  'color.code-bg': { against: 'color.text', need: 4.5, what: 'behind your text' },
  'color.selection': { against: 'color.text', need: 3, what: 'behind selected text' }
}

/**
 * How readable `path` is, given the page's current colours. Guidance only: it never blocks a
 * choice. `colors` is every colour of the page by token path, including the derived ones.
 */
export function contrastNote(path: string, colors: Record<string, string>): ContrastNote | null {
  const rule = RULES[path]
  if (!rule) return null
  const a = colors[path]
  const b = colors[rule.against]
  if (!a || !b) return null
  let ratio: number
  try {
    ratio = contrastRatio(a, b)
  } catch {
    return null
  }
  const shown = ratio.toFixed(1)
  if (ratio >= rule.need)
    return { ratio, level: 'good', text: `${shown}:1 · readable ${rule.what}` }
  if (rule.need === 4.5 && ratio >= 3) {
    return { ratio, level: 'large', text: `${shown}:1 · large text only ${rule.what}` }
  }
  return { ratio, level: 'low', text: `${shown}:1 · hard to read ${rule.what}` }
}

/** Every colour of a page by token path: resolved tokens plus the derived ones. */
export function pageColors(tokens: Record<string, string>): Record<string, string> {
  const d = derivePageColors(tokens)
  return {
    ...tokens,
    'color.link': d['--muse-color-link'] as string,
    'color.code-bg': d['--muse-color-code-bg'] as string,
    'color.selection': d['--muse-color-selection'] as string
  }
}
