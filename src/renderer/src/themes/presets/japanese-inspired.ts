import type { AestheticPreset } from '../types'

export const japaneseInspired: AestheticPreset = {
  id: 'japanese-inspired',
  name: 'Japanese Inspired',
  spineLabel: 'Washi & Kyoto',
  tagline: 'Stationery calm — a vertical title, a red seal, washi tape and a manuscript grid.',
  category: 'Japanese',
  status: 'art-directed',
  specimen: 'japanese',
  sticker: 'sakura',
  paletteTokens: ['color.page-bg', 'color.heading', 'color.accent', 'color.accent-2'],
  materials: [
    'Vertical title column with a hanko seal',
    'Genkō-yōshi manuscript grid',
    'Washi tape and a sakura sticker',
    'Tall paper-strip sticky note'
  ],
  tokens: {
    'color.desk-bg': '#ddd5c4',
    'color.page-bg': '#f7f3ea',
    'color.text': '#2a2a2e',
    'color.text-muted': '#5f5a55',
    'color.heading': '#264653',
    'color.accent': '#c8372d',
    'color.accent-2': '#e8a7b4',
    'color.border': '#cfc4b0',
    'color.highlight': '#f6d5d8',
    'color.highlight-text': '#2a2a2e',
    'font.h1.family': "'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif",
    'font.h1.size': '8cqw',
    'font.h1.weight': '700',
    'font.h1.line': '1.2',
    'font.body.family': "'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif",
    'font.body.size': '4.3cqw',
    'font.label.family': "'Shippori Mincho', 'Yu Mincho', serif",
    'page.radius': '0.8cqw',
    'page.pattern': 'lines',
    'decor.frame': 'hairline',
    'decor.divider': 'thin',
    'decor.bullet': '"❀"',
    'object.sticky.bg': '#fbe3e6',
    'object.sticky.text': '#4a2b33',
    'object.sticky.shadow': '0.4cqw 0.8cqw 1.8cqw rgb(60 40 20 / 0.18)'
  },
  sample: {
    title: 'Spring Notebook',
    subtitle: '春の手帳',
    bullets: ['Cherry blossom walk', 'Buy washi tape', 'Write to Haruka'],
    sticky: 'Tea at four'
  }
}
