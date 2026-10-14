import type { AestheticPreset } from '../types'

export const pixelRetro: AestheticPreset = {
  id: 'pixel-retro',
  name: 'Pixel / Retro Gaming',
  spineLabel: 'Pixel Quest',
  tagline: 'A game screen for your notes — HUD, inventory slots and a dialogue box.',
  category: 'Retro gaming',
  status: 'art-directed',
  specimen: 'pixel',
  sticker: 'pixel-heart',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'HP bar and coin counter HUD',
    'Pixel-sprite inventory slots',
    'Dialogue box with a blinking prompt',
    'Stepped pixel frame'
  ],
  tokens: {
    'color.desk-bg': '#0e0f1f',
    'color.page-bg': '#1b1c33',
    'color.text': '#f2f0e6',
    'color.text-muted': '#a9accb',
    'color.heading': '#ffcd75',
    'color.accent': '#41a6f6',
    'color.accent-2': '#e0556f',
    'color.border': '#41a6f6',
    'color.highlight': '#ffcd75',
    'color.highlight-text': '#1b1c33',
    'font.h1.family': "'Press Start 2P', monospace",
    'font.h1.size': '5.2cqw',
    'font.h1.weight': '400',
    'font.h1.line': '1.5',
    'font.body.family': "'Pixelify Sans', monospace",
    'font.body.size': '4.6cqw',
    'font.label.family': "'Press Start 2P', monospace",
    'page.radius': '0',
    'page.pattern': 'dither',
    'decor.frame': 'pixel',
    'decor.divider': 'pixel',
    'decor.bullet': '"■"',
    'object.sticky.bg': '#ffcd75',
    'object.sticky.text': '#1b1c33',
    'object.sticky.shadow': '1.2cqw 1.2cqw 0 #e0556f'
  },
  sample: {
    title: 'QUEST LOG',
    subtitle: 'World 3 — The Deadlock Dragon',
    bullets: ['Collect 3 gold coins', 'Rescue the party', 'Save at the inn'],
    sticky: 'LEVEL UP!'
  }
}
