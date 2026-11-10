// @vitest-environment jsdom
/// <reference lib="dom" />
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  TokenControl,
  displayValue,
  isAcceptable,
  storedValue,
  toColorInput
} from '../../src/renderer/src/features/editor/TokenControl'
import { PANEL_GROUPS } from '../../src/renderer/src/themes/inspector'
import { FONT_CHOICES, getTokenDef } from '../../src/shared/model/tokenCatalog'

let root: Root | null = null
let host: HTMLElement
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

function render(
  path: string,
  value: string,
  extra: { customized?: boolean; swatches?: string[] } = {}
) {
  const onChange = vi.fn()
  const onReset = vi.fn()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const def = getTokenDef(path)!
  act(() =>
    root!.render(
      createElement(TokenControl, {
        def,
        value,
        customized: extra.customized ?? false,
        onChange,
        onReset,
        swatches: extra.swatches
      })
    )
  )
  return { onChange, onReset, q: <T extends Element>(sel: string) => host.querySelector<T>(sel) }
}

const setValue = (
  el: HTMLInputElement | HTMLSelectElement,
  value: string,
  event: 'input' | 'change'
) => {
  const proto =
    el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  act(() => {
    el.dispatchEvent(new Event(event, { bubbles: true }))
  })
}

describe('what every control can emit is always acceptable (the UI cannot send a value main would refuse)', () => {
  const paths = PANEL_GROUPS.flatMap((g) => g.paths)
  for (const path of paths) {
    const def = getTokenDef(path)!
    const spec = def.spec
    if (spec.kind === 'length' || spec.kind === 'number') {
      it(`${path}: every slider position from min to max`, () => {
        const steps = Math.round((spec.max - spec.min) / spec.step)
        for (let i = 0; i <= steps; i++) {
          const n = spec.min + i * spec.step
          const v = storedValue(def, n)
          expect(isAcceptable(path, v), `${path} = ${v}`).toBe(true)
        }
      })
    }
    if (spec.kind === 'enum') {
      it(`${path}: every option`, () => {
        for (const o of spec.options) expect(isAcceptable(path, o), o).toBe(true)
      })
    }
    if (spec.kind === 'font') {
      it(`${path}: every font in the list`, () => {
        for (const f of FONT_CHOICES) expect(isAcceptable(path, f.stack), f.name).toBe(true)
      })
    }
  }
})

describe('helpers', () => {
  it('toColorInput gives the native colour input what it needs', () => {
    expect(toColorInput('#abc')).toBe('#aabbcc')
    expect(toColorInput('#A1B2C3')).toBe('#a1b2c3')
    expect(toColorInput('#a1b2c3d4')).toBe('#a1b2c3')
    expect(toColorInput('#abcd')).toBe('#aabbcc')
    expect(toColorInput('red')).toBe('#000000')
  })
  it('lengths in cqw are shown as the pixels the page draws', () => {
    expect(displayValue(getTokenDef('font.h1.size')!, '9.6cqw')).toBe('38px')
    expect(displayValue(getTokenDef('font.body.tracking')!, '0.02em')).toBe('0.02em')
    expect(displayValue(getTokenDef('font.body.line')!, '1.7')).toBe('1.7')
  })
  it('stored values have no floating-point noise', () => {
    const def = getTokenDef('font.h1.size')!
    expect(storedValue(def, 0.1 + 0.2 + 9)).toBe('9.3cqw')
    expect(storedValue(getTokenDef('font.body.tracking')!, 0.015)).toBe('0.015em')
  })
})

describe('colour control', () => {
  it('shows the colour, commits a valid typed hex in lowercase, ignores an invalid one', () => {
    const { q, onChange } = render('color.accent', '#b5472d')
    expect(q<HTMLInputElement>('input[type=color]')!.value).toBe('#b5472d')
    const hex = q<HTMLInputElement>('input[aria-label="Hex colour"]')!
    setValue(hex, '#2E7D32', 'input')
    expect(onChange).toHaveBeenLastCalledWith('#2e7d32')
    onChange.mockClear()
    setValue(hex, '#2e7', 'input')
    setValue(hex, 'zzz', 'input')
    expect(onChange).not.toHaveBeenCalled()
  })
  it('commits from the colour picker', () => {
    const { q, onChange } = render('color.text', '#25222a')
    setValue(q<HTMLInputElement>('input[type=color]')!, '#112233', 'input')
    expect(onChange).toHaveBeenCalledWith('#112233')
  })
  it('offers the page’s own colours as swatches', () => {
    const { q, onChange } = render('color.link', '#123456', { swatches: ['#aa0000', '#00aa00'] })
    const buttons = host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Use "]')
    expect(buttons).toHaveLength(2)
    act(() => buttons[1]!.click())
    expect(onChange).toHaveBeenCalledWith('#00aa00')
    expect(q('input[type=color]')).not.toBeNull()
  })
})

describe('sliders', () => {
  it('take their range from the spec and commit stored values', () => {
    const { q, onChange } = render('font.h1.size', '9.6cqw')
    const r = q<HTMLInputElement>('input[type=range]')!
    expect([r.min, r.max, r.step]).toEqual(['4', '18', '0.1'])
    expect(q('output')!.textContent).toBe('38px')
    setValue(r, '12', 'input')
    expect(onChange).toHaveBeenCalledWith('12cqw')
  })
  it('em lengths and plain numbers', () => {
    const a = render('font.body.tracking', '0em')
    setValue(a.q<HTMLInputElement>('input[type=range]')!, '0.02', 'input')
    expect(a.onChange).toHaveBeenCalledWith('0.02em')
    act(() => root?.unmount())
    const b = render('font.body.line', '1.7')
    setValue(b.q<HTMLInputElement>('input[type=range]')!, '1.9', 'input')
    expect(b.onChange).toHaveBeenCalledWith('1.9')
  })
  it('weights are a list of the weights that exist', () => {
    const { q, onChange } = render('font.h1.weight', '600')
    const sel = q<HTMLSelectElement>('select')!
    expect([...sel.options].map((o) => o.value)).toEqual([
      '300',
      '400',
      '500',
      '600',
      '700',
      '800',
      '900'
    ])
    setValue(sel, '700', 'change')
    expect(onChange).toHaveBeenCalledWith('700')
  })
})

describe('font control', () => {
  it('lists every bundled font and commits the exact stack', () => {
    const { q, onChange } = render(
      'font.body.family',
      "'Figtree', 'Segoe UI', system-ui, sans-serif"
    )
    const sel = q<HTMLSelectElement>('select')!
    expect([...sel.options].map((o) => o.textContent)).toEqual(FONT_CHOICES.map((f) => f.name))
    expect(sel.selectedOptions[0]!.textContent).toBe('Figtree')
    const spectral = FONT_CHOICES.find((f) => f.name === 'Spectral')!
    setValue(sel, spectral.stack, 'change')
    expect(onChange).toHaveBeenCalledWith(spectral.stack)
  })
  it('shows a font that is not in the list (a system fallback) without offering it as a choice', () => {
    const { q } = render('font.h1.family', "Georgia, 'Times New Roman', serif")
    const first = q<HTMLSelectElement>('select')!.options[0]!
    expect(first.textContent).toBe('Georgia')
    expect(first.disabled).toBe(true)
  })
  it('recognises a preset’s own variant of a stack by its family name', () => {
    const { q } = render(
      'font.h1.family',
      "'Shippori Mincho', 'Yu Mincho', 'Hiragino Mincho ProN', serif"
    )
    expect(q<HTMLSelectElement>('select')!.selectedOptions[0]!.textContent).toBe('Shippori Mincho')
  })
})

describe('choice controls', () => {
  it('few choices become pressed keys', () => {
    const { q, onChange } = render('page.shadow', 'soft')
    const keys = [...host.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')]
    expect(keys.map((k) => k.textContent)).toEqual(['none', 'soft', 'lifted', 'hard'])
    expect(keys.find((k) => k.getAttribute('aria-pressed') === 'true')!.textContent).toBe('soft')
    act(() => keys[3]!.click())
    expect(onChange).toHaveBeenCalledWith('hard')
    expect(q('select')).toBeNull()
  })
  it('many choices become a list', () => {
    const { q, onChange } = render('page.pattern', 'starfield')
    const sel = q<HTMLSelectElement>('select')!
    expect(sel.options).toHaveLength(9)
    setValue(sel, 'grid', 'change')
    expect(onChange).toHaveBeenCalledWith('grid')
  })
  it('bullets are a grid of glyphs, stored as CSS strings', () => {
    const { onChange } = render('decor.bullet', '"•"')
    const g = host.querySelector<HTMLButtonElement>('button[aria-label="Bullet ✦"]')!
    expect(g.getAttribute('aria-pressed')).toBe('false')
    act(() => g.click())
    expect(onChange).toHaveBeenCalledWith('"✦"')
  })
})

describe('"changed by you" and reset', () => {
  it('shows nothing and no reset key for an untouched property', () => {
    const { q } = render('page.radius', '1cqw')
    expect(q('[role=img]')).toBeNull()
    expect(q('button[aria-label^="Reset"]')).toBeNull()
  })
  it('marks a changed property with a dot and a labelled reset key that calls back', () => {
    const { q, onReset } = render('page.radius', '3cqw', { customized: true })
    expect(q('[role=img]')!.getAttribute('aria-label')).toBe('changed by you')
    const reset = q<HTMLButtonElement>('button[aria-label="Reset Corner radius"]')!
    act(() => reset.click())
    expect(onReset).toHaveBeenCalledTimes(1)
  })
})
