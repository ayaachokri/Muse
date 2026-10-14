import { describe, expect, it } from 'vitest'
import { CATALOG_PATHS, TOKEN_CATALOG, TOKEN_DEFAULTS } from '../../src/renderer/src/themes/catalog'
import { bestTextColor, contrastRatio, isHexColor } from '../../src/renderer/src/themes/contrast'
import { fontFactor, HEADING_FONTS, scaleCqw } from '../../src/renderer/src/themes/fonts'
import { resetTokens, resolveTokens, withReadableText } from '../../src/renderer/src/themes/resolve'
import { firstFamily, toCssVars, tokenToCssVar } from '../../src/renderer/src/themes/toCssVars'

describe('contrast helpers', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
    expect(contrastRatio('#fff', '#fff')).toBeCloseTo(1, 5)
  })
  it('accepts 3-digit hex and rejects junk', () => {
    expect(isHexColor('#abc')).toBe(true)
    expect(isHexColor('red')).toBe(false)
    expect(() => contrastRatio('red', '#fff')).toThrow()
  })
  it('bestTextColor always yields a readable pair', () => {
    for (const bg of [
      '#ffe680',
      '#9fcf95',
      '#262e6e',
      '#000000',
      '#ffffff',
      '#ff9e8a',
      '#1f6feb'
    ]) {
      expect(contrastRatio(bestTextColor(bg), bg), bg).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('resolveTokens (the cascade)', () => {
  it('fills every catalog token even from an empty preset', () => {
    const out = resolveTokens({})
    for (const def of TOKEN_CATALOG) expect(out[def.path], def.path).toBe(def.default)
  })
  it('orders layers: defaults < preset < overrides', () => {
    const out = resolveTokens(
      { 'color.text': '#111111', 'color.accent': '#222222' },
      { 'color.accent': '#333333' }
    )
    expect(out['color.text']).toBe('#111111')
    expect(out['color.accent']).toBe('#333333')
    expect(out['color.border']).toBe(TOKEN_DEFAULTS['color.border'])
  })
  it('expands references, including chains', () => {
    const out = resolveTokens({
      'color.heading': '{color.accent}',
      'color.accent': '{color.border}',
      'color.border': '#abcdef'
    })
    expect(out['color.heading']).toBe('#abcdef')
  })
  it('is cycle-safe and survives unknown references', () => {
    const out = resolveTokens({
      'color.text': '{color.heading}',
      'color.heading': '{color.text}',
      'color.accent': '{nope.nothing}'
    })
    expect(typeof out['color.text']).toBe('string')
    expect(out['color.accent']).toBeTruthy()
  })
  it('does not mutate its inputs', () => {
    const preset = { 'color.text': '#111111' }
    const overrides = { 'color.accent': '#222222' }
    resolveTokens(preset, overrides)
    expect(preset).toEqual({ 'color.text': '#111111' })
    expect(overrides).toEqual({ 'color.accent': '#222222' })
  })
})

describe('user overrides', () => {
  it('withReadableText derives a readable text color for a new highlight / sticky', () => {
    const next = withReadableText({ 'color.highlight': '#ffe066', 'object.sticky.bg': '#262e6e' })
    expect(contrastRatio(next['color.highlight-text']!, '#ffe066')).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(next['object.sticky.text']!, '#262e6e')).toBeGreaterThanOrEqual(4.5)
  })
  it('drops derived text colors when the background override is gone', () => {
    const next = withReadableText({ 'color.highlight-text': '#000000' })
    expect(next['color.highlight-text']).toBeUndefined()
  })
  it('resetTokens removes only the named tokens', () => {
    expect(resetTokens({ 'color.text': '#1', 'color.accent': '#2' }, ['color.text'])).toEqual({
      'color.accent': '#2'
    })
  })
})

describe('fonts + css vars', () => {
  it('maps paths to --muse-* variables and extracts first families', () => {
    expect(tokenToCssVar('font.h1.family')).toBe('--muse-font-h1-family')
    expect(toCssVars({ 'color.text': '#111' })).toEqual({ '--muse-color-text': '#111' })
    expect(firstFamily("'Press Start 2P', monospace")).toBe('Press Start 2P')
    expect(firstFamily('Georgia, serif')).toBe('Georgia')
  })
  it('keeps swapped headings a similar apparent size', () => {
    expect(fontFactor("'Press Start 2P', monospace")).toBeLessThan(1)
    expect(fontFactor('Unknown, serif')).toBe(1)
    expect(scaleCqw('10cqw', 0.5)).toBe('5.00cqw')
    expect(scaleCqw('2rem', 0.5)).toBe('2rem')
    expect(HEADING_FONTS.length).toBeGreaterThanOrEqual(8)
  })
  it('catalog paths are unique', () => {
    expect(CATALOG_PATHS.size).toBe(TOKEN_CATALOG.length)
  })
})
