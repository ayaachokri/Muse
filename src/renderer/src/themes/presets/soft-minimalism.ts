import type { AestheticPreset } from '../types'

export const softMinimalism: AestheticPreset = {
  id: 'soft-minimalism',
  name: 'Soft Minimalism',
  spineLabel: 'Soft Minimalism',
  tagline: 'Typography first — quiet neutrals, one hairline grid, one warm dot.',
  category: 'Minimal',
  status: 'art-directed',
  specimen: 'soft-minimal',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.text',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Oversized lowercase serif title',
    'Margin column of small labels',
    'Hairline grid',
    'A single accent dot'
  ],
  tokens: {
    'color.desk-bg': '#e7e2d8',
    'color.page-bg': '#faf8f4',
    'color.text': '#2a2723',
    'color.text-muted': '#6a645c',
    'color.heading': '#2a2723',
    'color.accent': '#c4553a',
    'color.accent-2': '#8b857b',
    'color.border': '#d9d3c7',
    'color.highlight': '#f2d9c9',
    'color.highlight-text': '#2a2723',
    'font.h1.family': "'Instrument Serif', Georgia, serif",
    'font.h1.size': '15.5cqw',
    'font.h1.weight': '400',
    'font.h1.line': '0.9',
    'font.body.family': "'Instrument Sans', system-ui, sans-serif",
    'font.body.size': '3.9cqw',
    'font.label.family': "'Instrument Sans', system-ui, sans-serif",
    'page.radius': '0.4cqw',
    'page.pattern': 'none',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"—"',
    'object.sticky.bg': '#f1ece2',
    'object.sticky.text': '#2a2723',
    'object.sticky.shadow': 'none'
  },
  sample: {
    title: 'slow notes',
    subtitle: 'week 41 — reading, walking, less',
    bullets: ['Write one true sentence', 'Walk without headphones', 'Reread the good chapter'],
    sticky: 'less, but better'
  }
}
