/**
 * Geometry for page objects: move, resize and rotate. Pure maths, no DOM and no React, so every
 * hard case (rotate-then-resize, zoom) can be unit-tested exactly. See docs/PHASE_5_DECISIONS.md.
 *
 * Conventions
 * - Page space: logical pixels from the page's top-left, y pointing down, at 100% zoom.
 * - A box is stored UNROTATED (`x`, `y`, `w`, `h`) and turns about its own centre by `rotation`
 *   degrees, clockwise on screen: the same meaning as CSS `rotate()`.
 * - Zoom is only a scale between screen and page space. Everything below works in page space;
 *   call `screenToPageDelta` / `pointerToPage` once, at the edge, with the current zoom.
 */

import { OBJECT_LIMITS } from '@shared/model/objects'

export interface Point {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
  /** Degrees about the centre, clockwise. Results are always normalised to [0, 360). */
  rotation: number
}

export type HandleId = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

/** Which way each handle pulls, in the object's own (unrotated) frame. */
export const HANDLE_SIGNS: Readonly<
  Record<HandleId, Readonly<{ sx: -1 | 0 | 1; sy: -1 | 0 | 1 }>>
> = {
  n: { sx: 0, sy: -1 },
  ne: { sx: 1, sy: -1 },
  e: { sx: 1, sy: 0 },
  se: { sx: 1, sy: 1 },
  s: { sx: 0, sy: 1 },
  sw: { sx: -1, sy: 1 },
  w: { sx: -1, sy: 0 },
  nw: { sx: -1, sy: -1 }
}

/** From docs/DATA_MODEL.md §11. */
export const LIMITS = {
  minSize: OBJECT_LIMITS.minSize,
  maxSize: OBJECT_LIMITS.maxSize,
  minPos: OBJECT_LIMITS.minPos,
  maxPos: OBJECT_LIMITS.maxPos
} as const

export const ZOOM = { min: 0.5, max: 2, default: 1 } as const

/** The zoom levels the buttons step through. */
export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const

/** The next level up (`1`) or down (`-1`) from the current zoom, staying within 50–200%. */
export function stepZoom(current: number, dir: 1 | -1): number {
  const z = clampZoom(current)
  if (dir > 0) return ZOOM_STEPS.find((s) => s > z + 1e-9) ?? ZOOM.max
  return [...ZOOM_STEPS].reverse().find((s) => s < z - 1e-9) ?? ZOOM.min
}

export const clampZoom = (z: number): number =>
  Number.isFinite(z) ? Math.min(ZOOM.max, Math.max(ZOOM.min, z)) : ZOOM.default

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const RAD = Math.PI / 180

/** Degrees → [0, 360). */
export function normalizeAngle(deg: number): number {
  const a = deg % 360
  const n = a < 0 ? a + 360 : a
  // -0 and 360 - 1e-14 should both read as 0 once rounded for storage
  return n === 360 ? 0 : n
}

/** Rotate a vector about the origin, clockwise on screen (y down), like CSS `rotate()`. */
export function rotateVector(p: Point, deg: number): Point {
  const c = Math.cos(deg * RAD)
  const s = Math.sin(deg * RAD)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

export const centerOf = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** A point given in the box's own frame (origin at its centre) → page space. */
export function localToPage(b: Box, local: Point): Point {
  const c = centerOf(b)
  const r = rotateVector(local, b.rotation)
  return { x: c.x + r.x, y: c.y + r.y }
}

// ───────────────────────── zoom ─────────────────────────

/** A pointer movement in screen pixels → the same movement in page pixels. */
export const screenToPageDelta = (d: Point, zoom: number): Point => {
  const z = clampZoom(zoom)
  return { x: d.x / z, y: d.y / z }
}

/** A screen position → page space, given where the page's top-left sits on screen. */
export const pointerToPage = (screen: Point, pageOrigin: Point, zoom: number): Point => {
  const z = clampZoom(zoom)
  return { x: (screen.x - pageOrigin.x) / z, y: (screen.y - pageOrigin.y) / z }
}

// ───────────────────────── limits ─────────────────────────

const withinLimits = (b: Box): Box => ({
  x: clamp(b.x, LIMITS.minPos, LIMITS.maxPos),
  y: clamp(b.y, LIMITS.minPos, LIMITS.maxPos),
  w: clamp(b.w, LIMITS.minSize, LIMITS.maxSize),
  h: clamp(b.h, LIMITS.minSize, LIMITS.maxSize),
  rotation: normalizeAngle(b.rotation)
})

/** Round to storage precision (0.01 px, 0.01°) once, when a gesture ends. Not on every move. */
export function roundForStorage(b: Box): Box {
  const r = (v: number): number => Math.round(v * 100) / 100
  const out = withinLimits({ x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h), rotation: r(b.rotation) })
  return { ...out, rotation: normalizeAngle(out.rotation) }
}

// ───────────────────────── move ─────────────────────────

export function move(b: Box, pageDelta: Point): Box {
  return withinLimits({ ...b, x: b.x + pageDelta.x, y: b.y + pageDelta.y })
}

// ───────────────────────── resize ─────────────────────────

export interface ResizeOptions {
  /** Keep width : height. Corner handles follow the larger change; edge handles scale both. */
  keepAspect?: boolean
  /** Grow or shrink about the centre instead of the opposite edge (Alt-drag). */
  fromCenter?: boolean
}

/**
 * Drag `handle` by `pageDelta` (page space), starting from `start`.
 *
 * The pointer movement is first turned into the object's own frame, so dragging the "east" handle
 * of a box turned 90° changes its width even though the pointer moves down the page. The edge or
 * corner opposite the handle (or the centre, with `fromCenter`) stays exactly where it was in
 * page space. Sizes stop at the limits instead of flipping through zero.
 */
export function resize(
  start: Box,
  handle: HandleId,
  pageDelta: Point,
  opts: ResizeOptions = {}
): Box {
  const { sx, sy } = HANDLE_SIGNS[handle]
  const local = rotateVector(pageDelta, -start.rotation)
  const k = opts.fromCenter ? 2 : 1

  let w = start.w + sx * local.x * k
  let h = start.h + sy * local.y * k

  if (opts.keepAspect) {
    let s: number
    if (sx !== 0 && sy !== 0) s = Math.max(w / start.w, h / start.h)
    else if (sx !== 0) s = w / start.w
    else s = h / start.h
    const sMin = Math.max(LIMITS.minSize / start.w, LIMITS.minSize / start.h)
    const sMax = Math.min(LIMITS.maxSize / start.w, LIMITS.maxSize / start.h)
    s = clamp(s, sMin, Math.max(sMin, sMax))
    w = start.w * s
    h = start.h * s
  } else {
    w = clamp(w, LIMITS.minSize, LIMITS.maxSize)
    h = clamp(h, LIMITS.minSize, LIMITS.maxSize)
  }

  // Keep the fixed point where it was: find it before and after, then re-centre.
  const fixedBefore: Point = opts.fromCenter
    ? { x: 0, y: 0 }
    : { x: (-sx * start.w) / 2, y: (-sy * start.h) / 2 }
  const fixedAfter: Point = opts.fromCenter
    ? { x: 0, y: 0 }
    : { x: (-sx * w) / 2, y: (-sy * h) / 2 }
  const anchor = localToPage(start, fixedBefore)
  const shift = rotateVector(fixedAfter, start.rotation)
  const cx = anchor.x - shift.x
  const cy = anchor.y - shift.y

  return withinLimits({ x: cx - w / 2, y: cy - h / 2, w, h, rotation: start.rotation })
}

// ───────────────────────── rotate ─────────────────────────

/** Angle in degrees of the line from `center` to `p`, clockwise from "east", y down. */
export const angleOf = (center: Point, p: Point): number =>
  Math.atan2(p.y - center.y, p.x - center.x) / RAD

export interface RotateOptions {
  /** Snap the result to multiples of `step` degrees (Shift-drag). */
  snap?: boolean
  step?: number
}

/**
 * Rotate by dragging: the box turns by the angle the pointer has swept around its centre since
 * the gesture began. Both pointer positions are in page space (see `pointerToPage`); a uniform
 * zoom does not change angles, so this is zoom-independent.
 */
export function rotateByDrag(
  start: Box,
  startPointer: Point,
  pointer: Point,
  opts: RotateOptions = {}
): Box {
  return {
    ...start,
    rotation: rotateAbout(start.rotation, centerOf(start), startPointer, pointer, opts)
  }
}

/**
 * The rotation a box ends up with when the pointer sweeps from `startPointer` to `pointer`
 * around `center`. All three points only need to share one coordinate space, so screen pixels
 * work as well as page pixels: a uniform zoom never changes an angle.
 */
export function rotateAbout(
  startRotation: number,
  center: Point,
  startPointer: Point,
  pointer: Point,
  opts: RotateOptions = {}
): number {
  const swept = angleOf(center, pointer) - angleOf(center, startPointer)
  let rotation = startRotation + swept
  if (opts.snap) {
    const step = opts.step && opts.step > 0 ? opts.step : 15
    rotation = Math.round(rotation / step) * step
  }
  return normalizeAngle(rotation)
}

/** The angle a group turns by, for a pointer sweep, optionally snapped to steps. */
export function sweptAngle(
  center: Point,
  startPointer: Point,
  pointer: Point,
  opts: RotateOptions = {}
): number {
  const swept = angleOf(center, pointer) - angleOf(center, startPointer)
  if (!opts.snap) return swept
  const step = opts.step && opts.step > 0 ? opts.step : 15
  return Math.round(swept / step) * step
}

const HANDLE_ANGLE: Record<HandleId, number> = {
  e: 0,
  se: 45,
  s: 90,
  sw: 135,
  w: 180,
  nw: 225,
  n: 270,
  ne: 315
}
const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const

/** The resize cursor that points along a handle once the object has been turned. */
export function handleCursor(handle: HandleId, rotation: number): string {
  const effective = (((HANDLE_ANGLE[handle] + rotation) % 180) + 180) % 180
  return RESIZE_CURSORS[Math.round(effective / 45) % 4] as string
}

/** Keyboard rotation. */
export const rotateBy = (b: Box, deg: number): Box => ({
  ...b,
  rotation: normalizeAngle(b.rotation + deg)
})

// ───────────────────────── bounds ─────────────────────────

/** The smallest upright rectangle that contains the box once it is turned. */
export function rotatedBounds(b: Box): { x: number; y: number; w: number; h: number } {
  const corners = [
    { x: -b.w / 2, y: -b.h / 2 },
    { x: b.w / 2, y: -b.h / 2 },
    { x: b.w / 2, y: b.h / 2 },
    { x: -b.w / 2, y: b.h / 2 }
  ].map((p) => localToPage(b, p))
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

// ───────────────────────── several objects at once ─────────────────────────

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type CornerHandle = 'nw' | 'ne' | 'se' | 'sw'

/** The upright rectangle around a set of (possibly turned) boxes. */
export function boundsOfBoxes(boxes: readonly Box[]): Rect {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const b of boxes) {
    const r = rotatedBounds(b)
    x0 = Math.min(x0, r.x)
    y0 = Math.min(y0, r.y)
    x1 = Math.max(x1, r.x + r.w)
    y1 = Math.max(y1, r.y + r.h)
  }
  return boxes.length === 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Turn a set of boxes about one point, as a rigid group: positions orbit it, each also turns. */
export function rotateGroup(boxes: readonly Box[], about: Point, deg: number): Box[] {
  return boxes.map((b) => {
    const c = centerOf(b)
    const r = rotateVector({ x: c.x - about.x, y: c.y - about.y }, deg)
    return withinLimits({
      x: about.x + r.x - b.w / 2,
      y: about.y + r.y - b.h / 2,
      w: b.w,
      h: b.h,
      rotation: b.rotation + deg
    })
  })
}

/**
 * The range of scale factors that keep every box between the minimum and maximum size. It always
 * contains 1, because every box already satisfies the limits.
 */
export function groupScaleLimits(boxes: readonly Box[]): { min: number; max: number } {
  let min = 0
  let max = Infinity
  for (const b of boxes) {
    min = Math.max(min, LIMITS.minSize / Math.min(b.w, b.h))
    max = Math.min(max, LIMITS.maxSize / Math.max(b.w, b.h))
  }
  return { min: Math.min(min, 1), max: Math.max(max, 1) }
}

/** Scale a set of boxes uniformly about `anchor`. Shapes keep their proportions and turn. */
export function scaleGroup(boxes: readonly Box[], anchor: Point, factor: number): Box[] {
  const { min, max } = groupScaleLimits(boxes)
  const s = clamp(factor, min, max)
  return boxes.map((b) => {
    const c = centerOf(b)
    const cx = anchor.x + s * (c.x - anchor.x)
    const cy = anchor.y + s * (c.y - anchor.y)
    const w = b.w * s
    const h = b.h * s
    return withinLimits({ x: cx - w / 2, y: cy - h / 2, w, h, rotation: b.rotation })
  })
}

const CORNER_SIGNS: Record<CornerHandle, { sx: -1 | 1; sy: -1 | 1 }> = {
  nw: { sx: -1, sy: -1 },
  ne: { sx: 1, sy: -1 },
  se: { sx: 1, sy: 1 },
  sw: { sx: -1, sy: 1 }
}

/**
 * Drag a corner of the group's outline: everything scales together, keeping the outline's
 * proportions, with the opposite corner (or the centre, with `fromCenter`) held in place.
 */
export function resizeGroup(
  boxes: readonly Box[],
  handle: CornerHandle,
  pageDelta: Point,
  opts: { fromCenter?: boolean } = {}
): Box[] {
  const b = boundsOfBoxes(boxes)
  if (b.w <= 0 || b.h <= 0) return boxes.map((x) => ({ ...x }))
  const { sx, sy } = CORNER_SIGNS[handle]
  const k = opts.fromCenter ? 2 : 1
  const s = Math.max((b.w + sx * pageDelta.x * k) / b.w, (b.h + sy * pageDelta.y * k) / b.h)
  const anchor: Point = opts.fromCenter
    ? { x: b.x + b.w / 2, y: b.y + b.h / 2 }
    : { x: sx === 1 ? b.x : b.x + b.w, y: sy === 1 ? b.y : b.y + b.h }
  return scaleGroup(boxes, anchor, s)
}

// ───────────────────────── snapping, aligning, spacing ─────────────────────────

export interface SnapResult {
  /** Extra movement (page pixels) that makes the edges or centres line up. */
  dx: number
  dy: number
  /** Where to draw the guide lines: x positions of vertical lines, y positions of horizontal ones. */
  guidesX: number[]
  guidesY: number[]
}

/** The three lines of a span: its start, middle and end. */
const lines = (start: number, size: number): number[] => [start, start + size / 2, start + size]

/** The closest pull, within `threshold`, from any of `mine` to any of `theirs`. */
function bestPull(mine: readonly number[], theirs: readonly number[], threshold: number): number {
  let best = 0
  let bestDistance = threshold + 1
  for (const m of mine) {
    for (const t of theirs) {
      const d = Math.abs(t - m)
      if (d < bestDistance) {
        bestDistance = d
        best = t - m
      }
    }
  }
  return bestDistance <= threshold ? best : 0
}

/**
 * While dragging, how far to nudge the moving group so that its left, middle or right (and top,
 * middle or bottom) lines up with the page's edges and middle or with another object. `moving` is
 * where the group would be without snapping; `targets` are the other objects' outlines.
 */
export function snapMove(
  moving: Rect,
  targets: readonly Rect[],
  pageWidth: number,
  threshold: number
): SnapResult {
  const xs = [0, pageWidth / 2, pageWidth, ...targets.flatMap((t) => lines(t.x, t.w))]
  const ys = [0, ...targets.flatMap((t) => lines(t.y, t.h))]
  const dx = bestPull(lines(moving.x, moving.w), xs, threshold)
  const dy = bestPull(lines(moving.y, moving.h), ys, threshold)
  const mx = lines(moving.x + dx, moving.w)
  const my = lines(moving.y + dy, moving.h)
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5
  const guidesX = [...new Set(xs.filter((t) => mx.some((m) => near(m, t))))]
  const guidesY = [...new Set(ys.filter((t) => my.some((m) => near(m, t))))]
  return {
    dx,
    dy,
    guidesX: dx === 0 && !guidesX.length ? [] : guidesX,
    guidesY: dy === 0 && !guidesY.length ? [] : guidesY
  }
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export type DistributeAxis = 'horizontal' | 'vertical'

const shifted = (b: Box, dx: number, dy: number): Box =>
  withinLimits({ ...b, x: b.x + dx, y: b.y + dy })

/** Line several boxes up by their outlines (as turned) against the outline around all of them. */
export function alignBoxes(boxes: readonly Box[], mode: AlignMode): Box[] {
  const ref = boundsOfBoxes(boxes)
  return boxes.map((b) => {
    const r = rotatedBounds(b)
    switch (mode) {
      case 'left':
        return shifted(b, ref.x - r.x, 0)
      case 'center':
        return shifted(b, ref.x + ref.w / 2 - (r.x + r.w / 2), 0)
      case 'right':
        return shifted(b, ref.x + ref.w - (r.x + r.w), 0)
      case 'top':
        return shifted(b, 0, ref.y - r.y)
      case 'middle':
        return shifted(b, 0, ref.y + ref.h / 2 - (r.y + r.h / 2))
      case 'bottom':
        return shifted(b, 0, ref.y + ref.h - (r.y + r.h))
    }
  })
}

/**
 * Space three or more boxes evenly: the two outermost stay where they are and the gaps between
 * the outlines of neighbours become equal. Fewer than three are returned unchanged.
 */
export function distributeBoxes(boxes: readonly Box[], axis: DistributeAxis): Box[] {
  if (boxes.length < 3) return boxes.map((b) => ({ ...b }))
  const horizontal = axis === 'horizontal'
  const items = boxes
    .map((box, index) => ({ box, index, r: rotatedBounds(box) }))
    .sort((a, b) => (horizontal ? a.r.x - b.r.x : a.r.y - b.r.y))
  const size = (r: Rect) => (horizontal ? r.w : r.h)
  const start = (r: Rect) => (horizontal ? r.x : r.y)
  const first = items[0] as (typeof items)[number]
  const last = items[items.length - 1] as (typeof items)[number]
  const span = start(last.r) + size(last.r) - start(first.r)
  const gap = (span - items.reduce((sum, it) => sum + size(it.r), 0)) / (items.length - 1)
  const out: Box[] = new Array(boxes.length)
  let cursor = start(first.r)
  for (const it of items) {
    const delta = cursor - start(it.r)
    out[it.index] = horizontal ? shifted(it.box, delta, 0) : shifted(it.box, 0, delta)
    cursor += size(it.r) + gap
  }
  return out
}

/**
 * How tall the page must be so no object is cut off: the lowest edge of any object plus a
 * margin, but never less than the text's own height or the page's minimum.
 */
export function pageHeightFor(
  boxes: readonly Box[],
  textHeight: number,
  minHeight: number,
  margin = 80
): number {
  let lowest = 0
  for (const b of boxes) {
    const r = rotatedBounds(b)
    lowest = Math.max(lowest, r.y + r.h)
  }
  const objects = boxes.length > 0 ? lowest + margin : 0
  return Math.ceil(Math.max(textHeight, minHeight, objects))
}
