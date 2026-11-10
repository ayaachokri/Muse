// @vitest-environment jsdom
/// <reference lib="dom" />
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useAppearance } from '../../src/renderer/src/features/editor/useAppearance'
import type { NoteStyle } from '../../src/shared/model/noteStyle'

type Api = ReturnType<typeof useAppearance>
const plain: NoteStyle = { themeId: 'muse.plain@1', overrides: {} }
const tweaked: NoteStyle = {
  themeId: 'cosmic-muse',
  overrides: { 'color.highlight': '#2e7d32', 'font.body.family': "'Spectral', Georgia, serif" }
}

let root: Root | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

/** Mount the hook and hand back a live view of it. */
function mount(initial: NoteStyle) {
  const onChanged = vi.fn()
  const ref: { current: Api | null } = { current: null }
  function Probe(): ReactElement | null {
    ref.current = useAppearance(initial, onChanged)
    return null
  }
  const el = document.createElement('div')
  root = createRoot(el)
  act(() => root!.render(createElement(Probe)))
  return { api: () => ref.current as Api, onChanged }
}

describe('useAppearance', () => {
  it('starts with the stored style, no picker, and reports no change', () => {
    const { api, onChanged } = mount(tweaked)
    expect(api().style).toEqual(tweaked)
    expect(api().renderStyle).toEqual(tweaked)
    expect(api().tray).toBeNull()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('opening the picker starts on the current aesthetic, keeping tweaks', () => {
    const { api } = mount(tweaked)
    act(() => api().open())
    expect(api().tray).toEqual({ mode: 'aesthetic', previewId: 'cosmic-muse', keepTweaks: true })
  })

  it('PREVIEWING restyles what is painted but changes nothing saved, and is not an edit', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open())
    act(() => api().select('forest'))
    expect(api().renderStyle.themeId).toBe('forest')
    expect(api().style).toEqual(plain)
    expect(api().styleRef.current).toEqual(plain)
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('cancelling discards the preview completely', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open())
    act(() => api().select('ocean'))
    act(() => api().cancel())
    expect(api().tray).toBeNull()
    expect(api().renderStyle).toEqual(plain)
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('APPLY commits the preview, counts as exactly one edit, and closes the picker', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open())
    act(() => api().select('forest'))
    act(() => api().apply())
    expect(api().style).toEqual({ themeId: 'forest', overrides: {} })
    expect(api().styleRef.current).toEqual({ themeId: 'forest', overrides: {} })
    expect(api().tray).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('applying the aesthetic the page already has is not an edit', () => {
    const { api, onChanged } = mount(tweaked)
    act(() => api().open())
    act(() => api().apply())
    expect(onChanged).not.toHaveBeenCalled()
    expect(api().style).toEqual(tweaked)
  })

  it('"keep my tweaks": the overrides follow the page onto the new aesthetic', () => {
    const { api } = mount(tweaked)
    act(() => api().open())
    act(() => api().select('ocean'))
    expect(api().renderStyle).toEqual({ themeId: 'ocean', overrides: tweaked.overrides })
    act(() => api().apply())
    expect(api().style).toEqual({ themeId: 'ocean', overrides: tweaked.overrides })
  })

  it('"start fresh": the preview and the result drop the tweaks', () => {
    const { api } = mount(tweaked)
    act(() => api().open())
    act(() => api().select('ocean'))
    act(() => api().setKeepTweaks(false))
    expect(api().renderStyle).toEqual({ themeId: 'ocean', overrides: {} })
    expect(api().style).toEqual(tweaked) // still not applied
    act(() => api().apply())
    expect(api().style).toEqual({ themeId: 'ocean', overrides: {} })
  })

  it('choosing plain paper while keeping tweaks keeps them (they still show)', () => {
    const { api } = mount(tweaked)
    act(() => api().open())
    act(() => api().select('muse.plain@1'))
    act(() => api().apply())
    expect(api().style).toEqual({ themeId: 'muse.plain@1', overrides: tweaked.overrides })
  })

  it('RESET drops the tweaks, keeps the preset, counts as an edit, and closes the picker', () => {
    const { api, onChanged } = mount(tweaked)
    act(() => api().open())
    act(() => api().reset())
    expect(api().style).toEqual({ themeId: 'cosmic-muse', overrides: {} })
    expect(api().tray).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('resetting a page that has no tweaks is not an edit', () => {
    const { api, onChanged } = mount({ themeId: 'forest', overrides: {} })
    act(() => api().reset())
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('adopting a stored style (loading the saved version) is not an edit and closes the picker', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open())
    act(() => api().adopt(tweaked))
    expect(api().style).toEqual(tweaked)
    expect(api().styleRef.current).toEqual(tweaked)
    expect(api().tray).toBeNull()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('never mutates the style it was given', () => {
    const frozen = Object.freeze({
      themeId: 'cosmic-muse',
      overrides: Object.freeze({ 'color.accent': '#123456' })
    }) as NoteStyle
    const { api } = mount(frozen)
    act(() => api().open())
    act(() => api().select('ocean'))
    act(() => api().apply())
    act(() => api().reset())
    expect(frozen.overrides['color.accent']).toBe('#123456')
  })
})

describe('useAppearance · customizing (Batch 3)', () => {
  it('the Customize pane edits for real: no preview, and each change is one edit', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open('customize'))
    expect(api().tray?.mode).toBe('customize')
    act(() => api().setOverride('color.accent', '#112233'))
    expect(api().style.overrides).toEqual({ 'color.accent': '#112233' })
    expect(api().renderStyle.overrides).toEqual({ 'color.accent': '#112233' })
    expect(api().styleRef.current.overrides).toEqual({ 'color.accent': '#112233' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    act(() => api().setOverride('page.pattern', 'grid'))
    expect(onChanged).toHaveBeenCalledTimes(2)
    expect(api().tray).not.toBeNull() // the dock stays open
  })

  it('setting the same value again is not an edit', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open('customize'))
    act(() => api().setOverride('color.accent', '#112233'))
    act(() => api().setOverride('color.accent', '#112233'))
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('changing one property leaves every other tweak alone', () => {
    const { api } = mount(tweaked)
    act(() => api().open('customize'))
    act(() => api().setOverride('page.pattern', 'dots'))
    expect(api().style.overrides).toEqual({ ...tweaked.overrides, 'page.pattern': 'dots' })
  })

  it('resetting one property removes only that tweak', () => {
    const { api, onChanged } = mount(tweaked)
    act(() => api().open('customize'))
    act(() => api().resetOverride('color.highlight'))
    expect(api().style.overrides).toEqual({ 'font.body.family': "'Spectral', Georgia, serif" })
    expect(api().style.themeId).toBe('cosmic-muse')
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('resetting a property that was never changed is not an edit', () => {
    const { api, onChanged } = mount(tweaked)
    act(() => api().resetOverride('page.shadow'))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('setOverrides changes several at once and null removes a tweak (borrowing a palette)', () => {
    const { api, onChanged } = mount(tweaked)
    act(() =>
      api().setOverrides({
        'color.page-bg': '#102a43',
        'color.text': '#f0f4f8',
        'color.highlight': null
      })
    )
    expect(api().style.overrides).toEqual({
      'font.body.family': "'Spectral', Georgia, serif",
      'color.page-bg': '#102a43',
      'color.text': '#f0f4f8'
    })
    expect(onChanged).toHaveBeenCalledTimes(1) // one palette = one edit
  })

  it('clearTweaks drops every tweak but leaves the dock open', () => {
    const { api, onChanged } = mount(tweaked)
    act(() => api().open('customize'))
    act(() => api().clearTweaks())
    expect(api().style).toEqual({ themeId: 'cosmic-muse', overrides: {} })
    expect(api().tray).not.toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('switching panes drops an unapplied aesthetic preview', () => {
    const { api, onChanged } = mount(plain)
    act(() => api().open('aesthetic'))
    act(() => api().select('forest'))
    expect(api().renderStyle.themeId).toBe('forest')
    act(() => api().setMode('customize'))
    expect(api().renderStyle).toEqual(plain)
    act(() => api().setMode('aesthetic'))
    expect(api().tray?.previewId).toBe('muse.plain@1')
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('never mutates the style it was given', () => {
    const frozen = Object.freeze({
      themeId: 'forest',
      overrides: Object.freeze({ 'color.accent': '#123456' })
    }) as NoteStyle
    const { api } = mount(frozen)
    act(() => api().setOverride('page.pattern', 'grid'))
    act(() => api().resetOverride('color.accent'))
    act(() => api().setOverrides({ 'color.text': '#000000' }))
    expect(frozen.overrides).toEqual({ 'color.accent': '#123456' })
  })
})
