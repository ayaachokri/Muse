import type { AestheticPreset } from '../types'

export const csDigitalLab: AestheticPreset = {
  id: 'cs-digital-lab',
  name: 'Computer Science / Digital Lab',
  spineLabel: 'Digital Lab',
  tagline: 'Monospace, graph paper and a code block ready to go.',
  category: 'Tech',
  status: 'draft',
  sticker: 'prompt',
  paletteTokens: ['color.page-bg', 'color.heading', 'color.accent', 'color.accent-2'],
  materials: ['Graph-paper grid', 'Monospace type', 'Code block', 'Terminal-prompt sticker'],
  tokens: {
    'color.desk-bg': '#010409',
    'color.page-bg': '#0d1117',
    'color.text': '#c9d1d9',
    'color.text-muted': '#8b949e',
    'color.heading': '#58a6ff',
    'color.accent': '#3fb950',
    'color.accent-2': '#f78166',
    'color.border': '#30363d',
    'color.highlight': '#1f6feb',
    'color.highlight-text': '#ffffff',
    'font.h1.family': "'JetBrains Mono', Consolas, monospace",
    'font.h1.size': '6.6cqw',
    'font.h1.weight': '700',
    'font.h1.line': '1.2',
    'font.body.family': "'JetBrains Mono', Consolas, monospace",
    'font.body.size': '3.9cqw',
    'font.label.family': "'JetBrains Mono', Consolas, monospace",
    'page.radius': '1.4cqw',
    'page.pattern': 'graph',
    'decor.frame': 'hairline',
    'decor.divider': 'mono',
    'decor.bullet': '">"',
    'object.sticky.bg': '#161b22',
    'object.sticky.text': '#f78166',
    'object.sticky.shadow': '0 0 0 0.3cqw #f78166'
  },
  sample: {
    title: 'Operating Systems',
    subtitle: '// week 3 — concurrency',
    bullets: ['4 conditions of deadlock', 'Banker’s algorithm'],
    code: ['mutex.lock();', 'critical_section();', 'mutex.unlock();'],
    sticky: 'TODO: review paging'
  }
}
