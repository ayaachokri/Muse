import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { validateObjects, SHAPE_NAMES, type SceneObject } from '../../src/shared/model/objects'
import {
  addObject,
  clearSelection,
  duplicateSelected,
  emptyObjects,
  moveObjects,
  newObject,
  placeNew,
  removeSelected,
  select
} from '../../src/renderer/src/features/objects/objectsState'

const at = { x: 100.4, y: 50.6 }
const sticky = () => newObject({ kind: 'sticky' }, randomUUID(), at)
const three = () => {
  const [a, b, c] = [sticky(), sticky(), sticky()] as [SceneObject, SceneObject, SceneObject]
  return { a, b, c, state: emptyObjects([a, b, c]) }
}

describe('newObject', () => {
  it('every kind and every shape is a valid object', () => {
    const made = [
      newObject({ kind: 'sticky' }, randomUUID(), at),
      newObject({ kind: 'textbox' }, randomUUID(), at),
      ...SHAPE_NAMES.map((shape) => newObject({ kind: 'shape', shape }, randomUUID(), at))
    ]
    expect(validateObjects(made)).toBeNull()
    expect(made).toHaveLength(2 + SHAPE_NAMES.length)
  })
  it('starts on top of the text, unlocked, upright, with no colours chosen', () => {
    expect(sticky()).toMatchObject({
      layer: 'above',
      locked: false,
      rotation: 0,
      opacity: 1,
      style: {},
      x: 100,
      y: 51
    })
  })
  it('gives a line a visible stroke', () => {
    expect(newObject({ kind: 'shape', shape: 'line' }, randomUUID(), at)).toMatchObject({
      style: { strokeWidth: 3 }
    })
  })
})

describe('selecting', () => {
  it('replaces or toggles, and ignores ids that are not on the page', () => {
    const { a, b, state } = three()
    let s = select(state, a.id, 'replace')
    expect(s.selected).toEqual([a.id])
    s = select(s, b.id, 'toggle')
    expect(s.selected).toEqual([a.id, b.id])
    s = select(s, a.id, 'toggle')
    expect(s.selected).toEqual([b.id])
    expect(select(s, 'nope', 'replace')).toBe(s)
    expect(clearSelection(s).selected).toEqual([])
  })
  it('returns the same state when nothing changes', () => {
    const { a, state } = three()
    const s = select(state, a.id, 'replace')
    expect(select(s, a.id, 'replace')).toBe(s)
    expect(clearSelection(state)).toBe(state)
  })
})

describe('adding, removing, duplicating', () => {
  it('a new object goes on top and is the only selection', () => {
    const { a, state } = three()
    const extra = sticky()
    const s = addObject(select(state, a.id, 'replace'), extra)
    expect(s.objects.at(-1)).toBe(extra)
    expect(s.selected).toEqual([extra.id])
  })
  it('removes the selected objects and keeps the order of the rest', () => {
    const { a, b, c, state } = three()
    let s = select(state, a.id, 'replace')
    s = select(s, c.id, 'toggle')
    const out = removeSelected(s)
    expect(out.objects).toEqual([b])
    expect(out.selected).toEqual([])
  })
  it('does not remove a locked object', () => {
    const { a, b, state } = three()
    const locked = { ...a, locked: true }
    let s = select(emptyObjects([locked, b]), a.id, 'replace')
    s = select(s, b.id, 'toggle')
    const out = removeSelected(s)
    expect(out.objects).toEqual([locked])
    expect(out.selected).toEqual([a.id])
    expect(removeSelected(select(emptyObjects([locked]), a.id, 'replace'))).toEqual(
      select(emptyObjects([locked]), a.id, 'replace')
    )
    expect(state.objects).toHaveLength(3)
  })
  it('duplicates on top, offset, with new ids, unlocked, and selects the copies', () => {
    const { a, b, state } = three()
    let s = select(state, a.id, 'replace')
    s = select(s, b.id, 'toggle')
    const out = duplicateSelected(s, randomUUID)
    expect(out.objects).toHaveLength(5)
    const copies = out.objects.slice(3)
    expect(copies.map((c) => c.x)).toEqual([a.x + 16, b.x + 16])
    expect(new Set(out.objects.map((o) => o.id)).size).toBe(5)
    expect(out.selected).toEqual(copies.map((c) => c.id))
    expect(validateObjects(out.objects as SceneObject[])).toBeNull()
  })
  it('duplicating a locked object gives an unlocked copy', () => {
    const { a } = three()
    const s = select(emptyObjects([{ ...a, locked: true }]), a.id, 'replace')
    expect(duplicateSelected(s, randomUUID).objects[1]).toMatchObject({ locked: false })
  })
  it('duplicating or removing with nothing selected changes nothing', () => {
    const { state } = three()
    expect(duplicateSelected(state, randomUUID)).toBe(state)
    expect(removeSelected(state)).toBe(state)
  })
})

describe('moveObjects', () => {
  it('moves the chosen objects, rounded for storage, and leaves the rest', () => {
    const { a, b, state } = three()
    const out = moveObjects(state, [a.id], { x: 10.126, y: -5 })
    expect(out.objects[0]).toMatchObject({ x: 110.13, y: 46 })
    expect(out.objects[1]).toBe(b)
  })
  it('does not move a locked object', () => {
    const { a } = three()
    const s = emptyObjects([{ ...a, locked: true }])
    expect(moveObjects(s, [a.id], { x: 50, y: 50 })).toBe(s)
  })
  it('stops at the page limits', () => {
    const { a, state } = three()
    const out = moveObjects(state, [a.id], { x: 1e6, y: -1e6 })
    expect(out.objects[0]).toMatchObject({ x: 20000, y: -2000 })
  })
  it('returns the same state for a zero move', () => {
    const { a, state } = three()
    expect(moveObjects(state, [a.id], { x: 0, y: 0 })).toBe(state)
  })
})

describe('placeNew', () => {
  const place = (s = emptyObjects(), center = { x: 400, y: 500 }, width = 820) =>
    placeNew(s, { kind: 'sticky' }, randomUUID(), center, width)

  it('centres the new object on the point it was given', () => {
    expect(place()).toMatchObject({ x: 300, y: 400 }) // a sticky is 200 × 200
  })
  it('keeps it inside the page horizontally and below the top', () => {
    expect(place(emptyObjects(), { x: -500, y: -500 })).toMatchObject({ x: 0, y: 0 })
    expect(place(emptyObjects(), { x: 9000, y: 40 }, 820)).toMatchObject({ x: 620, y: 0 })
  })
  it('steps down and right so objects added in a row do not hide each other', () => {
    let s = emptyObjects()
    const spots: string[] = []
    for (let i = 0; i < 4; i++) {
      const o = place(s)
      spots.push(`${o.x},${o.y}`)
      s = addObject(s, o)
    }
    expect(spots).toEqual(['300,400', '324,424', '348,448', '372,472'])
  })
  it('steps aside for an object of a different size on the same centre', () => {
    const big = place()
    const s = addObject(emptyObjects(), big)
    const star = placeNew(
      s,
      { kind: 'shape', shape: 'star' },
      randomUUID(),
      { x: 400, y: 500 },
      820
    )
    expect(star.x + star.w / 2).not.toBe(big.x + big.w / 2)
  })
  it('always gives a valid object, even on a crowded spot', () => {
    let s = emptyObjects()
    for (let i = 0; i < 40; i++) s = addObject(s, place(s))
    expect(validateObjects(s.objects as SceneObject[])).toBeNull()
  })
})
