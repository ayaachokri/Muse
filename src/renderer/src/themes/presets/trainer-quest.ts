import type { AestheticPreset } from '../types'

export const trainerQuest: AestheticPreset = {
  id: 'trainer-quest',
  name: 'Trainer Quest',
  spineLabel: 'Trainer Quest',
  tagline:
    'A creature-collecting field journal — capsule-split header, silhouette cards and a badge case.',
  category: 'Fan-inspired',
  status: 'art-directed',
  specimen: 'trainer',
  sticker: 'pixel-heart',
  notice:
    'Fan-inspired look with entirely original artwork. MUSE is not affiliated with or endorsed by any game company. You will be able to import your own images later.',
  paletteTokens: [
    'color.page-bg',
    'color.accent',
    'color.accent-2',
    'color.highlight',
    'color.text'
  ],
  materials: [
    'Capsule-split header with a centre button',
    'Original creature cards: seen and unseen',
    'Badge case with 8 slots',
    'Pixel UI type'
  ],
  tokens: {
    'color.desk-bg': '#2b2b38',
    'color.page-bg': '#fffdf2',
    'color.text': '#1e2230',
    'color.text-muted': '#555b70',
    'color.heading': '#c42a08',
    'color.accent': '#e3350d',
    'color.accent-2': '#3b4cca',
    'color.border': '#1e2230',
    'color.highlight': '#ffde00',
    'color.highlight-text': '#1e2230',
    'font.h1.family': "'Pixelify Sans', monospace",
    'font.h1.size': '7.2cqw',
    'font.h1.weight': '600',
    'font.h1.line': '1.1',
    'font.body.family': "'Nunito', 'Segoe UI', sans-serif",
    'font.body.size': '3.9cqw',
    'font.label.family': "'Pixelify Sans', monospace",
    'page.radius': '3cqw',
    'page.pattern': 'dots',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"●"',
    'object.sticky.bg': '#ffde00',
    'object.sticky.text': '#1e2230',
    'object.sticky.shadow': '0.7cqw 0.7cqw 0 #1e2230'
  },
  sample: {
    title: 'Field Journal',
    subtitle: 'day 12',
    bullets: ['Mossling', 'Pebbit', '??? ×4'],
    sticky: 'Found 2 of 6'
  }
}
