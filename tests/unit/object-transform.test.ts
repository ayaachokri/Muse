import { describe, expect, it } from 'vitest'
import {
  HANDLE_SIGNS,
  LIMITS,
  angleOf,
  clampZoom,
  centerOf,
  move,
  normalizeAngle,
  pageHeightFor,
  pointerToPage,
  resize,
  rotateBy,
  rotateByDrag,
  rotateVector,
  rotatedBounds,
  roundForStorage,
  screenToPageDelta,
  stepZoom,
  alignBoxes,
  boundsOfBoxes,
  distributeBoxes,
  snapMove,
  type Rect,
  groupScaleLimits,
  handleCursor,
  resizeGroup,
  rotateAbout,
  rotateGroup,
  scaleGroup,
  sweptAngle,
  type Box,
  type HandleId,
  type Point
} from '../../src/renderer/src/features/objects/transform'

/** Deterministic random numbers, so a failure can be reproduced. */
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (r: () => number, lo: number, hi: number) => lo + r() * (hi - lo)
const HANDLES = Object.keys(HANDLE_SIGNS) as HandleId[]
const ZOOMS = [0.5, 1, 2]

/** Independent of the module: where a point given in the box's frame lands on the page. */
function world(b: Box, lx: number, ly: number): Point {
  const t = (b.rotation * Math.PI) / 180
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  return {
    x: cx + lx * Math.cos(t) - ly * Math.sin(t),
    y: cy + lx * Math.sin(t) + ly * Math.cos(t)
  }
}
const near = (a: Point, b: Point) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}
const randomBox = (r: () => number): Box => ({
  x: between(r, 100, 800),
  y: between(r, 100, 800),
  w: between(r, 60, 400),
  h: between(r, 60, 400),
  rotation: between(r, 0, 360)
})

describe('angles and vectors', () => {
  it('rotates clockwise on screen, like CSS', () => {
    const p = rotateVector({ x: 1, y: 0 }, 90)
    expect(p.x).toBeCloseTo(0)
    expect(p.y).toBeCloseTo(1) // east → south (y is down)
  })
  it('normalises to [0, 360)', () => {
    expect(normalizeAngle(-10)).toBe(350)
    expect(normalizeAngle(370)).toBe(10)
    expect(normalizeAngle(360)).toBe(0)
    expect(Object.is(normalizeAngle(-0), 0) || normalizeAngle(-0) === 0).toBe(true)
  })
})

describe('zoom', () => {
  it('turns screen movement into page movement', () => {
    expect(screenToPageDelta({ x: 100, y: -50 }, 0.5)).toEqual({ x: 200, y: -100 })
    expect(screenToPageDelta({ x: 100, y: -50 }, 2)).toEqual({ x: 50, y: -25 })
  })
  it('maps a pointer through the page origin and zoom', () => {
    expect(pointerToPage({ x: 300, y: 200 }, { x: 100, y: 100 }, 2)).toEqual({ x: 100, y: 50 })
  })
  it('clamps zoom to 50–200% and survives garbage', () => {
    expect(clampZoom(0.1)).toBe(0.5)
    expect(clampZoom(9)).toBe(2)
    expect(clampZoom(Number.NaN)).toBe(1)
  })
})

describe('move', () => {
  it('moves by the page delta and stays inside the limits', () => {
    const b: Box = { x: 10, y: 10, w: 100, h: 50, rotation: 30 }
    expect(move(b, { x: 5, y: -3 })).toMatchObject({ x: 15, y: 7, w: 100, h: 50, rotation: 30 })
    expect(move(b, { x: 1e6, y: -1e6 })).toMatchObject({ x: LIMITS.maxPos, y: LIMITS.minPos })
  })
})

describe('resize, unrotated', () => {
  const b: Box = { x: 100, y: 100, w: 200, h: 100, rotation: 0 }
  it('east grows to the right and keeps the left edge', () => {
    expect(resize(b, 'e', { x: 30, y: 99 })).toMatchObject({ x: 100, y: 100, w: 230, h: 100 })
  })
  it('west keeps the right edge', () => {
    const r = resize(b, 'w', { x: -30, y: 0 })
    expect(r).toMatchObject({ x: 70, w: 230 })
    expect(r.x + r.w).toBe(300)
  })
  it('north-west corner keeps the south-east corner', () => {
    const r = resize(b, 'nw', { x: -20, y: -10 })
    expect(r).toMatchObject({ x: 80, y: 90, w: 220, h: 110 })
  })
  it('stops at the minimum size instead of flipping', () => {
    const r = resize(b, 'e', { x: -1000, y: 0 })
    expect(r.w).toBe(LIMITS.minSize)
    expect(r.x).toBe(100)
  })
})

describe('rotate then resize', () => {
  it('east handle of a box turned 90° changes width when the pointer moves down', () => {
    const b: Box = { x: 0, y: 0, w: 100, h: 50, rotation: 90 }
    const r = resize(b, 'e', { x: 0, y: 20 })
    expect(r.w).toBeCloseTo(120)
    expect(r.h).toBeCloseTo(50)
    expect(r.x).toBeCloseTo(-10)
    expect(r.y).toBeCloseTo(10)
    // the west edge, which is the fixed side, did not move on the page
    near(world(r, -r.w / 2, 0), world(b, -b.w / 2, 0))
  })

  it('keeps the opposite corner or edge fixed for every handle, angle and zoom', () => {
    const r = rng(1234)
    for (let i = 0; i < 600; i++) {
      const b = randomBox(r)
      const handle = HANDLES[i % HANDLES.length] as HandleId
      const { sx, sy } = HANDLE_SIGNS[handle]
      const zoom = ZOOMS[i % ZOOMS.length] as number
      // The pointer moves on screen; MUSE converts it before calling resize.
      const screen = { x: between(r, -80, 80) * zoom, y: between(r, -80, 80) * zoom }
      const out = resize(b, handle, screenToPageDelta(screen, zoom))
      near(
        world(out, -sx * (out.w / 2), -sy * (out.h / 2)),
        world(b, -sx * (b.w / 2), -sy * (b.h / 2))
      )
      expect(out.rotation).toBeCloseTo(b.rotation, 9)
    }
  })

  it('gives the same result at 50%, 100% and 200% for the same movement on the page', () => {
    const b: Box = { x: 300, y: 200, w: 160, h: 120, rotation: 37 }
    const page = { x: 24, y: -18 }
    const results = ZOOMS.map((z) =>
      resize(b, 'se', screenToPageDelta({ x: page.x * z, y: page.y * z }, z))
    )
    for (const r of results) {
      expect(r.w).toBeCloseTo((results[0] as Box).w, 9)
      expect(r.x).toBeCloseTo((results[0] as Box).x, 9)
      expect(r.y).toBeCloseTo((results[0] as Box).y, 9)
    }
  })

  it('the size change equals the pointer movement along the handle’s own axis', () => {
    const r = rng(99)
    for (let i = 0; i < 200; i++) {
      const b = randomBox(r)
      const d = { x: between(r, -50, 50), y: between(r, -50, 50) }
      const out = resize(b, 'e', d)
      const along =
        d.x * Math.cos((b.rotation * Math.PI) / 180) + d.y * Math.sin((b.rotation * Math.PI) / 180)
      expect(out.w - b.w).toBeCloseTo(along, 6)
      expect(out.h).toBeCloseTo(b.h, 9)
    }
  })
})

describe('resize options', () => {
  it('keeps proportions for every handle when asked', () => {
    const r = rng(7)
    for (let i = 0; i < 300; i++) {
      const b = randomBox(r)
      const handle = HANDLES[i % HANDLES.length] as HandleId
      const out = resize(
        b,
        handle,
        { x: between(r, -90, 90), y: between(r, -90, 90) },
        { keepAspect: true }
      )
      expect(out.w / out.h).toBeCloseTo(b.w / b.h, 6)
      const { sx, sy } = HANDLE_SIGNS[handle]
      near(
        world(out, -sx * (out.w / 2), -sy * (out.h / 2)),
        world(b, -sx * (b.w / 2), -sy * (b.h / 2))
      )
    }
  })

  it('keeps proportions at the minimum size', () => {
    const b: Box = { x: 0, y: 0, w: 400, h: 100, rotation: 0 }
    const out = resize(b, 'se', { x: -5000, y: -5000 }, { keepAspect: true })
    expect(out.h).toBeGreaterThanOrEqual(LIMITS.minSize)
    expect(out.w / out.h).toBeCloseTo(4, 6)
  })

  it('grows about the centre with fromCenter', () => {
    const r = rng(21)
    for (let i = 0; i < 100; i++) {
      const b = randomBox(r)
      const out = resize(
        b,
        HANDLES[i % 8] as HandleId,
        { x: between(r, -40, 40), y: between(r, -40, 40) },
        { fromCenter: true }
      )
      near(centerOf(out), centerOf(b))
    }
  })
})

describe('rotate by dragging', () => {
  const b: Box = { x: 100, y: 100, w: 100, h: 100, rotation: 0 } // centre (150, 150)
  it('turns by the angle the pointer sweeps around the centre', () => {
    const out = rotateByDrag(b, { x: 250, y: 150 }, { x: 150, y: 250 }) // east → south
    expect(out.rotation).toBeCloseTo(90)
  })
  it('adds to the starting rotation and wraps', () => {
    const start = { ...b, rotation: 350 }
    const out = rotateByDrag(start, { x: 250, y: 150 }, { x: 250, y: 170 })
    // 350° + atan(20 / 100) ≈ 11.31° = 361.31° → wraps to 1.31°
    expect(out.rotation).toBeCloseTo(1.31, 2)
  })
  it('snaps to 15° steps', () => {
    const out = rotateByDrag(b, { x: 250, y: 150 }, { x: 250, y: 175 }, { snap: true })
    expect(out.rotation % 15).toBe(0)
  })
  it('does not depend on zoom', () => {
    const origin = { x: 40, y: 60 }
    const results = ZOOMS.map((z) => {
      const toScreen = (p: Point): Point => ({ x: p.x * z + origin.x, y: p.y * z + origin.y })
      const s0 = toScreen({ x: 250, y: 150 })
      const s1 = toScreen({ x: 190, y: 260 })
      return rotateByDrag(b, pointerToPage(s0, origin, z), pointerToPage(s1, origin, z)).rotation
    })
    expect(results[1]).toBeCloseTo(results[0] as number, 9)
    expect(results[2]).toBeCloseTo(results[0] as number, 9)
  })
  it('keeps position and size, and keyboard rotation wraps', () => {
    const out = rotateBy(b, -20)
    expect(out).toMatchObject({ x: 100, y: 100, w: 100, h: 100, rotation: 340 })
    expect(angleOf({ x: 0, y: 0 }, { x: 0, y: 5 })).toBeCloseTo(90)
  })
  it('a rotated box can then be resized from the new angle (rotate, resize, rotate back)', () => {
    const turned = rotateBy({ x: 50, y: 50, w: 100, h: 40, rotation: 0 }, 45)
    const grown = resize(turned, 'se', { x: 30, y: 30 })
    near(world(grown, -grown.w / 2, -grown.h / 2), world(turned, -turned.w / 2, -turned.h / 2))
    expect(rotateBy(grown, -45).rotation).toBe(0)
  })
})

describe('bounds and page height', () => {
  it('bounds of a box turned 90° swap width and height around the centre', () => {
    const r = rotatedBounds({ x: 0, y: 0, w: 100, h: 50, rotation: 90 })
    expect(r.x).toBeCloseTo(25)
    expect(r.y).toBeCloseTo(-25)
    expect(r.w).toBeCloseTo(50)
    expect(r.h).toBeCloseTo(100)
  })
  it('the page grows to cover the lowest object plus a margin', () => {
    const boxes: Box[] = [{ x: 0, y: 1500, w: 100, h: 100, rotation: 0 }]
    expect(pageHeightFor(boxes, 900, 1100)).toBe(1680)
    expect(pageHeightFor([], 900, 1100)).toBe(1100)
    expect(pageHeightFor([], 1400, 1100)).toBe(1400)
  })
})

describe('storage precision', () => {
  it('rounds to 0.01 once and keeps rotation in range', () => {
    const out = roundForStorage({ x: 10.123456, y: 0.005, w: 99.999, h: 8, rotation: 359.999 })
    expect(out).toEqual({ x: 10.12, y: 0.01, w: 100, h: 8, rotation: 0 })
  })
})

describe('stepZoom', () => {
  it('walks up and down the levels and stops at 50% and 200%', () => {
    expect(stepZoom(1, 1)).toBe(1.25)
    expect(stepZoom(1, -1)).toBe(0.75)
    expect(stepZoom(2, 1)).toBe(2)
    expect(stepZoom(0.5, -1)).toBe(0.5)
    expect(stepZoom(0.5, 1)).toBe(0.75)
  })
  it('snaps from an in-between value and survives garbage', () => {
    expect(stepZoom(1.1, 1)).toBe(1.25)
    expect(stepZoom(1.1, -1)).toBe(1)
    expect(stepZoom(Number.NaN, 1)).toBe(1.25)
  })
})

describe('rotateAbout and sweptAngle', () => {
  const c = { x: 100, y: 100 }
  it('turns by the angle swept, in any shared coordinate space', () => {
    expect(rotateAbout(30, c, { x: 200, y: 100 }, { x: 100, y: 200 })).toBeCloseTo(120)
    expect(sweptAngle(c, { x: 200, y: 100 }, { x: 100, y: 200 })).toBeCloseTo(90)
  })
  it('is the same at every zoom when the points are in screen pixels', () => {
    for (const z of [0.5, 1, 2]) {
      const sc = { x: c.x * z + 40, y: c.y * z + 60 }
      const a = { x: 200 * z + 40, y: 100 * z + 60 }
      const b = { x: 130 * z + 40, y: 230 * z + 60 }
      expect(rotateAbout(10, sc, a, b)).toBeCloseTo(
        rotateAbout(10, c, { x: 200, y: 100 }, { x: 130, y: 230 }),
        9
      )
    }
  })
  it('snaps the result, or the sweep, to 15°', () => {
    expect(rotateAbout(0, c, { x: 200, y: 100 }, { x: 200, y: 125 }, { snap: true }) % 15).toBe(0)
    expect(sweptAngle(c, { x: 200, y: 100 }, { x: 200, y: 125 }, { snap: true }) % 15).toBe(0)
  })
  it('wraps into [0, 360)', () => {
    const r = rotateAbout(350, c, { x: 200, y: 100 }, { x: 200, y: 120 })
    expect(r).toBeGreaterThanOrEqual(0)
    expect(r).toBeLessThan(360)
  })
})

describe('handleCursor', () => {
  it('points along the handle for an upright box', () => {
    expect(handleCursor('e', 0)).toBe('ew-resize')
    expect(handleCursor('n', 0)).toBe('ns-resize')
    expect(handleCursor('se', 0)).toBe('nwse-resize')
    expect(handleCursor('ne', 0)).toBe('nesw-resize')
  })
  it('turns with the box', () => {
    expect(handleCursor('e', 90)).toBe('ns-resize')
    expect(handleCursor('se', 90)).toBe('nesw-resize')
    expect(handleCursor('n', 45)).toBe('nesw-resize')
    expect(handleCursor('e', 180)).toBe('ew-resize')
  })
})

describe('several objects at once', () => {
  const group = (): Box[] => [
    { x: 100, y: 100, w: 80, h: 60, rotation: 0 },
    { x: 260, y: 180, w: 120, h: 90, rotation: 30 },
    { x: 150, y: 300, w: 50, h: 50, rotation: 200 }
  ]
  const centerOfBounds = (bs: Box[]) => {
    const r = boundsOfBoxes(bs)
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  }

  it('bounds of a set cover every turned box', () => {
    const r = boundsOfBoxes(group())
    for (const b of group()) {
      const rb = rotatedBounds(b)
      expect(rb.x).toBeGreaterThanOrEqual(r.x - 1e-9)
      expect(rb.y + rb.h).toBeLessThanOrEqual(r.y + r.h + 1e-9)
    }
    expect(boundsOfBoxes([])).toEqual({ x: 0, y: 0, w: 0, h: 0 })
  })

  it('rotating a group keeps every distance between centres, and turns each box', () => {
    const before = group()
    const about = centerOfBounds(before)
    const after = rotateGroup(before, about, 70)
    const dist = (a: Box, b: Box) =>
      Math.hypot(centerOf(a).x - centerOf(b).x, centerOf(a).y - centerOf(b).y)
    expect(dist(after[0] as Box, after[1] as Box)).toBeCloseTo(
      dist(before[0] as Box, before[1] as Box),
      6
    )
    expect(dist(after[1] as Box, after[2] as Box)).toBeCloseTo(
      dist(before[1] as Box, before[2] as Box),
      6
    )
    expect(after[1]?.rotation).toBeCloseTo(100)
    expect(after[2]?.rotation).toBeCloseTo(270)
    expect(after[0]).toMatchObject({ w: 80, h: 60 })
  })

  it('rotating by an angle and then back restores the group', () => {
    const before = group()
    const about = centerOfBounds(before)
    const back = rotateGroup(rotateGroup(before, about, 123), about, -123)
    back.forEach((b, i) => {
      const o = before[i] as Box
      expect(b.x).toBeCloseTo(o.x, 6)
      expect(b.y).toBeCloseTo(o.y, 6)
      expect(b.rotation).toBeCloseTo(o.rotation, 6)
    })
  })

  it('scaling about a point scales the whole outline about that point', () => {
    const before = group()
    const b0 = boundsOfBoxes(before)
    const anchor = { x: b0.x, y: b0.y }
    const after = scaleGroup(before, anchor, 1.5)
    const b1 = boundsOfBoxes(after)
    expect(b1.x).toBeCloseTo(b0.x, 6)
    expect(b1.y).toBeCloseTo(b0.y, 6)
    expect(b1.w).toBeCloseTo(b0.w * 1.5, 6)
    expect(b1.h).toBeCloseTo(b0.h * 1.5, 6)
    after.forEach((b, i) => {
      const o = before[i] as Box
      expect(b.w / b.h).toBeCloseTo(o.w / o.h, 9)
      expect(b.rotation).toBe(o.rotation)
    })
  })

  it('stops at the size limits, and 1 is always allowed', () => {
    const tiny: Box[] = [
      { x: 0, y: 0, w: 8, h: 8, rotation: 0 },
      { x: 50, y: 0, w: 200, h: 100, rotation: 0 }
    ]
    const { min, max } = groupScaleLimits(tiny)
    expect(min).toBe(1)
    expect(max).toBeGreaterThanOrEqual(1)
    const shrunk = scaleGroup(tiny, { x: 0, y: 0 }, 0.01)
    expect(Math.min(...shrunk.flatMap((b) => [b.w, b.h]))).toBeGreaterThanOrEqual(LIMITS.minSize)
    const grown = scaleGroup(tiny, { x: 0, y: 0 }, 1e6)
    expect(Math.max(...grown.flatMap((b) => [b.w, b.h]))).toBeLessThanOrEqual(LIMITS.maxSize)
  })

  it('dragging a corner keeps the opposite corner of the outline where it was', () => {
    const r = rng(5)
    for (const handle of ['nw', 'ne', 'se', 'sw'] as const) {
      const before = group()
      const b0 = boundsOfBoxes(before)
      const after = resizeGroup(before, handle, { x: between(r, 10, 60), y: between(r, 10, 60) })
      const b1 = boundsOfBoxes(after)
      const fixedX = handle === 'nw' || handle === 'sw' ? b0.x + b0.w : b0.x
      const fixedY = handle === 'nw' || handle === 'ne' ? b0.y + b0.h : b0.y
      const fx1 = handle === 'nw' || handle === 'sw' ? b1.x + b1.w : b1.x
      const fy1 = handle === 'nw' || handle === 'ne' ? b1.y + b1.h : b1.y
      expect(fx1).toBeCloseTo(fixedX, 6)
      expect(fy1).toBeCloseTo(fixedY, 6)
      expect(b1.w / b1.h).toBeCloseTo(b0.w / b0.h, 6)
    }
  })

  it('grows from the centre with fromCenter', () => {
    const before = group()
    const c0 = centerOfBounds(before)
    const after = resizeGroup(before, 'se', { x: 30, y: 30 }, { fromCenter: true })
    const c1 = centerOfBounds(after)
    expect(c1.x).toBeCloseTo(c0.x, 6)
    expect(c1.y).toBeCloseTo(c0.y, 6)
    expect(boundsOfBoxes(after).w).toBeGreaterThan(boundsOfBoxes(before).w)
  })

  it('an empty or flat group is returned unchanged', () => {
    expect(resizeGroup([], 'se', { x: 5, y: 5 })).toEqual([])
  })
})

describe('snapMove', () => {
  const targets: Rect[] = [{ x: 300, y: 200, w: 100, h: 80 }]
  it('pulls the moving group onto the page edge, the page middle, or a neighbour', () => {
    expect(snapMove({ x: 4, y: 500, w: 50, h: 50 }, [], 800, 6).dx).toBe(-4) // left edge
    expect(snapMove({ x: 376, y: 500, w: 50, h: 50 }, [], 800, 6).dx).toBe(-1) // middle at 400
    expect(snapMove({ x: 305, y: 500, w: 50, h: 50 }, targets, 800, 6).dx).toBe(-5) // left to left
    expect(snapMove({ x: 500, y: 203, w: 50, h: 50 }, targets, 800, 6).dy).toBe(-3) // top to top
  })
  it('does nothing beyond the threshold', () => {
    const r = snapMove({ x: 330, y: 500, w: 50, h: 50 }, [], 800, 6)
    expect(r).toMatchObject({ dx: 0, dy: 0, guidesX: [], guidesY: [] })
  })
  it('takes the closest pull when several are in reach', () => {
    const r = snapMove(
      { x: 302, y: 500, w: 50, h: 50 },
      [
        { x: 300, y: 0, w: 10, h: 10 },
        { x: 304, y: 0, w: 10, h: 10 }
      ],
      800,
      6
    )
    expect(r.dx).toBe(-2)
  })
  it('names every line that ends up aligned, so guides can be drawn', () => {
    const r = snapMove({ x: 302, y: 202, w: 100, h: 80 }, targets, 800, 6)
    expect(r.dx).toBe(-2)
    expect(r.dy).toBe(-2)
    expect(r.guidesX).toContain(300)
    expect(r.guidesX).toContain(400) // right edges line up too
    expect(r.guidesY).toContain(200)
  })
  it('aligns middles as well as edges', () => {
    const r = snapMove({ x: 702, y: 500, w: 50, h: 50 }, [{ x: 650, y: 0, w: 150, h: 10 }], 800, 6)
    expect(r.dx).toBe(-2) // its middle (727 → 725) meets the neighbour's middle
  })
})

describe('alignBoxes', () => {
  const set = (): Box[] => [
    { x: 100, y: 100, w: 50, h: 40, rotation: 0 },
    { x: 220, y: 160, w: 80, h: 60, rotation: 0 },
    { x: 400, y: 120, w: 30, h: 90, rotation: 0 }
  ]
  it('lines up each side and each middle against the outline of the set', () => {
    const lefts = alignBoxes(set(), 'left').map((b) => b.x)
    expect(lefts).toEqual([100, 100, 100])
    const rights = alignBoxes(set(), 'right').map((b) => b.x + b.w)
    expect(rights).toEqual([430, 430, 430])
    const tops = alignBoxes(set(), 'top').map((b) => b.y)
    expect(tops).toEqual([100, 100, 100])
    const bottoms = alignBoxes(set(), 'bottom').map((b) => b.y + b.h)
    expect(bottoms).toEqual([220, 220, 220])
    const centres = alignBoxes(set(), 'center').map((b) => b.x + b.w / 2)
    expect(centres.every((c) => Math.abs(c - 265) < 1e-9)).toBe(true)
    const middles = alignBoxes(set(), 'middle').map((b) => b.y + b.h / 2)
    expect(middles.every((m) => Math.abs(m - 160) < 1e-9)).toBe(true)
  })
  it('uses the outline of a turned box, and never changes sizes or turns', () => {
    const turned: Box = { x: 300, y: 100, w: 100, h: 20, rotation: 90 } // outline is 20 wide, 100 tall
    const out = alignBoxes([{ x: 100, y: 100, w: 50, h: 40, rotation: 0 }, turned], 'left')
    const r = rotatedBounds(out[1] as Box)
    expect(r.x).toBeCloseTo(100, 6)
    expect(out[1]).toMatchObject({ w: 100, h: 20, rotation: 90 })
  })
})

describe('distributeBoxes', () => {
  const row = (): Box[] => [
    { x: 100, y: 10, w: 40, h: 40, rotation: 0 },
    { x: 150, y: 10, w: 100, h: 40, rotation: 0 },
    { x: 600, y: 10, w: 60, h: 40, rotation: 0 },
    { x: 300, y: 10, w: 20, h: 40, rotation: 0 }
  ]
  it('makes the gaps between neighbours equal and keeps the two ends where they are', () => {
    const out = distributeBoxes(row(), 'horizontal')
    expect(out[0]?.x).toBe(100)
    expect(out[2]).toMatchObject({ x: 600, w: 60 })
    const sorted = [...out].sort((a, b) => a.x - b.x)
    const gaps = sorted.slice(1).map((b, i) => b.x - ((sorted[i] as Box).x + (sorted[i] as Box).w))
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9)
  })
  it('works vertically and returns boxes in the order it was given them', () => {
    const col = row().map((b, i) => ({
      ...b,
      x: 10,
      y: [100, 150, 600, 300][i] as number,
      w: 40,
      h: [40, 100, 60, 20][i] as number
    }))
    const out = distributeBoxes(col, 'vertical')
    expect(out.map((b) => b.y)[0]).toBe(100)
    expect(out[2]?.y).toBe(600)
    expect(out[1]?.h).toBe(100)
  })
  it('leaves fewer than three alone', () => {
    const two = row().slice(0, 2)
    expect(distributeBoxes(two, 'horizontal')).toEqual(two)
  })
})
