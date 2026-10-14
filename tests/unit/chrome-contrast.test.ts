import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../../src/renderer/src/themes/contrast'

const css = readFileSync('src/renderer/src/design-system/tokens.css', 'utf8')

/** Hex-valued custom properties declared in the block that starts with `selector`. */
function palette(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  if (start < 0) throw new Error(`Selector not found: ${selector}`)
  const open = css.indexOf('{', start)
  const close = css.indexOf('\n}', open)
  const block = css.slice(open, close)
  return Object.fromEntries(
    [...block.matchAll(/--ui-([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map((m) => [
      m[1] as string,
      m[2] as string
    ])
  )
}

const THEMES = {
  paper: palette(":root[data-theme='paper']"),
  ink: palette(":root[data-theme='ink']")
}

/** [foreground, background, minimum ratio, what it is] */
const PAIRS: [string, string, number, string][] = [
  ['text', 'bg', 4.5, 'body text on the page'],
  ['text', 'surface', 4.5, 'text on panels'],
  ['text', 'surface-raised', 4.5, 'text on cards'],
  ['text-muted', 'bg', 4.5, 'secondary text'],
  ['text-muted', 'surface', 4.5, 'secondary text on panels'],
  ['text-muted', 'surface-raised', 4.5, 'secondary text on cards'],
  ['text-muted', 'surface-sunken', 4.5, 'secondary text in wells'],
  ['text-faint', 'bg', 4.5, 'tertiary text'],
  ['text-faint', 'surface', 4.5, 'tertiary text on panels'],
  ['text-faint', 'surface-raised', 4.5, 'tertiary text on cards'],
  ['accent-contrast', 'accent', 4.5, 'primary button label'],
  ['accent-strong', 'accent-soft', 4.5, 'accent badge'],
  ['accent', 'bg', 4.5, 'accent labels on the page'],
  ['success', 'success-soft', 4.5, 'success badge'],
  ['warning', 'warning-soft', 4.5, 'warning badge'],
  ['danger', 'bg', 4.5, 'error text'],
  ['cover-text', 'cover', 4.5, 'cover wordmark / active text'],
  ['cover-muted', 'cover', 4.5, 'cover tagline and headings'],
  ['cover-muted', 'cover-raised', 4.5, 'inactive tab label'],
  ['cover-text', 'cover-hover', 4.5, 'hovered tab label'],
  ['foil', 'cover', 4.5, 'foil lettering'],
  ['focus-ring', 'bg', 3, 'focus ring against the page (UI boundary)']
]

describe('chrome themes', () => {
  it('Paper and Ink define exactly the same color tokens', () => {
    expect(Object.keys(THEMES.ink).sort()).toEqual(Object.keys(THEMES.paper).sort())
  })

  describe.each(Object.entries(THEMES))('%s', (_name, p) => {
    it.each(PAIRS)('%s on %s ≥ %s (%s)', (fg, bg, min) => {
      expect(p[fg], `--ui-${fg} missing`).toBeDefined()
      expect(p[bg], `--ui-${bg} missing`).toBeDefined()
      expect(contrastRatio(p[fg]!, p[bg]!)).toBeGreaterThanOrEqual(min)
    })
  })
})
