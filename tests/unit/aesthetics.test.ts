import { describe, expect, it } from 'vitest'
import { AESTHETICS, getAesthetic } from '../../src/renderer/src/features/aesthetics/presets'
import { toCssVars, tokenToCssVar } from '../../src/renderer/src/themes/toCssVars'

// WCAG relative luminance / contrast ratio
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number)
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi as number) + 0.05) / ((lo as number) + 0.05)
}

const REQUIRED_TOKENS = [
  'color.page-bg',
  'color.text',
  'color.heading',
  'color.accent',
  'color.accent-2',
  'color.border',
  'font.h1.family',
  'font.h1.size',
  'font.h1.weight',
  'font.h1.line',
  'font.body.family',
  'font.body.size',
  'page.radius',
  'page.pattern',
  'decor.frame',
  'decor.divider',
  'decor.bullet',
  'object.sticky.bg',
  'object.sticky.text',
  'object.sticky.shadow'
]

describe('toCssVars', () => {
  it('maps token paths to --muse-* custom properties', () => {
    expect(tokenToCssVar('color.page-bg')).toBe('--muse-color-page-bg')
    expect(tokenToCssVar('font.h1.family')).toBe('--muse-font-h1-family')
  })
  it('flattens a map and skips undefined values', () => {
    expect(toCssVars({ 'color.text': '#111', 'color.accent': undefined })).toEqual({
      '--muse-color-text': '#111'
    })
  })
})

describe('aesthetic previews', () => {
  it('has the six requested aesthetics with unique ids', () => {
    expect(AESTHETICS).toHaveLength(6)
    expect(new Set(AESTHETICS.map((a) => a.id)).size).toBe(6)
  })

  it.each(AESTHETICS.map((a) => [a.name, a] as const))(
    '%s defines every required token',
    (_n, a) => {
      for (const path of REQUIRED_TOKENS) expect(a.tokens[path], `${a.id}: ${path}`).toBeTruthy()
    }
  )

  it.each(AESTHETICS.map((a) => [a.name, a] as const))(
    '%s is readable (WCAG contrast)',
    (_n, a) => {
      const t = a.tokens
      expect(contrast(t['color.text']!, t['color.page-bg']!), 'body text').toBeGreaterThanOrEqual(
        4.5
      )
      expect(
        contrast(t['color.heading']!, t['color.page-bg']!),
        'heading (large text)'
      ).toBeGreaterThanOrEqual(3)
      expect(
        contrast(t['object.sticky.text']!, t['object.sticky.bg']!),
        'sticky note'
      ).toBeGreaterThanOrEqual(4.5)
    }
  )

  it.each(AESTHETICS.map((a) => [a.name, a] as const))(
    '%s palette comes from its own tokens',
    (_n, a) => {
      for (const color of a.palette) {
        expect(Object.values(a.tokens).map((v) => v?.toLowerCase())).toContain(color.toLowerCase())
      }
    }
  )

  it('getAesthetic finds by id and throws for unknown ids', () => {
    expect(getAesthetic('pixel-arcade').name).toBe('Pixel Arcade')
    expect(() => getAesthetic('nope')).toThrow(/Unknown aesthetic/)
  })
})
