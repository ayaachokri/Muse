import type { AestheticPreset } from '../types'

export const darkAcademia: AestheticPreset = {
  id: 'dark-academia',
  name: 'Dark Academia / Vintage',
  spineLabel: 'Dark Academia',
  tagline:
    'A library catalogue card — typed fields, a return stamp, red-ink marginalia and a wax seal.',
  category: 'Academia',
  status: 'art-directed',
  specimen: 'academia',
  sticker: 'wax-seal',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Ruled catalogue card with a punched hole',
    'Typewriter fields',
    'Return-by stamp',
    'Marginalia, ink blot and wax seal'
  ],
  tokens: {
    'color.desk-bg': '#2a1f17',
    'color.page-bg': '#e9dfc7',
    'color.text': '#2a2118',
    'color.text-muted': '#5e4f3c',
    'color.heading': '#5b1f1f',
    'color.accent': '#7a2e2e',
    'color.accent-2': '#b08d57',
    'color.border': '#7a5c3a',
    'color.highlight': '#d9b96a',
    'color.highlight-text': '#2a2118',
    'font.h1.family': "'IM Fell English', Georgia, serif",
    'font.h1.size': '9.6cqw',
    'font.h1.weight': '400',
    'font.h1.line': '1.04',
    'font.body.family': "'EB Garamond', Georgia, serif",
    'font.body.size': '5cqw',
    'font.label.family': "'Special Elite', 'Courier New', monospace",
    'page.radius': '0.6cqw',
    'page.pattern': 'paper-noise',
    'decor.frame': 'double',
    'decor.divider': 'ornament',
    'decor.bullet': '"◆"',
    'object.sticky.bg': '#d9c79d',
    'object.sticky.text': '#2a2118',
    'object.sticky.shadow': '0.5cqw 0.9cqw 1.8cqw rgb(40 25 10 / 0.35)'
  },
  sample: {
    title: 'Notes on Rhetoric',
    subtitle: 'Michaelmas term · Book II',
    bullets: ['Ethos, pathos, logos', 'Return the library volume', 'Ink the margins'],
    sticky: 'Office hours, Thurs.'
  }
}
