import type { AestheticPreset } from '../types'

export const darkAcademia: AestheticPreset = {
  id: 'dark-academia',
  name: 'Dark Academia / Vintage',
  spineLabel: 'Dark Academia',
  tagline: 'Parchment, ink and brass — a candlelit library.',
  category: 'Academia',
  status: 'draft',
  sticker: 'wax-seal',
  paletteTokens: ['color.page-bg', 'color.heading', 'color.accent', 'color.accent-2'],
  materials: ['Aged parchment with grain', 'Garamond-style serif', 'Double-rule frame', 'Wax seal'],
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
    'font.h1.family': "'Cormorant Garamond', Georgia, serif",
    'font.h1.size': '9.4cqw',
    'font.h1.weight': '700',
    'font.h1.line': '1.05',
    'font.body.family': "'Cormorant Garamond', Georgia, serif",
    'font.body.size': '5.2cqw',
    'font.label.family': "'Cormorant Garamond', Georgia, serif",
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
