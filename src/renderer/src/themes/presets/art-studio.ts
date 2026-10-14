import type { AestheticPreset } from '../types'

export const artStudio: AestheticPreset = {
  id: 'art-studio',
  name: 'Art & Creative Studio',
  spineLabel: 'Art Studio',
  tagline: 'Loud color, paint blobs and a sketchbook that never sits still.',
  category: 'Art',
  status: 'draft',
  sticker: 'vinyl',
  paletteTokens: ['color.page-bg', 'color.heading', 'color.accent', 'color.accent-2'],
  materials: [
    'Watercolor blobs',
    'Display serif + handwriting',
    'Brush-stroke divider',
    'Yellow sticky'
  ],
  tokens: {
    'color.desk-bg': '#e8e2d4',
    'color.page-bg': '#fbf8f1',
    'color.text': '#2d2a32',
    'color.text-muted': '#625c68',
    'color.heading': '#e4572e',
    'color.accent': '#17bebb',
    'color.accent-2': '#ffc914',
    'color.border': '#2d2a32',
    'color.highlight': '#ffc914',
    'color.highlight-text': '#2d2a32',
    'font.h1.family': "'DM Serif Display', Georgia, serif",
    'font.h1.size': '9cqw',
    'font.h1.weight': '400',
    'font.h1.line': '1.05',
    'font.body.family': "'Caveat', 'Segoe Script', cursive",
    'font.body.size': '6.4cqw',
    'font.label.family': "'Caveat', 'Segoe Script', cursive",
    'page.radius': '1.2cqw',
    'page.pattern': 'blobs',
    'decor.frame': 'none',
    'decor.divider': 'brush',
    'decor.bullet': '"♪"',
    'object.sticky.bg': '#ffe066',
    'object.sticky.text': '#2d2a32',
    'object.sticky.shadow': '0.6cqw 1cqw 1.8cqw rgb(45 42 50 / 0.25)'
  },
  sample: {
    title: 'Studio Sketchbook',
    subtitle: 'cobalt, coral & late-night jazz',
    bullets: ['Mix a loud teal', 'Cover art for track 4', 'Gig poster sketch'],
    sticky: 'Paint something loud!'
  }
}
