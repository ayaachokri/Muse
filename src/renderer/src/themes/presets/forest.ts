import type { AestheticPreset } from '../types'

export const forest: AestheticPreset = {
  id: 'forest',
  name: 'Forest Aesthetic',
  spineLabel: 'Forest',
  tagline:
    'A botanical plate — a pressed fern with numbered labels, torn paper and a wooden trail sign.',
  category: 'Nature',
  status: 'art-directed',
  specimen: 'forest',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Pressed-fern illustration with leader lines',
    'Torn natural paper',
    'Handwritten field notes',
    'Wood-grain trail sign and a kraft tag'
  ],
  tokens: {
    'color.desk-bg': '#2a3322',
    'color.page-bg': '#efe9d6',
    'color.text': '#2a3a2a',
    'color.text-muted': '#555d4b',
    'color.heading': '#2f5233',
    'color.accent': '#4c7a3a',
    'color.accent-2': '#9a6b3f',
    'color.border': '#b9b08c',
    'color.highlight': '#d6e5a8',
    'color.highlight-text': '#2a3a2a',
    'font.h1.family': "'Spectral', Georgia, serif",
    'font.h1.size': '10.2cqw',
    'font.h1.weight': '600',
    'font.h1.line': '1.05',
    'font.body.family': "'Spectral', Georgia, serif",
    'font.body.size': '4.5cqw',
    'font.label.family': "'Caveat', 'Segoe Script', cursive",
    'page.radius': '0.8cqw',
    'page.pattern': 'paper-noise',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"❦"',
    'object.sticky.bg': '#ddb98a',
    'object.sticky.text': '#3a2a1a',
    'object.sticky.shadow': '0.5cqw 0.9cqw 1.6cqw rgb(30 25 10 / 0.35)'
  },
  sample: {
    title: 'Field Notes',
    subtitle: 'Hollow Oak Trail · October',
    bullets: ['Count the fern fronds', 'Press a maple leaf', 'Mushrooms after rain'],
    sticky: 'Mushrooms after rain'
  }
}
