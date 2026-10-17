import type { AestheticPreset } from '../types'

export const ocean: AestheticPreset = {
  id: 'ocean',
  name: 'Ocean Inspired',
  spineLabel: 'Ocean',
  tagline: 'A tide log — layered waves, depth markers in the margin and a sea-glass note.',
  category: 'Coastal',
  status: 'art-directed',
  specimen: 'ocean',
  sticker: 'sparkle',
  paletteTokens: [
    'color.page-bg',
    'color.heading',
    'color.accent',
    'color.accent-2',
    'color.highlight'
  ],
  materials: [
    'Four layered wave bands',
    'Depth ruler and a tide line',
    'Sea-glass sticky note',
    'Scallop shell and rising bubbles'
  ],
  tokens: {
    'color.desk-bg': '#0b3c4d',
    'color.page-bg': '#eaf6f6',
    'color.text': '#0e3a4a',
    'color.text-muted': '#3a6270',
    'color.heading': '#0b5c73',
    'color.accent': '#1aa6b7',
    'color.accent-2': '#e7c9a0',
    'color.border': '#9fcfd3',
    'color.highlight': '#bfefe3',
    'color.highlight-text': '#0e3a4a',
    'font.h1.family': "'Young Serif', Georgia, serif",
    'font.h1.size': '10.4cqw',
    'font.h1.weight': '400',
    'font.h1.line': '1.05',
    'font.body.family': "'Nunito', 'Segoe UI', sans-serif",
    'font.body.size': '4.3cqw',
    'font.label.family': "'Nunito', 'Segoe UI', sans-serif",
    'page.radius': '2.4cqw',
    'page.pattern': 'none',
    'decor.frame': 'none',
    'decor.divider': 'thin',
    'decor.bullet': '"○"',
    'object.sticky.bg': '#cdebe8',
    'object.sticky.text': '#0e3a4a',
    'object.sticky.shadow': '0 1cqw 2.4cqw rgb(11 60 77 / 0.25)'
  },
  sample: {
    title: 'Tide Log',
    subtitle: 'low tide 06:42 · north cove',
    bullets: ['Collect blue glass', 'Count the tide pools', 'Dry the salt-stiff shirt'],
    sticky: 'Back by high tide'
  }
}
