import type { TokenMap } from '@shared/model/tokens'

export type StickerName = 'pixel-heart' | 'sakura' | 'sparkle' | 'wax-seal' | 'vinyl' | 'prompt'

/**
 * VISUAL PREVIEW DATA ONLY. These six entries describe how each aesthetic *looks* in the gallery.
 * They are not yet applicable presets: the theme engine arrives in Phase 6.
 * Token paths follow docs/DATA_MODEL.md §5 so they can graduate into real presets unchanged.
 */
export interface AestheticPreview {
  id: string
  name: string
  tagline: string
  category: string
  tokens: TokenMap
  sticker: StickerName
  sample: {
    title: string
    subtitle?: string
    bullets: string[]
    code?: string[]
    sticky: string
  }
  /** Human-readable font list shown on the card. */
  fonts: string
  /** Colors shown as swatches on the card (taken from `tokens`). */
  palette: string[]
}

export const AESTHETICS: AestheticPreview[] = [
  {
    id: 'pixel-arcade',
    name: 'Pixel Arcade',
    tagline: 'Retro gaming — chunky pixels, hard shadows, coin-op energy.',
    category: 'Retro',
    sticker: 'pixel-heart',
    fonts: 'Press Start 2P · Pixelify Sans',
    palette: ['#1B1C33', '#FFCD75', '#41A6F6', '#B13E53'],
    tokens: {
      'color.page-bg': '#1B1C33',
      'color.text': '#F2F0E6',
      'color.heading': '#FFCD75',
      'color.accent': '#41A6F6',
      'color.accent-2': '#B13E53',
      'color.border': '#41A6F6',
      'font.h1.family': "'Press Start 2P', monospace",
      'font.h1.size': '5.6cqw',
      'font.h1.weight': '400',
      'font.h1.line': '1.5',
      'font.body.family': "'Pixelify Sans', monospace",
      'font.body.size': '4.8cqw',
      'page.radius': '0',
      'page.pattern': 'dither',
      'decor.frame': 'pixel',
      'decor.divider': 'pixel',
      'decor.bullet': '"■"',
      'object.sticky.bg': '#FFCD75',
      'object.sticky.text': '#1B1C33',
      'object.sticky.shadow': '1.2cqw 1.2cqw 0 #B13E53'
    },
    sample: {
      title: 'QUEST LOG',
      subtitle: 'World 3 — The Deadlock Dragon',
      bullets: ['Collect 3 gold coins', 'Rescue the party', 'Save at the inn'],
      sticky: 'LEVEL UP!'
    }
  },
  {
    id: 'washi-kyoto',
    name: 'Washi & Kyoto',
    tagline: 'Japanese stationery — quiet paper, ruled lines, a touch of sakura.',
    category: 'Japanese',
    sticker: 'sakura',
    fonts: 'Shippori Mincho · system JP',
    palette: ['#F7F3EA', '#264653', '#C8372D', '#E8A7B4'],
    tokens: {
      'color.page-bg': '#F7F3EA',
      'color.text': '#2A2A2E',
      'color.heading': '#264653',
      'color.accent': '#C8372D',
      'color.accent-2': '#E8A7B4',
      'color.border': '#CFC4B0',
      'font.h1.family': "'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif",
      'font.h1.size': '8cqw',
      'font.h1.weight': '700',
      'font.h1.line': '1.2',
      'font.body.family': "'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif",
      'font.body.size': '4.3cqw',
      'page.radius': '0.8cqw',
      'page.pattern': 'lines',
      'decor.frame': 'hairline',
      'decor.divider': 'thin',
      'decor.bullet': '"❀"',
      'object.sticky.bg': '#FBE3E6',
      'object.sticky.text': '#4A2B33',
      'object.sticky.shadow': '0.4cqw 0.8cqw 1.8cqw rgb(60 40 20 / 0.18)'
    },
    sample: {
      title: 'Spring Notebook',
      subtitle: '春の手帳',
      bullets: ['Cherry blossom walk', 'Buy washi tape', 'Write to Haruka'],
      sticky: 'Tea at four'
    }
  },
  {
    id: 'cotton-dream',
    name: 'Cotton Dream',
    tagline: 'Soft pastel — cute, dreamy and gentle on the eyes.',
    category: 'Cute',
    sticker: 'sparkle',
    fonts: 'Fredoka',
    palette: ['#FFF5FA', '#D9569A', '#B79AF0', '#8FD8E8'],
    tokens: {
      'color.page-bg': '#FFF5FA',
      'color.text': '#5A4A6A',
      'color.heading': '#D9569A',
      'color.accent': '#B79AF0',
      'color.accent-2': '#8FD8E8',
      'color.border': '#F2B8D8',
      'font.h1.family': "'Fredoka', 'Segoe UI', sans-serif",
      'font.h1.size': '8.4cqw',
      'font.h1.weight': '600',
      'font.h1.line': '1.1',
      'font.body.family': "'Fredoka', 'Segoe UI', sans-serif",
      'font.body.size': '4.7cqw',
      'page.radius': '6cqw',
      'page.pattern': 'dots',
      'decor.frame': 'dashed',
      'decor.divider': 'dashed',
      'decor.bullet': '"♡"',
      'object.sticky.bg': '#E6DAFB',
      'object.sticky.text': '#4B3A6B',
      'object.sticky.shadow': '0 1.2cqw 2.6cqw rgb(183 154 240 / 0.45)'
    },
    sample: {
      title: 'Dream Journal',
      subtitle: 'little things that felt good',
      bullets: ['Cloud watching', 'Cinnamon rolls', 'Nap with the cat'],
      sticky: 'Be gentle today'
    }
  },
  {
    id: 'dark-academia',
    name: 'Dark Academia',
    tagline: 'Parchment, ink and brass — a candlelit library.',
    category: 'Academia',
    sticker: 'wax-seal',
    fonts: 'Cormorant Garamond',
    palette: ['#E9DFC7', '#5B1F1F', '#7A2E2E', '#B08D57'],
    tokens: {
      'color.page-bg': '#E9DFC7',
      'color.text': '#2A2118',
      'color.heading': '#5B1F1F',
      'color.accent': '#7A2E2E',
      'color.accent-2': '#B08D57',
      'color.border': '#7A5C3A',
      'font.h1.family': "'Cormorant Garamond', Georgia, serif",
      'font.h1.size': '9.4cqw',
      'font.h1.weight': '700',
      'font.h1.line': '1.05',
      'font.body.family': "'Cormorant Garamond', Georgia, serif",
      'font.body.size': '5.2cqw',
      'page.radius': '0.6cqw',
      'page.pattern': 'paper-noise',
      'decor.frame': 'double',
      'decor.divider': 'ornament',
      'decor.bullet': '"◆"',
      'object.sticky.bg': '#D9C79D',
      'object.sticky.text': '#2A2118',
      'object.sticky.shadow': '0.5cqw 0.9cqw 1.8cqw rgb(40 25 10 / 0.35)'
    },
    sample: {
      title: 'Notes on Rhetoric',
      subtitle: 'Michaelmas term · Book II',
      bullets: ['Ethos, pathos, logos', 'Return the library volume', 'Ink the margins'],
      sticky: 'Office hours, Thurs.'
    }
  },
  {
    id: 'studio-sketchbook',
    name: 'Studio Sketchbook',
    tagline: 'Music and art — loud colors, paint blobs and vinyl nights.',
    category: 'Music & Art',
    sticker: 'vinyl',
    fonts: 'DM Serif Display · Caveat',
    palette: ['#FBF8F1', '#E4572E', '#17BEBB', '#FFC914'],
    tokens: {
      'color.page-bg': '#FBF8F1',
      'color.text': '#2D2A32',
      'color.heading': '#E4572E',
      'color.accent': '#17BEBB',
      'color.accent-2': '#FFC914',
      'color.border': '#2D2A32',
      'font.h1.family': "'DM Serif Display', Georgia, serif",
      'font.h1.size': '9cqw',
      'font.h1.weight': '400',
      'font.h1.line': '1.05',
      'font.body.family': "'Caveat', 'Segoe Script', cursive",
      'font.body.size': '6.4cqw',
      'page.radius': '1.2cqw',
      'page.pattern': 'blobs',
      'decor.frame': 'none',
      'decor.divider': 'brush',
      'decor.bullet': '"♪"',
      'object.sticky.bg': '#FFE066',
      'object.sticky.text': '#2D2A32',
      'object.sticky.shadow': '0.6cqw 1cqw 1.8cqw rgb(45 42 50 / 0.25)'
    },
    sample: {
      title: 'Studio Sketchbook',
      subtitle: 'cobalt, coral & late-night jazz',
      bullets: ['Mix a loud teal', 'Cover art for track 4', 'Gig poster sketch'],
      sticky: 'Paint something loud!'
    }
  },
  {
    id: 'terminal-notes',
    name: 'Terminal Notes',
    tagline: 'Computer science — monospace, graph paper and code blocks.',
    category: 'Tech',
    sticker: 'prompt',
    fonts: 'JetBrains Mono',
    palette: ['#0D1117', '#58A6FF', '#3FB950', '#F78166'],
    tokens: {
      'color.page-bg': '#0D1117',
      'color.text': '#C9D1D9',
      'color.heading': '#58A6FF',
      'color.accent': '#3FB950',
      'color.accent-2': '#F78166',
      'color.border': '#30363D',
      'font.h1.family': "'JetBrains Mono', Consolas, monospace",
      'font.h1.size': '6.6cqw',
      'font.h1.weight': '700',
      'font.h1.line': '1.2',
      'font.body.family': "'JetBrains Mono', Consolas, monospace",
      'font.body.size': '3.9cqw',
      'page.radius': '1.4cqw',
      'page.pattern': 'graph',
      'decor.frame': 'hairline',
      'decor.divider': 'mono',
      'decor.bullet': '">"',
      'object.sticky.bg': '#161B22',
      'object.sticky.text': '#F78166',
      'object.sticky.shadow': '0 0 0 0.3cqw #F78166'
    },
    sample: {
      title: 'Operating Systems',
      subtitle: '// week 3 — concurrency',
      bullets: ['4 conditions of deadlock', 'Banker’s algorithm'],
      code: ['mutex.lock();', 'critical_section();', 'mutex.unlock();'],
      sticky: 'TODO: review paging'
    }
  }
]

export const getAesthetic = (id: string): AestheticPreview => {
  const found = AESTHETICS.find((a) => a.id === id)
  if (!found) throw new Error(`Unknown aesthetic: ${id}`)
  return found
}
