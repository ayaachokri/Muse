import type { AestheticPreset } from '../types'

export const y2k: AestheticPreset = {
  id: 'y2k',
  name: 'Y2K',
  spineLabel: 'Y2K',
  tagline:
    'Chrome-bevel desktop windows, a holographic CD-ROM and a progress bar that never finishes.',
  category: 'Digital nostalgia',
  status: 'art-directed',
  specimen: 'y2k',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Bevelled OS windows with gradient title bars',
    'Holographic CD-ROM sticker',
    'Segmented progress bar',
    'Pixel cursor and starburst'
  ],
  tokens: {
    'color.desk-bg': '#1a1446',
    'color.page-bg': '#dce6ff',
    'color.text': '#17193a',
    'color.text-muted': '#434873',
    'color.heading': '#2a2fd0',
    'color.accent': '#ff3fa4',
    'color.accent-2': '#19c5e8',
    'color.border': '#7f8ad8',
    'color.highlight': '#fff35c',
    'color.highlight-text': '#17193a',
    'font.h1.family': "'Michroma', 'Segoe UI', sans-serif",
    'font.h1.size': '4.9cqw',
    'font.h1.weight': '400',
    'font.h1.line': '1.2',
    'font.body.family': "'Pixelify Sans', monospace",
    'font.body.size': '4.6cqw',
    'font.label.family': "'Pixelify Sans', monospace",
    'page.radius': '1.2cqw',
    'page.pattern': 'grid',
    'decor.frame': 'none',
    'decor.divider': 'pixel',
    'decor.bullet': '"▪"',
    'object.sticky.bg': '#f3f6ff',
    'object.sticky.text': '#17193a',
    'object.sticky.shadow': '0.8cqw 0.8cqw 0 #ff3fa4'
  },
  sample: {
    title: 'CYBER DIARY',
    subtitle: 'saved 11:59 pm',
    bullets: ['Burn the mixtape', 'Buy glitter gel pens', 'Learn HTML (finally)'],
    sticky: 'to do: mixtape'
  }
}
