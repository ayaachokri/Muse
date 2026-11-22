import { type NoteDoc } from '@shared/model/noteDoc'
import {
  OBJECT_LIMITS,
  validateObject,
  type ObjectStyle,
  type SceneObject,
  type ShapeName
} from '@shared/model/objects'
import {
  alignBoxes,
  boundsOfBoxes,
  distributeBoxes,
  move,
  resize,
  resizeGroup,
  rotateBy,
  rotateGroup,
  rotateVector,
  roundForStorage,
  type AlignMode,
  type Box,
  type DistributeAxis,
  type Point
} from './transform'

/**
 * The objects on one page and which of them are selected, as plain data with pure functions to
 * change it. No React, no DOM: a change always returns a new state, and the hook that owns the
 * state (useObjects) decides when the page counts as edited.
 *
 * Array order is stacking order within each layer: the last object is on top.
 */
export interface ObjectsState {
  objects: readonly SceneObject[]
  /** Ids, in the order they were selected. Always a subset of `objects`. */
  selected: readonly string[]
}

export const emptyObjects = (objects: readonly SceneObject[] = []): ObjectsState => ({
  objects,
  selected: []
})

const para = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
})

/** What is needed to put an imported picture on the page (a subset of what the import returns). */
export interface PictureInfo {
  id: string
  width: number | null
  height: number | null
  name: string | null
}

export type NewObjectSpec =
  | { kind: 'sticky' }
  | { kind: 'textbox' }
  | { kind: 'shape'; shape: ShapeName }
  | { kind: 'image'; asset: PictureInfo }
  | { kind: 'sticker'; stickerId: string }

/** A picture arrives at its own proportions, no larger than this on its longer side. */
export const PICTURE_START_SIZE = 360

/** What each kind starts as: a sensible size, no colours chosen (so it follows the aesthetic). */
export function newObject(spec: NewObjectSpec, id: string, at: Point): SceneObject {
  const base = {
    id,
    layer: 'above' as const,
    x: Math.round(at.x),
    y: Math.round(at.y),
    rotation: 0,
    locked: false,
    opacity: 1
  }
  switch (spec.kind) {
    case 'sticky':
      return { ...base, kind: 'sticky', w: 200, h: 200, style: {}, text: para('Sticky note') }
    case 'textbox':
      return { ...base, kind: 'textbox', w: 260, h: 90, style: {}, text: para('Text') }
    case 'image': {
      const { width, height, name } = spec.asset
      const w0 = width ?? 240
      const h0 = height ?? 180
      const scale = Math.min(1, PICTURE_START_SIZE / Math.max(w0, h0))
      const clean = (name ?? '')
        .replace(/[\r\n]/g, ' ')
        .trim()
        .slice(0, OBJECT_LIMITS.maxNameLength)
      return {
        ...base,
        kind: 'image',
        w: Math.max(24, Math.round(w0 * scale)),
        h: Math.max(24, Math.round(h0 * scale)),
        style: {},
        source: { type: 'asset', id: spec.asset.id },
        fit: 'cover',
        frame: 'none',
        ...(clean ? { name: clean } : {})
      }
    }
    case 'sticker':
      return {
        ...base,
        kind: 'sticker',
        w: 120,
        h: 120,
        style: {},
        source: { type: 'builtin', id: spec.stickerId },
        flipX: false
      }
    case 'shape': {
      const size =
        spec.shape === 'arrow'
          ? { w: 180, h: 100 }
          : spec.shape === 'tape'
            ? { w: 200, h: 44 }
            : spec.shape === 'line'
              ? { w: 220, h: 12 }
              : { w: 140, h: 140 }
      const style = spec.shape === 'line' ? { strokeWidth: 3 } : {}
      return { ...base, kind: 'shape', shape: spec.shape, ...size, style }
    }
  }
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * A new object, centred on `center` (the middle of what the person is looking at), kept inside
 * the page's width, and nudged down and right until it does not sit exactly on top of another.
 */
export function placeNew(
  s: ObjectsState,
  spec: NewObjectSpec,
  id: string,
  center: Point,
  pageWidth: number
): SceneObject {
  const probe = newObject(spec, id, { x: 0, y: 0 })
  const maxX = Math.max(0, pageWidth - probe.w)
  let x = clampNum(center.x - probe.w / 2, 0, maxX)
  let y = Math.max(0, center.y - probe.h / 2)
  // "On top of another" means centred on (nearly) the same point, whatever the two sizes are.
  const taken = (px: number, py: number) =>
    s.objects.some(
      (o) =>
        Math.abs(o.x + o.w / 2 - (px + probe.w / 2)) < 12 &&
        Math.abs(o.y + o.h / 2 - (py + probe.h / 2)) < 12
    )
  for (let i = 0; i < 30 && taken(x, y); i++) {
    x = clampNum(x + 24, 0, maxX)
    y += 24
  }
  return newObject(spec, id, { x, y })
}

// ───────────────────────── selection ─────────────────────────

export const isSelected = (s: ObjectsState, id: string): boolean => s.selected.includes(id)

export function select(s: ObjectsState, id: string, how: 'replace' | 'toggle'): ObjectsState {
  if (!s.objects.some((o) => o.id === id)) return s
  if (how === 'toggle') {
    return {
      ...s,
      selected: isSelected(s, id) ? s.selected.filter((x) => x !== id) : [...s.selected, id]
    }
  }
  return s.selected.length === 1 && s.selected[0] === id ? s : { ...s, selected: [id] }
}

export const clearSelection = (s: ObjectsState): ObjectsState =>
  s.selected.length === 0 ? s : { ...s, selected: [] }

// ───────────────────────── changing objects ─────────────────────────

/** A new object goes on top, selected. */
export const addObject = (s: ObjectsState, o: SceneObject): ObjectsState => ({
  objects: [...s.objects, o],
  selected: [o.id]
})

/** Delete the selected objects. A locked object is kept: unlock it first. */
export function removeSelected(s: ObjectsState): ObjectsState {
  const doomed = new Set(s.selected.filter((id) => !s.objects.find((o) => o.id === id)?.locked))
  if (doomed.size === 0) return s
  return {
    objects: s.objects.filter((o) => !doomed.has(o.id)),
    selected: s.selected.filter((id) => !doomed.has(id))
  }
}

/** Copy the selected objects a little down and to the right; the copies are selected, unlocked. */
export function duplicateSelected(
  s: ObjectsState,
  newId: () => string,
  offset: number = 16
): ObjectsState {
  const chosen = s.objects.filter((o) => isSelected(s, o.id))
  if (chosen.length === 0) return s
  const copies = chosen.map((o): SceneObject => ({
    ...o,
    id: newId(),
    x: o.x + offset,
    y: o.y + offset,
    locked: false
  }))
  return { objects: [...s.objects, ...copies], selected: copies.map((c) => c.id) }
}

/** Move the given objects by a page-space delta. Locked ones stay put. Positions are stored rounded. */
export function moveObjects(s: ObjectsState, ids: readonly string[], delta: Point): ObjectsState {
  if (delta.x === 0 && delta.y === 0) return s
  const chosen = new Set(ids)
  let changed = false
  const objects = s.objects.map((o) => {
    if (!chosen.has(o.id) || o.locked) return o
    const box = roundForStorage(move(o, delta))
    if (box.x === o.x && box.y === o.y) return o
    changed = true
    return { ...o, x: box.x, y: box.y }
  })
  return changed ? { ...s, objects } : s
}

/** The box part of an object, for the geometry functions. */
export const toBox = (o: SceneObject): Box => ({
  x: o.x,
  y: o.y,
  w: o.w,
  h: o.h,
  rotation: o.rotation
})

/**
 * Whether resizing keeps width : height by default. Pictures, stickers and most shapes do; notes,
 * text boxes, tape and lines are strips and boxes people stretch freely. Shift flips it mid-drag.
 */
export const keepsProportions = (o: SceneObject): boolean =>
  o.kind === 'image' ||
  o.kind === 'sticker' ||
  (o.kind === 'shape' && o.shape !== 'line' && o.shape !== 'tape')

/** Replace the geometry of some objects (after a resize or rotation). Locked ones are skipped. */
export function setBoxes(s: ObjectsState, updates: ReadonlyMap<string, Box>): ObjectsState {
  let changed = false
  const objects = s.objects.map((o) => {
    const box = updates.get(o.id)
    if (!box || o.locked) return o
    const r = roundForStorage(box)
    if (r.x === o.x && r.y === o.y && r.w === o.w && r.h === o.h && r.rotation === o.rotation)
      return o
    changed = true
    return { ...o, ...r }
  })
  return changed ? { ...s, objects } : s
}

/** Select several objects at once (a marquee). `add` keeps what was already selected. */
export function selectIds(
  s: ObjectsState,
  ids: readonly string[],
  how: 'replace' | 'add'
): ObjectsState {
  const real = new Set(s.objects.map((o) => o.id))
  const wanted = ids.filter((id) => real.has(id))
  const next = how === 'add' ? [...s.selected, ...wanted] : [...wanted]
  const unique = [...new Set(next)]
  const same = unique.length === s.selected.length && unique.every((id, i) => id === s.selected[i])
  return same ? s : { ...s, selected: unique }
}

/** Select every object in a layer. */
export const selectLayer = (s: ObjectsState, layer: SceneObject['layer']): ObjectsState =>
  selectIds(
    s,
    s.objects.filter((o) => o.layer === layer).map((o) => o.id),
    'replace'
  )

/** Select every object, in both layers (Arrange mode can reach behind the text). */
export const selectEverything = (s: ObjectsState): ObjectsState =>
  selectIds(
    s,
    s.objects.map((o) => o.id),
    'replace'
  )

// ───────────────────────── locking, layers and stacking order ─────────────────────────

/** Lock or unlock the selected objects. A locked object can be selected but not changed. */
export function setLocked(s: ObjectsState, locked: boolean): ObjectsState {
  let changed = false
  const objects = s.objects.map((o) => {
    if (!isSelected(s, o.id) || o.locked === locked) return o
    changed = true
    return { ...o, locked }
  })
  return changed ? { ...s, objects } : s
}

/**
 * Put the selected objects behind or in front of the text. They land on top of their new layer.
 * A locked object stays where it is: unlock it first.
 */
export function setLayerSelected(s: ObjectsState, layer: SceneObject['layer']): ObjectsState {
  const moving = s.objects.filter((o) => isSelected(s, o.id) && !o.locked && o.layer !== layer)
  if (moving.length === 0) return s
  const ids = new Set(moving.map((o) => o.id))
  return {
    ...s,
    objects: [...s.objects.filter((o) => !ids.has(o.id)), ...moving.map((o) => ({ ...o, layer }))]
  }
}

export type StackMove = 'forward' | 'backward' | 'front' | 'back'

/**
 * Change where the selected objects sit in the stack, within their own layer (the stack is the
 * array order). Objects in a selection that are next to each other move together and keep their
 * order. Moving past a neighbour that is selected too does nothing.
 */
export function reorderSelected(s: ObjectsState, how: StackMove): ObjectsState {
  const objects = [...s.objects]
  let changed = false
  for (const layer of ['below', 'above'] as const) {
    const slots = objects.flatMap((o, i) => (o.layer === layer ? [i] : []))
    const stack = slots.map((i) => objects[i] as SceneObject)
    const picked = (o: SceneObject) => isSelected(s, o.id)
    let next: SceneObject[]
    if (how === 'front') next = [...stack.filter((o) => !picked(o)), ...stack.filter(picked)]
    else if (how === 'back') next = [...stack.filter(picked), ...stack.filter((o) => !picked(o))]
    else {
      next = [...stack]
      if (how === 'forward') {
        for (let i = next.length - 2; i >= 0; i--) {
          if (picked(next[i] as SceneObject) && !picked(next[i + 1] as SceneObject)) {
            ;[next[i], next[i + 1]] = [next[i + 1] as SceneObject, next[i] as SceneObject]
          }
        }
      } else {
        for (let i = 1; i < next.length; i++) {
          if (picked(next[i] as SceneObject) && !picked(next[i - 1] as SceneObject)) {
            ;[next[i], next[i - 1]] = [next[i - 1] as SceneObject, next[i] as SceneObject]
          }
        }
      }
    }
    next.forEach((o, k) => {
      if (objects[slots[k] as number] !== o) {
        objects[slots[k] as number] = o
        changed = true
      }
    })
  }
  return changed ? { ...s, objects } : s
}

// ───────────────────────── lining up and spacing ─────────────────────────

const unlockedSelection = (s: ObjectsState): SceneObject[] =>
  s.objects.filter((o) => isSelected(s, o.id) && !o.locked)

/** Line the selected objects up against each other. Needs two or more that are not locked. */
export function alignSelected(s: ObjectsState, mode: AlignMode): ObjectsState {
  const chosen = unlockedSelection(s)
  if (chosen.length < 2) return s
  const out = alignBoxes(chosen.map(toBox), mode)
  return setBoxes(s, new Map(chosen.map((o, i) => [o.id, out[i] as Box])))
}

/** Space the selected objects evenly. Needs three or more that are not locked. */
export function distributeSelected(s: ObjectsState, axis: DistributeAxis): ObjectsState {
  const chosen = unlockedSelection(s)
  if (chosen.length < 3) return s
  const out = distributeBoxes(chosen.map(toBox), axis)
  return setBoxes(s, new Map(chosen.map((o, i) => [o.id, out[i] as Box])))
}

// ───────────────────────── what a note says, and how objects look ─────────────────────────

/** Replace the text of a sticky note or text box (after editing it). Locked ones are skipped. */
export function setTextOf(s: ObjectsState, id: string, doc: NoteDoc): ObjectsState {
  let changed = false
  const objects = s.objects.map((o) => {
    if (o.id !== id || o.locked || (o.kind !== 'sticky' && o.kind !== 'textbox')) return o
    if (JSON.stringify(o.text) === JSON.stringify(doc)) return o
    if (validateObject({ ...o, text: doc }) !== null) return o // never store what could not be saved
    changed = true
    return { ...o, text: doc }
  })
  return changed ? { ...s, objects } : s
}

/** A change to an object's look. `null` takes a setting away, so the aesthetic decides again. */
export type StylePatch = { [K in keyof ObjectStyle]?: ObjectStyle[K] | null }

/**
 * Change the look of the selected objects that are not locked. Each setting is checked on its
 * own against the same rules a saved page is held to, and one that would not be accepted is
 * ignored, so a control can never put an object into a state that cannot be saved.
 */
export function setStyleSelected(s: ObjectsState, patch: StylePatch): ObjectsState {
  let changed = false
  const objects = s.objects.map((o) => {
    if (!isSelected(s, o.id) || o.locked) return o
    let style: ObjectStyle = { ...o.style }
    for (const [key, value] of Object.entries(patch) as [keyof ObjectStyle, unknown][]) {
      const next: Record<string, unknown> = { ...style }
      if (value === null || value === undefined) delete next[key]
      else next[key] = value
      if (validateObject({ ...o, style: next }) === null) style = next as ObjectStyle
    }
    if (JSON.stringify(style) === JSON.stringify(o.style)) return o
    changed = true
    return { ...o, style }
  })
  return changed ? { ...s, objects } : s
}

/** Opacity of the selected, unlocked objects, 0 to 1. */
export function setOpacitySelected(s: ObjectsState, opacity: number): ObjectsState {
  if (!Number.isFinite(opacity)) return s
  const value = Math.round(Math.min(1, Math.max(0, opacity)) * 100) / 100
  let changed = false
  const objects = s.objects.map((o) => {
    if (!isSelected(s, o.id) || o.locked || o.opacity === value) return o
    changed = true
    return { ...o, opacity: value }
  })
  return changed ? { ...s, objects } : s
}

/** For each setting, what the objects all share, or `mixed` where they differ. */
export type SharedStyle = { [K in keyof ObjectStyle]?: ObjectStyle[K] | 'mixed' }

export function sharedStyle(objects: readonly SceneObject[]): SharedStyle & {
  opacity: number | 'mixed'
} {
  const out: Record<string, unknown> = {}
  const keys = new Set(objects.flatMap((o) => Object.keys(o.style)))
  for (const key of keys) {
    const values = objects.map((o) => (o.style as Record<string, unknown>)[key])
    out[key] = values.every((v) => v === values[0]) ? values[0] : 'mixed'
  }
  const opacities = new Set(objects.map((o) => o.opacity))
  return {
    ...(out as SharedStyle),
    opacity: opacities.size === 1 ? (objects[0]?.opacity ?? 1) : 'mixed'
  }
}

/** Which kinds of setting apply to a selection: text controls only if something has text. */
export function selectionTraits(objects: readonly SceneObject[]): {
  hasText: boolean
  hasFill: boolean
  count: number
} {
  return {
    count: objects.length,
    hasText: objects.some((o) => o.kind === 'sticky' || o.kind === 'textbox'),
    hasFill: objects.some((o) => o.kind !== 'sticker' && o.kind !== 'image')
  }
}

export const STYLE_LIMITS = OBJECT_LIMITS

/** How pictures fill their box, how they are framed, and whether a sticker faces the other way. */
export interface ImagePatch {
  fit?: 'cover' | 'contain' | 'fill'
  frame?: 'none' | 'polaroid' | 'tape' | 'rounded'
  flipX?: boolean
}

/** Change pictures and stickers in the selection (anything else, and locked ones, are skipped). */
export function setImageSelected(s: ObjectsState, patch: ImagePatch): ObjectsState {
  let changed = false
  const objects = s.objects.map((o) => {
    if (!isSelected(s, o.id) || o.locked) return o
    let next: SceneObject = o
    if (o.kind === 'image') {
      next = {
        ...o,
        ...(patch.fit ? { fit: patch.fit } : null),
        ...(patch.frame ? { frame: patch.frame } : null)
      }
    } else if (o.kind === 'sticker' && patch.flipX !== undefined) {
      next = { ...o, flipX: patch.flipX }
    }
    if (next === o || JSON.stringify(next) === JSON.stringify(o)) return o
    if (validateObject(next) !== null) return o
    changed = true
    return next
  })
  return changed ? { ...s, objects } : s
}

export type SelectionOp =
  /** Grow (+) or shrink (−) width and height, in the object's own directions, by pixels. */
  { type: 'resize'; dx: number; dy: number } | { type: 'rotate'; deg: number }

/**
 * The keyboard way to resize and rotate: the same maths the handles use, applied to the selected
 * objects that are not locked. One object turns about its own centre and grows from its top-left
 * corner; several move as one group, about the middle of their outline.
 */
export function transformSelected(s: ObjectsState, op: SelectionOp): ObjectsState {
  const chosen = s.objects.filter((o) => isSelected(s, o.id) && !o.locked)
  if (chosen.length === 0) return s
  const boxes = chosen.map(toBox)
  let next: Box[]
  if (chosen.length === 1) {
    const o = chosen[0] as SceneObject
    const b = boxes[0] as Box
    if (op.type === 'rotate') next = [rotateBy(b, op.deg)]
    else {
      // With proportions locked a corner follows the LARGER change, so shrinking needs both
      // axes to say "smaller": turn the keystroke into a change along the object's proportions.
      let { dx, dy } = op
      if (keepsProportions(o)) {
        if (dx !== 0) dy = (dx * b.h) / b.w
        else dx = (dy * b.w) / b.h
      }
      next = [
        resize(b, 'se', rotateVector({ x: dx, y: dy }, b.rotation), {
          keepAspect: keepsProportions(o)
        })
      ]
    }
  } else if (op.type === 'rotate') {
    const r = boundsOfBoxes(boxes)
    next = rotateGroup(boxes, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, op.deg)
  } else {
    const r = boundsOfBoxes(boxes)
    let { dx, dy } = op
    if (dx !== 0) dy = (dx * r.h) / r.w
    else dx = (dy * r.w) / r.h
    next = resizeGroup(boxes, 'se', { x: dx, y: dy })
  }
  return setBoxes(s, new Map(chosen.map((o, i) => [o.id, next[i] as Box])))
}

/** Replace the whole list (after loading a saved page). Selection is cleared. */
export const replaceObjects = (objects: readonly SceneObject[]): ObjectsState =>
  emptyObjects(objects)
