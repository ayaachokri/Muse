// @vitest-environment jsdom
/// <reference lib="dom" />
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useAppearance } from '../../src/renderer/src/features/editor/useAppearance'
import { PLAIN_THEME_ID, type NoteStyle } from '../../src/shared/model/noteStyle'
import type { UserTheme } from '../../src/shared/model/userTheme'
import { toPageStyle } from '../../src/renderer/src/themes/noteTheme'

type Api = ReturnType<typeof useAppearance>
const preset: UserTheme = {
  id: 'user.night',
  name: 'Night shift',
  basedOn: 'forest',
  tokens: { 'color.highlight': '#111111', 'color.text': '#222222' },
  isFavorite: false,
  createdAt: 1,
  updatedAt: 1
}

let root: Root | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

function mount(initial: NoteStyle) {
  const onChanged = vi.fn()
  const ref: { current: Api | null } = { current: null }
  function Probe(): ReactElement | null {
    ref.current = useAppearance(initial, onChanged)
    return null
  }
  root = createRoot(document.createElement('div'))
  act(() => root!.render(createElement(Probe)))
  return { api: () => ref.current as Api, onChanged }
}

describe('useAppearance.detach (a saved preset was deleted)', () => {
  it('turns the page’s preset into its own tweaks without changing how it looks', () => {
    const style: NoteStyle = { themeId: preset.id, overrides: { 'color.text': '#333333' } }
    const before = toPageStyle(style, [preset])
    const { api } = mount(style)
    act(() => api().detach(preset))
    expect(api().style).toEqual({
      themeId: PLAIN_THEME_ID,
      overrides: { 'color.highlight': '#111111', 'color.text': '#333333' }
    })
    expect(toPageStyle(api().style, [])).toEqual(before)
    expect(api().styleRef.current).toBe(api().style)
  })

  it('is not an edit: it never marks the page unsaved', () => {
    const { api, onChanged } = mount({ themeId: preset.id, overrides: {} })
    act(() => api().detach(preset))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('leaves a page that uses something else exactly as it is', () => {
    const style: NoteStyle = { themeId: 'forest', overrides: { 'color.text': '#333333' } }
    const { api } = mount(style)
    const before = api().style
    act(() => api().detach(preset))
    expect(api().style).toBe(before)
  })

  it('moves an open picker off the deleted preset, onto what the page now uses', () => {
    const { api } = mount({ themeId: preset.id, overrides: {} })
    act(() => api().open())
    expect(api().tray?.previewId).toBe(preset.id)
    act(() => api().detach(preset))
    expect(api().tray?.previewId).toBe(PLAIN_THEME_ID)
  })

  it('when the page uses another aesthetic, a preview of the deleted preset falls back to it', () => {
    const { api } = mount({ themeId: 'forest', overrides: {} })
    act(() => api().open())
    act(() => api().select(preset.id))
    act(() => api().detach(preset))
    expect(api().tray?.previewId).toBe('forest')
  })

  it('previewing a saved preset shows its look on the page but changes nothing until Apply', () => {
    const { api, onChanged } = mount({ themeId: 'forest', overrides: {} })
    act(() => api().open())
    act(() => api().select(preset.id))
    expect(api().renderStyle.themeId).toBe(preset.id)
    expect(api().style.themeId).toBe('forest')
    expect(onChanged).not.toHaveBeenCalled()
    act(() => api().apply())
    expect(api().style.themeId).toBe(preset.id)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })
})
