import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOG_PATHS } from '../../src/renderer/src/themes/catalog'
import { bestTextColor, contrastRatio } from '../../src/renderer/src/themes/contrast'
import {
  AESTHETICS,
  PLANNED_AESTHETIC_COUNT,
  getAesthetic
} from '../../src/renderer/src/themes/presets'
import { resolveTokens } from '../../src/renderer/src/themes/resolve'
import { firstFamily } from '../../src/renderer/src/themes/toCssVars'

const fontsCss = readFileSync('src/renderer/src/design-system/fonts.css', 'utf8')
const bundled = new Set(
  [...fontsCss.matchAll(/font-family:\s*'([^']+)'/g)].map((m) => m[1] as string)
)
// Families that resolve to fonts already on Windows / generic stacks
const SYSTEM = new Set([
  'Georgia',
  'system-ui',
  'ui-monospace',
  'Consolas',
  'Segoe UI',
  'Yu Mincho',
  'Times New Roman',
  'Segoe Script'
])

const each = AESTHETICS.map((a) => [a.name, a] as const)

describe('aesthetic registry', () => {
  it('has unique ids and sensible counts', () => {
    expect(new Set(AESTHETICS.map((a) => a.id)).size).toBe(AESTHETICS.length)
    expect(AESTHETICS.length).toBe(PLANNED_AESTHETIC_COUNT)
    expect(PLANNED_AESTHETIC_COUNT).toBe(14)
  })
  it('art-directed aesthetics declare a specimen; drafts do not', () => {
    for (const a of AESTHETICS) expect(Boolean(a.specimen), a.id).toBe(a.status === 'art-directed')
  })
  it('every one of the 14 planned aesthetics is art-directed', () => {
    expect(AESTHETICS.every((a) => a.status === 'art-directed')).toBe(true)
    expect(AESTHETICS.map((a) => a.id).sort()).toEqual([
      'art-studio',
      'chinese-inspired',
      'cosmic-muse',
      'cs-digital-lab',
      'dark-academia',
      'forest',
      'japanese-inspired',
      'music-inspired',
      'ocean',
      'pixel-retro',
      'soft-minimalism',
      'sweet-kawaii',
      'trainer-quest',
      'y2k'
    ])
  })
  it('the fan-inspired preset carries an unaffiliated notice', () => {
    expect(getAesthetic('trainer-quest').notice).toMatch(/not affiliated/i)
  })
  it('getAesthetic finds by id and throws for unknown ids', () => {
    expect(getAesthetic('pixel-retro').name).toBe('Pixel / Retro Gaming')
    expect(() => getAesthetic('nope')).toThrow(/Unknown aesthetic/)
  })
})

describe.each(each)('%s', (_name, a) => {
  const t = resolveTokens(a.tokens)

  it('only sets tokens that exist in the catalog (no typos)', () => {
    for (const path of Object.keys(a.tokens)) expect(CATALOG_PATHS.has(path), path).toBe(true)
  })
  it('is readable (WCAG contrast)', () => {
    expect(
      contrastRatio(t['color.text']!, t['color.page-bg']!),
      'body text'
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrastRatio(t['color.text-muted']!, t['color.page-bg']!),
      'muted text'
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrastRatio(t['color.heading']!, t['color.page-bg']!),
      'heading'
    ).toBeGreaterThanOrEqual(3)
    expect(
      contrastRatio(t['object.sticky.text']!, t['object.sticky.bg']!),
      'sticky note'
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrastRatio(t['color.highlight-text']!, t['color.highlight']!),
      'highlight'
    ).toBeGreaterThanOrEqual(4.5)
  })
  it("the stage caption is readable on this aesthetic's desk", () => {
    const desk = t['color.desk-bg']!
    expect(contrastRatio(bestTextColor(desk, '#2b2622', '#e8e2d4'), desk)).toBeGreaterThanOrEqual(
      4.5
    )
  })
  it('names only fonts that are bundled (or standard system fonts)', () => {
    for (const path of ['font.h1.family', 'font.body.family', 'font.label.family']) {
      const family = firstFamily(t[path]!)
      expect(bundled.has(family) || SYSTEM.has(family), `${path}: ${family}`).toBe(true)
    }
  })
  it('palette tokens exist and are hex colors', () => {
    expect(a.paletteTokens.length).toBeGreaterThanOrEqual(4)
    for (const p of a.paletteTokens) expect(t[p], p).toMatch(/^#[0-9a-f]{6}$/i)
  })
  it('has copy for the preview', () => {
    expect(a.materials.length).toBeGreaterThanOrEqual(3)
    expect(a.sample.bullets.length).toBeGreaterThanOrEqual(2)
  })
})
