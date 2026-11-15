// @vitest-environment jsdom
/// <reference lib="dom" />
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useObjects, type ObjectsApi } from '../../src/renderer/src/features/objects/useObjects'
import { validateObjects, type SceneObject } from '../../src/shared/model/objects'

let root: Root | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

function mount(initial: SceneObject[] = []) {
  const onEdited = vi.fn()
  const ref: { current: ObjectsApi | null } = { current: null }
  function Probe(): ReactElement | null {
    ref.current = useObjects(initial, onEdited)
    return null
  }
  root = createRoot(document.createElement('div'))
  act(() => root!.render(createElement(Probe)))
  return { api: () => ref.current as ObjectsApi, onEdited }
}

describe('useObjects', () => {
  it('starts with what the page was saved with, nothing selected, no edit', () => {
    const { api, onEdited } = mount()
    expect(api().objects).toEqual([])
    expect(api().selected).toEqual([])
    expect(onEdited).not.toHaveBeenCalled()
  })

  it('adding an object is an edit, puts it on top and selects it', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    expect(api().objects).toHaveLength(1)
    expect(api().selected).toEqual([api().objects[0]?.id])
    expect(onEdited).toHaveBeenCalledTimes(1)
    expect(validateObjects(api().objects as SceneObject[])).toBeNull()
  })

  it('selecting and clearing the selection are NOT edits', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'textbox' }, { x: 0, y: 0 }, 820))
    act(() => api().add({ kind: 'sticky' }, { x: 0, y: 0 }, 820))
    onEdited.mockClear()
    const first = api().objects[0]?.id as string
    act(() => api().select(first, 'replace'))
    act(() => api().select(api().objects[1]?.id as string, 'toggle'))
    act(() => api().clearSelection())
    expect(onEdited).not.toHaveBeenCalled()
    expect(api().selected).toEqual([])
  })

  it('moving, duplicating and removing are edits; a move that changes nothing is not', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    const id = api().objects[0]?.id as string
    onEdited.mockClear()
    act(() => api().moveBy([id], { x: 0, y: 0 }))
    expect(onEdited).not.toHaveBeenCalled()
    act(() => api().moveBy([id], { x: 5, y: 5 }))
    expect(api().objects[0]).toMatchObject({ x: 205, y: 205 }) // centred at 300 → 200, then +5
    act(() => api().duplicate())
    expect(api().objects).toHaveLength(2)
    act(() => api().remove())
    expect(api().objects).toHaveLength(1)
    expect(onEdited).toHaveBeenCalledTimes(3)
  })

  it('adopting a loaded list replaces the objects without marking the page edited', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 0, y: 0 }, 820))
    onEdited.mockClear()
    const loaded = [api().objects[0] as SceneObject]
    act(() => api().adopt(loaded))
    expect(api().selected).toEqual([])
    expect(onEdited).not.toHaveBeenCalled()
  })

  it('objectsRef is always current, for saving', () => {
    const { api } = mount()
    const held = api().objectsRef
    act(() => api().add({ kind: 'sticky' }, { x: 0, y: 0 }, 820))
    expect(held.current.objects).toHaveLength(1)
  })
})
