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

  it('selecting several, or all, is not an edit; setting boxes is', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    act(() => api().add({ kind: 'textbox' }, { x: 300, y: 600 }, 820))
    const [a, b] = api().objects.map((o) => o.id) as [string, string]
    onEdited.mockClear()
    act(() => api().selectMany([a, b], 'replace'))
    expect(api().selected).toEqual([a, b])
    act(() => api().clearSelection())
    act(() => api().selectAll())
    expect(api().selected).toEqual([a, b])
    expect(onEdited).not.toHaveBeenCalled()
    act(() => api().setBoxes(new Map([[a, { x: 10, y: 20, w: 150, h: 120, rotation: 30 }]])))
    expect(api().objects[0]).toMatchObject({ x: 10, y: 20, w: 150, h: 120, rotation: 30 })
    expect(onEdited).toHaveBeenCalledTimes(1)
    act(() => api().setBoxes(new Map([[a, { x: 10, y: 20, w: 150, h: 120, rotation: 30 }]])))
    expect(onEdited).toHaveBeenCalledTimes(1) // the same geometry again is not an edit
  })

  it('keyboard transforms edit the page and say what happened', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    onEdited.mockClear()
    let said = ''
    act(() => {
      said = api().transform({ type: 'resize', dx: 10, dy: 0 })
    })
    expect(said).toBe('Size 210 by 200')
    act(() => {
      said = api().transform({ type: 'rotate', deg: 15 })
    })
    expect(said).toBe('Rotated to 15 degrees')
    expect(onEdited).toHaveBeenCalledTimes(2)
    act(() => api().clearSelection())
    act(() => {
      said = api().transform({ type: 'rotate', deg: 15 })
    })
    expect(said).toBe('No change')
    expect(onEdited).toHaveBeenCalledTimes(2)
  })

  it('announces a group transform without naming sizes', () => {
    const { api } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 200, y: 300 }, 820))
    act(() => api().add({ kind: 'textbox' }, { x: 500, y: 300 }, 820))
    act(() => api().selectAll())
    let said = ''
    act(() => {
      said = api().transform({ type: 'rotate', deg: 10 })
    })
    expect(said).toBe('Group rotated')
    act(() => {
      said = api().transform({ type: 'resize', dx: 20, dy: 0 })
    })
    expect(said).toBe('Group resized')
  })

  it('lock, layer, order, align and distribute are all edits, and report no change when nothing applies', () => {
    const { api, onEdited } = mount()
    for (const x of [100, 400, 700]) act(() => api().add({ kind: 'sticky' }, { x, y: 300 }, 1000))
    const ids = api().objects.map((o) => o.id)
    act(() => api().clearSelection()) // adding selects the new object
    onEdited.mockClear()
    act(() => api().lock(true)) // nothing selected: not an edit
    expect(onEdited).not.toHaveBeenCalled()
    act(() => api().selectMany(ids, 'replace'))
    act(() => api().lock(true))
    expect(api().objects.every((o) => o.locked)).toBe(true)
    act(() => api().lock(false))
    act(() => api().setLayer('below'))
    expect(api().objects.every((o) => o.layer === 'below')).toBe(true)
    act(() => api().setLayer('below')) // already there
    const edits = onEdited.mock.calls.length
    act(() => api().selectMany([ids[0] as string], 'replace'))
    act(() => api().reorder('front'))
    expect(api().objects.at(-1)?.id).toBe(ids[0])
    act(() => api().reorder('front')) // already at the front
    expect(onEdited.mock.calls.length).toBe(edits + 1)
    act(() => api().selectMany(ids, 'replace'))
    act(() => api().align('top'))
    expect(new Set(api().objects.map((o) => o.y)).size).toBe(1)
    act(() => api().distribute('horizontal'))
    const xs = [...api().objects].sort((a, b) => a.x - b.x)
    expect(xs[1]!.x - (xs[0]!.x + xs[0]!.w)).toBeCloseTo(xs[2]!.x - (xs[1]!.x + xs[1]!.w), 6)
  })

  it('selectAll can reach both layers', () => {
    const { api } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 200, y: 200 }, 900))
    act(() => api().add({ kind: 'textbox' }, { x: 500, y: 200 }, 900))
    act(() => api().selectMany([api().objects[0]!.id], 'replace'))
    act(() => api().setLayer('below'))
    act(() => api().clearSelection())
    act(() => api().selectAll())
    expect(api().selected).toHaveLength(1) // only what is in front of the text
    act(() => api().selectAll(true))
    expect(api().selected).toHaveLength(2)
  })

  it('undoes and redoes object changes, and marks the page edited each time', () => {
    const { api, onEdited } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    const id = api().objects[0]!.id
    const x0 = api().objects[0]!.x
    act(() => api().moveBy([id], { x: 40, y: 0 }))
    expect(api().canUndo).toBe(true)
    expect(api().canRedo).toBe(false)
    onEdited.mockClear()
    let said = ''
    act(() => {
      said = api().undo()
    })
    expect(said).toBe('Undid the last change')
    expect(api().objects[0]!.x).toBe(x0)
    expect(api().canRedo).toBe(true)
    expect(onEdited).toHaveBeenCalledTimes(1)
    act(() => api().redo())
    expect(api().objects[0]!.x).toBe(x0 + 40)
    act(() => api().undo())
    act(() => api().undo()) // undoes the add
    expect(api().objects).toHaveLength(0)
    expect(api().canUndo).toBe(false)
    act(() => {
      said = api().undo()
    })
    expect(said).toBe('Nothing to undo')
  })

  it('folds a quick run of the same kind of change into one step', () => {
    const { api } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    const id = api().objects[0]!.id
    const x0 = api().objects[0]!.x
    for (let i = 0; i < 5; i++) act(() => api().moveBy([id], { x: 1, y: 0 }))
    expect(api().objects[0]!.x).toBe(x0 + 5)
    act(() => api().undo())
    expect(api().objects[0]!.x).toBe(x0) // all five nudges at once
  })

  it('keeps only the selection that still exists, and a new change clears redo', () => {
    const { api } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 200, y: 300 }, 820))
    act(() => api().add({ kind: 'textbox' }, { x: 500, y: 300 }, 820))
    expect(api().selected).toHaveLength(1)
    act(() => api().undo()) // the text box goes
    expect(api().selected).toEqual([])
    expect(api().canRedo).toBe(true)
    act(() => api().add({ kind: 'sticky' }, { x: 100, y: 100 }, 820))
    expect(api().canRedo).toBe(false)
  })

  it('loading a page starts a clean history', () => {
    const { api } = mount()
    act(() => api().add({ kind: 'sticky' }, { x: 300, y: 300 }, 820))
    const loaded = [api().objects[0] as SceneObject]
    act(() => api().adopt(loaded))
    expect(api().canUndo).toBe(false)
    expect(api().canRedo).toBe(false)
  })
})
