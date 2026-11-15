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
  const c = centerOf(start)
  const swept = angleOf(c, pointer) - angleOf(c, startPointer)
  let rotation = start.rotation + swept
  if (opts.snap) {
    const step = opts.step && opts.step > 0 ? opts.step : 15
    rotation = Math.round(rotation / step) * step
  }
  return { ...start, rotation: normalizeAngle(rotation) }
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
