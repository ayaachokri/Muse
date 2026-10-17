import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dispatch, type DispatchContext } from '../../src/main/ipc/dispatch'
import { TITLE_BAR_COLORS } from '../../src/shared/chrome'
import { Channels } from '../../src/shared/ipc/channels'
import { contrastRatio } from '../../src/renderer/src/themes/contrast'

const css = readFileSync('src/renderer/src/design-system/tokens.css', 'utf8')
function uiBg(selector: string): string {
  const start = css.indexOf(selector)
  const block = css.slice(css.indexOf('{', start), css.indexOf('\n}', start))
  return /--ui-bg:\s*(#[0-9a-fA-F]{6})/.exec(block)![1]!.toLowerCase()
}

describe('custom title bar colors', () => {
  it.each([
    ['paper', ":root[data-theme='paper']"],
    ['ink', ":root[data-theme='ink']"]
  ] as const)('%s: the native buttons sit on exactly the page color', (theme, selector) => {
    expect(TITLE_BAR_COLORS[theme].color.toLowerCase()).toBe(uiBg(selector))
  })
  it.each(['paper', 'ink'] as const)('%s: the window-button symbols are readable', (theme) => {
    const { color, symbolColor } = TITLE_BAR_COLORS[theme]
    expect(contrastRatio(symbolColor, color)).toBeGreaterThanOrEqual(7)
  })
})

describe('window:applyTheme validation', () => {
  const ctx: DispatchContext = { senderUrl: 'app://ok', isTrusted: () => true }
  it('accepts a valid theme', async () => {
    const r = await dispatch(Channels.windowApplyTheme, ctx, { theme: 'ink' }, () => ({
      applied: true
    }))
    expect(r).toEqual({ ok: true, data: { applied: true } })
  })
  it.each([{ theme: 'neon' }, {}, 'ink', { theme: 'ink', extra: 1 }])(
    'rejects %j',
    async (payload) => {
      const r = await dispatch(Channels.windowApplyTheme, ctx, payload, () => ({ applied: true }))
      expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    }
  )
})
