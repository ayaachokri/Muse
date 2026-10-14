import type { AestheticPreset } from '../types'

export const cosmicMuse: AestheticPreset = {
  id: 'cosmic-muse',
  name: 'Cosmic Muse',
  spineLabel: 'Cosmic Muse',
  tagline: 'A midnight star atlas — fine linework, constellations and quiet annotations.',
  category: 'Night sky',
  status: 'art-directed',
  specimen: 'cosmic',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Star-chart ring with degree ticks',
    'Constellation list markers',
    'Mono margin annotations',
    'Luminous sticky note'
  ],
  tokens: {
    'color.desk-bg': '#07081c',
    'color.page-bg': '#0f1230',
    'color.text': '#d6daf0',
    'color.text-muted': '#9aa3c7',
    'color.heading': '#f3ebd0',
    'color.accent': '#9fb4ff',
    'color.accent-2': '#aeb6d1',
    'color.border': '#2c3475',
    'color.highlight': '#f5d98a',
    'color.highlight-text': '#1a1633',
    'font.h1.family': "'Cormorant Garamond', Georgia, serif",
    'font.h1.size': '9.6cqw',
    'font.h1.weight': '500',
    'font.h1.line': '1.02',
    'font.body.family': "'Cormorant Garamond', Georgia, serif",
    'font.body.size': '5cqw',
    'font.label.family': "'Space Mono', ui-monospace, Consolas, monospace",
    'page.radius': '0.8cqw',
    'page.pattern': 'starfield',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"✦"',
    'object.sticky.bg': '#262e6e',
    'object.sticky.text': '#e8ecff',
    'object.sticky.shadow': '0 0 3cqw rgb(159 180 255 / 0.35), 0 0 0 0.25cqw #9fb4ff'
  },
  sample: {
    title: 'Notes on the Night Sky',
    subtitle: 'Fig. 3 — northern sky',
    bullets: ['Orion rises after ten', 'Perseids peak mid-August', 'Andromeda, naked-eye'],
    sticky: 'Clear skies Friday'
  }
}
