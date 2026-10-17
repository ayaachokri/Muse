import type { AestheticPreset } from '../types'

export const chineseInspired: AestheticPreset = {
  id: 'chinese-inspired',
  name: 'Chinese Inspired',
  spineLabel: 'Ink & Mountain',
  tagline:
    'An ink-wash landscape — a calligraphic title, a red chop, a plum branch and ice-crack lattice.',
  category: 'Ink',
  status: 'art-directed',
  specimen: 'chinese',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.text',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Ink-wash mountains with mist',
    'Vertical brush-calligraphy title',
    'Red seal (chop) mark',
    'Plum branch and ice-crack lattice corner'
  ],
  tokens: {
    'color.desk-bg': '#22201c',
    'color.page-bg': '#f3ead7',
    'color.text': '#1f1d1a',
    'color.text-muted': '#575047',
    'color.heading': '#1f1d1a',
    'color.accent': '#b5322b',
    'color.accent-2': '#3c7a6b',
    'color.border': '#bfb49b',
    'color.highlight': '#e9c2bd',
    'color.highlight-text': '#1f1d1a',
    'font.h1.family': "'Cormorant Garamond', Georgia, serif",
    'font.h1.size': '9.4cqw',
    'font.h1.weight': '500',
    'font.h1.line': '1.02',
    'font.body.family': "'Cormorant Garamond', Georgia, serif",
    'font.body.size': '5cqw',
    'font.label.family': "'Cormorant Garamond', Georgia, serif",
    'page.radius': '0.6cqw',
    'page.pattern': 'paper-noise',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"❁"',
    'object.sticky.bg': '#f7efe0',
    'object.sticky.text': '#1f1d1a',
    'object.sticky.shadow': '0.4cqw 0.7cqw 1.4cqw rgb(40 30 10 / 0.3)'
  },
  sample: {
    title: 'Ink & Mountain',
    subtitle: 'notes on landscape painting',
    bullets: ['Study the mountain washes', 'Grind fresh ink', 'Visit the plum garden'],
    sticky: 'Ink, then tea.'
  }
}
