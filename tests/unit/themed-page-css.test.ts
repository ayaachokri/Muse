import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DIVIDER_OPTIONS,
  FRAME_OPTIONS,
  PATTERN_OPTIONS
} from '../../src/shared/model/tokenCatalog'
import { tokenToCssVar } from '../../src/renderer/src/themes/toCssVars'
import { TOKEN_CATALOG } from '../../src/shared/model/tokenCatalog'

const css = readFileSync('src/renderer/src/features/editor/ThemedPage.module.css', 'utf8')

describe('the themed page stylesheet covers the whole decoration vocabulary', () => {
  it('has a rule for every pattern the catalog offers (so a choice can never render as nothing)', () => {
    for (const p of PATTERN_OPTIONS) {
      if (p === 'none') continue
      expect(css, `pattern ${p}`).toContain(`[data-pattern='${p}']`)
    }
  })
  it('has a rule for every frame', () => {
    for (const f of FRAME_OPTIONS) {
      if (f === 'none') continue
      expect(css, `frame ${f}`).toContain(`[data-frame='${f}']`)
    }
  })
  it('has a rule for every divider', () => {
    for (const d of DIVIDER_OPTIONS) expect(css, `divider ${d}`).toContain(`[data-divider='${d}']`)
  })
  it('only uses --muse-* variables that exist (catalog tokens or derived page colours)', () => {
    const known = new Set([
      ...TOKEN_CATALOG.map((t) => tokenToCssVar(t.path)),
      '--muse-color-link',
      '--muse-color-marker',
      '--muse-color-on-marker',
      '--muse-color-code-bg'
    ])
    const used = new Set([...css.matchAll(/var\((--muse-[a-z0-9-]+)/g)].map((m) => m[1] as string))
    expect(used.size).toBeGreaterThan(10)
    for (const v of used) expect(known.has(v), v).toBe(true)
  })
  it('never uses cqw (a real page has no preview container)', () => {
    expect(css.includes('cqw')).toBe(false)
  })
})
