import type { AestheticPreset } from '../types'

export const sweetKawaii: AestheticPreset = {
  id: 'sweet-kawaii',
  name: 'Sweet & Kawaii',
  spineLabel: 'Sweet & Kawaii',
  tagline: 'A pastel scrapbook page — washi tape, a polaroid, a cloud friend and heart checkboxes.',
  category: 'Cute',
  status: 'art-directed',
  specimen: 'kawaii',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Striped washi tape',
    'Polaroid with a tiny illustration',
    'Cloud mascot sticker',
    'Heart checkboxes and handwritten notes'
  ],
  tokens: {
    'color.desk-bg': '#f3e2ec',
    'color.page-bg': '#fff5fa',
    'color.text': '#5a4a6a',
    'color.text-muted': '#74648a',
    'color.heading': '#d9569a',
    'color.accent': '#b79af0',
    'color.accent-2': '#8fd8e8',
    'color.border': '#f2b8d8',
    'color.highlight': '#ffd6ea',
    'color.highlight-text': '#5a4a6a',
    'font.h1.family': "'Fredoka', 'Segoe UI', sans-serif",
    'font.h1.size': '10cqw',
    'font.h1.weight': '600',
    'font.h1.line': '1.05',
    'font.body.family': "'Fredoka', 'Segoe UI', sans-serif",
    'font.body.size': '4.5cqw',
    'font.label.family': "'Caveat', 'Segoe Script', cursive",
    'page.radius': '6cqw',
    'page.pattern': 'dots',
    'decor.frame': 'dashed',
    'decor.divider': 'dashed',
    'decor.bullet': '"♡"',
    'object.sticky.bg': '#e6dafb',
    'object.sticky.text': '#4b3a6b',
    'object.sticky.shadow': '0 1.2cqw 2.6cqw rgb(183 154 240 / 0.45)'
  },
  sample: {
    title: 'Dream Journal',
    subtitle: 'little things that felt good',
    bullets: ['Cloud watching', 'Cinnamon rolls', 'Nap with the cat'],
    sticky: 'Be gentle today'
  }
}
