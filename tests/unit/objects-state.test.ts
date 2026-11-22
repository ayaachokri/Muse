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
  alignSelected,
  distributeSelected,
  keepsProportions,
  reorderSelected,
  selectEverything,
  setLayerSelected,
  setImageSelected,
  setLocked,
  select,
  selectIds,
  selectLayer,
  setBoxes,
  transformSelected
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

const boxOf = (o: SceneObject) => ({ x: o.x, y: o.y, w: o.w, h: o.h, rotation: o.rotation })
const shapeObj = (shape: 'star' | 'line' | 'rect' = 'star'): SceneObject =>
  newObject({ kind: 'shape', shape }, randomUUID(), { x: 200, y: 200 })
const picked = (...os: SceneObject[]) => {
  let s = emptyObjects(os)
  os.forEach((o, i) => {
    s = select(s, o.id, i === 0 ? 'replace' : 'toggle')
  })
  return s
}

describe('keepsProportions', () => {
  it('locks pictures, stickers and most shapes; frees notes, text, tape and lines', () => {
    expect(keepsProportions(shapeObj('star'))).toBe(true)
    expect(keepsProportions(shapeObj('rect'))).toBe(true)
    expect(keepsProportions(shapeObj('line'))).toBe(false)
    expect(keepsProportions(newObject({ kind: 'shape', shape: 'tape' }, randomUUID(), at))).toBe(
      false
    )
    expect(keepsProportions(sticky())).toBe(false)
    expect(keepsProportions(newObject({ kind: 'textbox' }, randomUUID(), at))).toBe(false)
    const picture = { ...sticky(), kind: 'image' } as unknown as SceneObject
    expect(keepsProportions(picture)).toBe(true)
  })
})

describe('setBoxes', () => {
  it('replaces geometry, rounded for storage, and keeps everything else', () => {
    const a = sticky()
    const out = setBoxes(
      emptyObjects([a]),
      new Map([[a.id, { x: 10.126, y: 20, w: 99.999, h: 50, rotation: 359.999 }]])
    )
    expect(out.objects[0]).toMatchObject({
      x: 10.13,
      y: 20,
      w: 100,
      h: 50,
      rotation: 0,
      kind: 'sticky',
      id: a.id
    })
  })
  it('skips a locked object, and returns the same state when nothing changes', () => {
    const a = { ...sticky(), locked: true }
    const s = emptyObjects([a])
    expect(setBoxes(s, new Map([[a.id, { ...boxOf(a), x: 999 }]]))).toBe(s)
    const b = sticky()
    const t = emptyObjects([b])
    expect(setBoxes(t, new Map([[b.id, boxOf(b)]]))).toBe(t)
  })
})

describe('selectIds and selectLayer', () => {
  it('replaces or adds, ignores unknown ids and repeats, and keeps order', () => {
    const { a, b, c, state } = three()
    expect(selectIds(state, [b.id, 'nope', b.id], 'replace').selected).toEqual([b.id])
    const s = selectIds(state, [a.id], 'replace')
    expect(selectIds(s, [c.id, a.id], 'add').selected).toEqual([a.id, c.id])
    expect(selectIds(s, [a.id], 'replace')).toBe(s)
  })
  it('selects every object in a layer', () => {
    const { a, b, c } = three()
    const below = { ...b, layer: 'below' as const }
    const s = selectLayer(emptyObjects([a, below, c]), 'above')
    expect(s.selected).toEqual([a.id, c.id])
  })
})

describe('transformSelected (the keyboard way to resize and rotate)', () => {
  it('grows a free object by the key amount from its top-left corner', () => {
    const a = sticky()
    const out = transformSelected(picked(a), { type: 'resize', dx: 10, dy: 0 })
    expect(out.objects[0]).toMatchObject({ x: a.x, y: a.y, w: a.w + 10, h: a.h })
    const down = transformSelected(picked(a), { type: 'resize', dx: 0, dy: -10 })
    expect(down.objects[0]).toMatchObject({ x: a.x, y: a.y, w: a.w, h: a.h - 10 })
  })
  it('keeps proportions for a locked-by-default object, growing AND shrinking', () => {
    const a = shapeObj('star') // 140 × 140
    const grown = transformSelected(picked(a), { type: 'resize', dx: 14, dy: 0 })
    expect(grown.objects[0]).toMatchObject({ w: 154, h: 154 })
    const shrunk = transformSelected(picked(a), { type: 'resize', dx: -14, dy: 0 })
    expect(shrunk.objects[0]).toMatchObject({ w: 126, h: 126 })
    const byHeight = transformSelected(picked(a), { type: 'resize', dx: 0, dy: -14 })
    expect(byHeight.objects[0]).toMatchObject({ w: 126, h: 126 })
  })
  it('resizes along the object’s own directions when it is turned', () => {
    const a = { ...sticky(), rotation: 90 }
    const out = transformSelected(picked(a), { type: 'resize', dx: 20, dy: 0 })
    expect(out.objects[0]).toMatchObject({ w: a.w + 20, h: a.h, rotation: 90 })
    // the top-left corner of the turned box has not moved on the page
    const corner = (o: SceneObject) => {
      const t = (o.rotation * Math.PI) / 180
      const lx = -o.w / 2
      const ly = -o.h / 2
      return {
        x: o.x + o.w / 2 + lx * Math.cos(t) - ly * Math.sin(t),
        y: o.y + o.h / 2 + lx * Math.sin(t) + ly * Math.cos(t)
      }
    }
    const before = corner(a)
    const after = corner(out.objects[0] as SceneObject)
    expect(after.x).toBeCloseTo(before.x, 1)
    expect(after.y).toBeCloseTo(before.y, 1)
  })
  it('rotates one object about its own centre, wrapping at 360', () => {
    const a = sticky()
    const out = transformSelected(picked(a), { type: 'rotate', deg: -15 })
    expect(out.objects[0]).toMatchObject({ rotation: 345, x: a.x, y: a.y, w: a.w, h: a.h })
  })
  it('rotates and resizes several as one group', () => {
    const a = sticky()
    const b = { ...sticky(), x: a.x + 300 }
    const turned = transformSelected(picked(a, b), { type: 'rotate', deg: 90 })
    expect(turned.objects.map((o) => o.rotation)).toEqual([90, 90])
    const gap = (os: readonly SceneObject[]) => Math.hypot(os[1]!.x - os[0]!.x, os[1]!.y - os[0]!.y)
    expect(gap(turned.objects)).toBeCloseTo(300, 1)
    const grown = transformSelected(picked(a, b), { type: 'resize', dx: 50, dy: 0 })
    expect(grown.objects[0]!.w / grown.objects[0]!.h).toBeCloseTo(1, 6)
    expect(grown.objects[0]!.w).toBeGreaterThan(a.w)
    const smaller = transformSelected(picked(a, b), { type: 'resize', dx: -50, dy: 0 })
    expect(smaller.objects[0]!.w).toBeLessThan(a.w)
  })
  it('leaves locked objects alone and does nothing with an empty selection', () => {
    const a = { ...sticky(), locked: true }
    const s = picked(a)
    expect(transformSelected(s, { type: 'rotate', deg: 10 })).toBe(s)
    const { state } = three()
    expect(transformSelected(state, { type: 'rotate', deg: 10 })).toBe(state)
  })
  it('stops at the minimum size', () => {
    const a = { ...sticky(), w: 9, h: 9 }
    const out = transformSelected(picked(a), { type: 'resize', dx: -50, dy: 0 })
    expect(out.objects[0]!.w).toBeGreaterThanOrEqual(8)
  })
  it('always leaves a valid object', () => {
    const out = transformSelected(picked(shapeObj('star')), { type: 'rotate', deg: 400 })
    expect(validateObjects(out.objects as SceneObject[])).toBeNull()
  })
})

const ordered = (s: { objects: readonly SceneObject[] }) => s.objects.map((o) => o.id)
const four = () => {
  const [a, b, c, d] = [sticky(), sticky(), sticky(), sticky()] as [
    SceneObject,
    SceneObject,
    SceneObject,
    SceneObject
  ]
  return { a, b, c, d, state: emptyObjects([a, b, c, d]) }
}

describe('setLocked', () => {
  it('locks and unlocks the selection, and reports no change when there is none', () => {
    const { a, b, state } = four()
    const s = select(state, a.id, 'replace')
    const locked = setLocked(s, true)
    expect(locked.objects.map((o) => o.locked)).toEqual([true, false, false, false])
    expect(setLocked(locked, true)).toBe(locked)
    expect(setLocked(locked, false).objects[0]?.locked).toBe(false)
    expect(setLocked(state, true)).toBe(state)
    expect(b.locked).toBe(false)
  })
})

describe('setLayerSelected', () => {
  it('moves the selection behind the text, on top of that layer, keeping selection', () => {
    const { a, b, c, d, state } = four()
    const behind = setLayerSelected(
      selectIds(emptyObjects([a, { ...b, layer: 'below' }, c, d]), [a.id, c.id], 'replace'),
      'below'
    )
    expect(behind.objects.filter((o) => o.layer === 'below').map((o) => o.id)).toEqual([
      b.id,
      a.id,
      c.id
    ])
    expect(behind.selected).toEqual([a.id, c.id])
    expect(state.objects).toHaveLength(4)
  })
  it('skips locked objects and does nothing when already there', () => {
    const { a, b } = four()
    const s = selectIds(emptyObjects([{ ...a, locked: true }, b]), [a.id], 'replace')
    expect(setLayerSelected(s, 'below')).toBe(s)
    const t = selectIds(emptyObjects([a, b]), [a.id], 'replace')
    expect(setLayerSelected(t, 'above')).toBe(t)
  })
})

describe('reorderSelected', () => {
  it('forward and backward move one step past an unselected neighbour', () => {
    const { a, b, c, d, state } = four()
    const s = select(state, b.id, 'replace')
    expect(ordered(reorderSelected(s, 'forward'))).toEqual([a.id, c.id, b.id, d.id])
    expect(ordered(reorderSelected(s, 'backward'))).toEqual([b.id, a.id, c.id, d.id])
  })
  it('front and back go to the ends', () => {
    const { a, b, c, d, state } = four()
    const s = select(state, b.id, 'replace')
    expect(ordered(reorderSelected(s, 'front'))).toEqual([a.id, c.id, d.id, b.id])
    expect(ordered(reorderSelected(select(state, c.id, 'replace'), 'back'))).toEqual([
      c.id,
      a.id,
      b.id,
      d.id
    ])
  })
  it('a selected block moves together and keeps its order', () => {
    const { a, b, c, d, state } = four()
    const s = selectIds(state, [b.id, c.id], 'replace')
    expect(ordered(reorderSelected(s, 'forward'))).toEqual([a.id, d.id, b.id, c.id])
    expect(ordered(reorderSelected(s, 'backward'))).toEqual([b.id, c.id, a.id, d.id])
  })
  it('does nothing at the ends', () => {
    const { a, d, state } = four()
    const top = select(state, d.id, 'replace')
    expect(reorderSelected(top, 'forward')).toBe(top)
    expect(reorderSelected(top, 'front')).toBe(top)
    const bottom = select(state, a.id, 'replace')
    expect(reorderSelected(bottom, 'backward')).toBe(bottom)
    expect(reorderSelected(bottom, 'back')).toBe(bottom)
  })
  it('works within a layer only, so objects behind the text never jump in front of it', () => {
    const { a, b, c, d } = four()
    const mixed = emptyObjects([
      a,
      { ...b, layer: 'below' as const },
      c,
      { ...d, layer: 'below' as const }
    ])
    const s = select(mixed, b.id, 'replace')
    const out = reorderSelected(s, 'front')
    expect(out.objects.filter((o) => o.layer === 'below').map((o) => o.id)).toEqual([d.id, b.id])
    expect(out.objects.filter((o) => o.layer === 'above').map((o) => o.id)).toEqual([a.id, c.id])
  })
  it('lets a locked object change its place in the stack', () => {
    const { a, b } = four()
    const s = select(emptyObjects([{ ...a, locked: true }, b]), a.id, 'replace')
    expect(ordered(reorderSelected(s, 'front'))).toEqual([b.id, a.id])
  })
})

describe('alignSelected and distributeSelected', () => {
  const at3 = () => {
    const mk = (x: number, y: number) => ({ ...sticky(), x, y, w: 60, h: 40 })
    const [a, b, c] = [mk(100, 50), mk(300, 120), mk(700, 300)] as [
      SceneObject,
      SceneObject,
      SceneObject
    ]
    return { a, b, c, s: selectIds(emptyObjects([a, b, c]), [a.id, b.id, c.id], 'replace') }
  }
  it('aligns the selection, leaving sizes alone', () => {
    const { s } = at3()
    const out = alignSelected(s, 'left')
    expect(out.objects.map((o) => o.x)).toEqual([100, 100, 100])
    expect(out.objects.every((o) => o.w === 60 && o.h === 40)).toBe(true)
  })
  it('needs two for aligning and three for spacing, and ignores locked objects', () => {
    const { a, b, c, s } = at3()
    const one = select(s, a.id, 'replace')
    expect(alignSelected(one, 'left')).toBe(one)
    const two = selectIds(s, [a.id, b.id], 'replace')
    expect(distributeSelected(two, 'horizontal')).toBe(two)
    const lockedB = selectIds(
      emptyObjects([a, { ...b, locked: true }, c]),
      [a.id, b.id, c.id],
      'replace'
    )
    expect(distributeSelected(lockedB, 'horizontal')).toBe(lockedB) // only two are free
    const out = alignSelected(lockedB, 'left')
    expect(out.objects[1]?.x).toBe(300) // the locked one did not move
    expect(out.objects[2]?.x).toBe(100)
  })
  it('spaces the middle one evenly', () => {
    const { s } = at3()
    const out = distributeSelected(s, 'horizontal')
    const [a, b, c] = out.objects as [SceneObject, SceneObject, SceneObject]
    expect(b.x - (a.x + a.w)).toBeCloseTo(c.x - (b.x + b.w), 6)
    expect(a.x).toBe(100)
    expect(c.x).toBe(700)
  })
})

describe('selectEverything', () => {
  it('selects both layers', () => {
    const { a, b, c } = three()
    const s = selectEverything(emptyObjects([a, { ...b, layer: 'below' as const }, c]))
    expect(s.selected).toHaveLength(3)
  })
})

describe('pictures and stickers', () => {
  const asset = (w: number | null, h: number | null, name: string | null = 'holiday.png') => ({
    id: 'a'.repeat(64),
    width: w,
    height: h,
    name
  })
  const picture = (w: number | null, h: number | null, name?: string | null) =>
    newObject({ kind: 'image', asset: asset(w, h, name) }, randomUUID(), {
      x: 10,
      y: 20
    }) as Extract<SceneObject, { kind: 'image' }>

  it('a picture arrives at its own proportions, scaled down to fit', () => {
    expect(picture(1000, 500)).toMatchObject({
      w: 360,
      h: 180,
      kind: 'image',
      fit: 'cover',
      frame: 'none'
    })
    expect(picture(300, 600)).toMatchObject({ w: 180, h: 360 })
  })
  it('a small picture is not blown up, and an unknown size gets a sensible one', () => {
    expect(picture(120, 80)).toMatchObject({ w: 120, h: 80 })
    expect(picture(null, null)).toMatchObject({ w: 240, h: 180 })
  })
  it('a very thin picture still has a usable size', () => {
    const o = picture(4000, 10)
    expect(o.h).toBeGreaterThanOrEqual(24)
    expect(validateObjects([o])).toBeNull()
  })
  it('carries the file name, cleaned, and leaves it out when there is none', () => {
    expect(picture(10, 10, 'a\nb.png').name).toBe('a b.png')
    expect(picture(10, 10, null).name).toBeUndefined()
    expect(picture(10, 10, 'x'.repeat(300)).name).toHaveLength(100)
  })
  it('a picture points at its imported file and a sticker at a bundled one; both are valid', () => {
    const p = picture(640, 480)
    const st = newObject({ kind: 'sticker', stickerId: 'sun' }, randomUUID(), { x: 0, y: 0 })
    expect(p.source).toEqual({ type: 'asset', id: 'a'.repeat(64) })
    expect(st).toMatchObject({
      kind: 'sticker',
      source: { type: 'builtin', id: 'sun' },
      flipX: false,
      w: 120
    })
    expect(validateObjects([p, st])).toBeNull()
  })
  it('new pictures step aside from each other like any other object', () => {
    const first = placeNew(
      emptyObjects(),
      { kind: 'image', asset: asset(300, 300) },
      randomUUID(),
      { x: 400, y: 400 },
      820
    )
    const second = placeNew(
      addObject(emptyObjects(), first),
      { kind: 'image', asset: asset(300, 300) },
      randomUUID(),
      { x: 400, y: 400 },
      820
    )
    expect(second.x).not.toBe(first.x)
  })
})

describe('setImageSelected', () => {
  const pic = () =>
    newObject(
      { kind: 'image', asset: { id: 'b'.repeat(64), width: 300, height: 200, name: null } },
      randomUUID(),
      { x: 0, y: 0 }
    )
  const stk = () =>
    newObject({ kind: 'sticker', stickerId: 'moon' }, randomUUID(), { x: 200, y: 0 })
  it('sets fit and frame on pictures, and flips stickers', () => {
    const p = pic()
    const q = stk()
    const s = picked(p, q)
    const out = setImageSelected(s, { fit: 'contain', frame: 'polaroid', flipX: true })
    expect(out.objects[0]).toMatchObject({ fit: 'contain', frame: 'polaroid' })
    expect(out.objects[1]).toMatchObject({ flipX: true })
    expect(validateObjects(out.objects as SceneObject[])).toBeNull()
  })
  it('leaves other kinds, locked objects and unchanged settings alone', () => {
    const p = { ...pic(), locked: true }
    const s = picked(p)
    expect(setImageSelected(s, { frame: 'rounded' })).toBe(s)
    const n = sticky()
    const t = picked(n)
    expect(setImageSelected(t, { fit: 'fill', flipX: true })).toBe(t)
    const u = picked(pic())
    expect(setImageSelected(u, { fit: 'cover' })).toBe(u)
  })
})
