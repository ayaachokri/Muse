import type { AestheticPreset } from '../types'

export const musicInspired: AestheticPreset = {
  id: 'music-inspired',
  name: 'Music Inspired',
  spineLabel: 'Music',
  tagline: 'An album sleeve with a record peeking out, a numbered tracklist and a ticket stub.',
  category: 'Music',
  status: 'art-directed',
  specimen: 'music',
  sticker: 'vinyl',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Generated album-cover artwork',
    'Vinyl record with grooves',
    'Numbered tracklist with durations',
    'Waveform strip and a ticket-stub sticky'
  ],
  tokens: {
    'color.desk-bg': '#08070c',
    'color.page-bg': '#14121a',
    'color.text': '#f4efe6',
    'color.text-muted': '#b9b2c4',
    'color.heading': '#ff4d8d',
    'color.accent': '#ffd166',
    'color.accent-2': '#06d6a0',
    'color.border': '#3a3446',
    'color.highlight': '#ff4d8d',
    'color.highlight-text': '#14121a',
    'font.h1.family': "'Bebas Neue', Impact, sans-serif",
    'font.h1.size': '17cqw',
    'font.h1.weight': '400',
    'font.h1.line': '0.92',
    'font.body.family': "'Space Grotesk', 'Segoe UI', sans-serif",
    'font.body.size': '3.9cqw',
    'font.label.family': "'Space Grotesk', 'Segoe UI', sans-serif",
    'page.radius': '0.8cqw',
    'page.pattern': 'grid',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"♪"',
    'object.sticky.bg': '#ffd166',
    'object.sticky.text': '#14121a',
    'object.sticky.shadow': '0.6cqw 0.8cqw 0 rgb(0 0 0 / 0.45)'
  },
  sample: {
    title: 'Late Night Sessions',
    subtitle: 'side A',
    bullets: ['Blue Hour', 'Slow Burn', 'After the Encore'],
    sticky: 'ADMIT ONE'
  }
}
