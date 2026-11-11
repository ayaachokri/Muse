import { z } from 'zod'
import { validateNoteDoc, type NoteDoc } from './noteDoc'
import { HEX_COLOR } from './noteStyle'
import { FONT_STACKS } from './tokenCatalog'

/**
 * Objects on a page: sticky notes, stickers, images, text boxes and shapes. Stored as a JSON
 * array in `notes.objects_json`, apart from the page's text.
 *
 * Positions are page space: logical pixels from the page's top-left at 100% zoom, y down. A box
 * is stored upright (`x, y, w, h`) and turns about its centre by `rotation` degrees.
 * Stacking order is the array order within each layer (`below` / `above` the text); there is no
 * numeric z-index to keep consistent.
 *
 * Nothing here is free-form CSS. An object's look is a small set of typed fields, each checked
 * against a range or an allow-list, exactly like a page's style overrides (noteStyle.ts). Where a
 * field is left out the object follows the page's aesthetic, so a sticky note picks up its
 * aesthetic's sticky colour until the person chooses one. Shadows are NAMED, not stored as CSS:
 * each aesthetic decides what "lifted" looks like.
 */

export const OBJECT_KINDS = ['sticky', 'sticker', 'image', 'textbox', 'shape'] as const
export type ObjectKind = (typeof OBJECT_KINDS)[number]

export const OBJECT_LAYERS = ['below', 'above'] as const
export type ObjectLayerName = (typeof OBJECT_LAYERS)[number]

export const SHAPE_NAMES = [
  'rect',
  'ellipse',
  'star',
  'heart',
  'arrow',
  'blob',
  'tape',
  'line'
] as const
export type ShapeName = (typeof SHAPE_NAMES)[number]

export const IMAGE_FITS = ['cover', 'contain', 'fill'] as const
export const IMAGE_FRAMES = ['none', 'polaroid', 'tape', 'rounded'] as const
export const OBJECT_SHADOWS = ['none', 'soft', 'lifted', 'hard'] as const
export const STROKE_STYLES = ['solid', 'dashed', 'dotted', 'double'] as const
export const TEXT_ALIGNS = ['left', 'center', 'right'] as const

/** From docs/DATA_MODEL.md §11, plus per-object limits. */
export const OBJECT_LIMITS = {
  maxObjects: 2000,
  minSize: 8,
  maxSize: 8000,
  minPos: -2000,
  maxPos: 20000,
  /** Everything in `objects_json`, so a page of objects can never grow without bound. */
  maxBytes: 5 * 1024 * 1024,
  maxTextBytes: 64 * 1024,
  maxNameLength: 100,
  minFontSize: 8,
  maxFontSize: 96,
  maxStrokeWidth: 24,
  maxRadius: 100
} as const

/** Same pattern as the asset store's hash check (src/main/assets/paths.ts); a test keeps them equal. */
export const ASSET_ID_PATTERN = /^[a-f0-9]{64}$/
const BUILTIN_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Where a sticker's or image's pixels come from. */
export type AssetSource =
  | { type: 'builtin'; id: string } // a sticker bundled with MUSE
  | { type: 'asset'; id: string } // an imported file: sha256 → muse-asset://<id>

export interface ObjectStyle {
  /** Fill / background. Left out = the page's aesthetic decides (sticky notes: its sticky colour). */
  fill?: string
  /** Outline or border colour, width in px, and line style. */
  stroke?: string
  strokeWidth?: number
  strokeStyle?: (typeof STROKE_STYLES)[number]
  shadow?: (typeof OBJECT_SHADOWS)[number]
  /** Corner radius in px. */
  radius?: number
  /** Text (sticky notes and text boxes). */
  textColor?: string
  font?: string
  fontSize?: number
  textAlign?: (typeof TEXT_ALIGNS)[number]
}

interface ObjectBase {
  id: string
  layer: ObjectLayerName
  x: number
  y: number
  w: number
  h: number
  /** Degrees, [0, 360). */
  rotation: number
  locked: boolean
  /** 0–1. */
  opacity: number
  name?: string
  style: ObjectStyle
}

export interface StickyObject extends ObjectBase {
  kind: 'sticky'
  text: NoteDoc
}
export interface TextBoxObject extends ObjectBase {
  kind: 'textbox'
  text: NoteDoc
}
export interface StickerObject extends ObjectBase {
  kind: 'sticker'
  source: AssetSource
  flipX: boolean
}
export interface ImageObject extends ObjectBase {
  kind: 'image'
  source: AssetSource
  fit: (typeof IMAGE_FITS)[number]
  frame: (typeof IMAGE_FRAMES)[number]
}
export interface ShapeObject extends ObjectBase {
  kind: 'shape'
  shape: ShapeName
}
export type SceneObject = StickyObject | TextBoxObject | StickerObject | ImageObject | ShapeObject

// ───────────────────────── validation ─────────────────────────

type Json = Record<string, unknown>

const isPlain = (v: unknown): v is Json => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v)
const inRange = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/** UTF-8 length without Node's Buffer, so this file also runs in the renderer. */
const utf8Bytes = (s: string): number => new TextEncoder().encode(s).length

const BASE_KEYS = [
  'id',
  'kind',
  'layer',
  'x',
  'y',
  'w',
  'h',
  'rotation',
  'locked',
  'opacity',
  'name',
  'style'
]
const KIND_KEYS: Record<ObjectKind, readonly string[]> = {
  sticky: ['text'],
  textbox: ['text'],
  sticker: ['source', 'flipX'],
  image: ['source', 'fit', 'frame'],
  shape: ['shape']
}
const STYLE_KEYS = [
  'fill',
  'stroke',
  'strokeWidth',
  'strokeStyle',
  'shadow',
  'radius',
  'textColor',
  'font',
  'fontSize',
  'textAlign'
]

function validateStyle(style: unknown): string | null {
  if (!isPlain(style)) return 'style must be an object'
  for (const key of Object.keys(style)) {
    if (!STYLE_KEYS.includes(key)) return `style has an unexpected field "${key}"`
  }
  for (const key of ['fill', 'stroke', 'textColor'] as const) {
    const v = style[key]
    if (v !== undefined && !(typeof v === 'string' && HEX_COLOR.test(v)))
      return `${key} must be a hex colour such as #a1b2c3`
  }
  const L = OBJECT_LIMITS
  if (style['strokeWidth'] !== undefined && !inRange(style['strokeWidth'], 0, L.maxStrokeWidth))
    return 'strokeWidth is out of range'
  if (style['radius'] !== undefined && !inRange(style['radius'], 0, L.maxRadius))
    return 'radius is out of range'
  if (style['fontSize'] !== undefined && !inRange(style['fontSize'], L.minFontSize, L.maxFontSize))
    return 'fontSize is out of range'
  if (style['strokeStyle'] !== undefined && !oneOf(STROKE_STYLES, style['strokeStyle']))
    return 'strokeStyle is not an available choice'
  if (style['shadow'] !== undefined && !oneOf(OBJECT_SHADOWS, style['shadow']))
    return 'shadow is not an available choice'
  if (style['textAlign'] !== undefined && !oneOf(TEXT_ALIGNS, style['textAlign']))
    return 'textAlign is not an available choice'
  if (
    style['font'] !== undefined &&
    !(typeof style['font'] === 'string' && FONT_STACKS.has(style['font']))
  )
    return 'font is not one of MUSE’s bundled fonts'
  return null
}

function validateSource(source: unknown): string | null {
  if (!isPlain(source)) return 'source must be an object'
  const keys = Object.keys(source)
  if (keys.length !== 2 || !keys.includes('type') || !keys.includes('id'))
    return 'source must have a type and an id'
  const { type, id } = source
  if (type === 'builtin')
    return typeof id === 'string' && BUILTIN_ID.test(id) ? null : 'invalid sticker id'
  if (type === 'asset')
    return typeof id === 'string' && ASSET_ID_PATTERN.test(id) ? null : 'invalid image id'
  return 'source type must be "builtin" or "asset"'
}

/** Why `value` is not an acceptable object, or null when it is. Never throws. */
export function validateObject(value: unknown): string | null {
  if (!isPlain(value)) return 'object must be an object'
  const kind = value['kind']
  if (!oneOf(OBJECT_KINDS, kind)) return 'unknown object kind'
  const allowed = new Set([...BASE_KEYS, ...KIND_KEYS[kind]])
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) return `unexpected field "${key}"`
  }

  if (typeof value['id'] !== 'string' || !OBJECT_ID.test(value['id'])) return 'invalid id'
  if (!oneOf(OBJECT_LAYERS, value['layer'])) return 'layer must be "below" or "above"'
  const { minPos, maxPos, minSize, maxSize } = OBJECT_LIMITS
  if (!inRange(value['x'], minPos, maxPos) || !inRange(value['y'], minPos, maxPos))
    return 'position is out of range'
  if (!inRange(value['w'], minSize, maxSize) || !inRange(value['h'], minSize, maxSize))
    return `size must be between ${minSize} and ${maxSize}`
  const r = value['rotation']
  if (!(typeof r === 'number' && Number.isFinite(r) && r >= 0 && r < 360))
    return 'rotation must be at least 0 and under 360'
  if (typeof value['locked'] !== 'boolean') return 'locked must be true or false'
  if (!inRange(value['opacity'], 0, 1)) return 'opacity must be between 0 and 1'
  const name = value['name']
  if (name !== undefined) {
    if (
      typeof name !== 'string' ||
      name.length > OBJECT_LIMITS.maxNameLength ||
      /[\r\n]/.test(name)
    )
      return 'name must be one short line'
  }
  const styleProblem = validateStyle(value['style'])
  if (styleProblem) return styleProblem

  switch (kind) {
    case 'sticky':
    case 'textbox': {
      const text = value['text']
      const problem = validateNoteDoc(text)
      if (problem) return `text: ${problem}`
      if (utf8Bytes(JSON.stringify(text)) > OBJECT_LIMITS.maxTextBytes) return 'text is too long'
      return null
    }
    case 'sticker':
      if (typeof value['flipX'] !== 'boolean') return 'flipX must be true or false'
      return validateSource(value['source'])
    case 'image':
      if (!oneOf(IMAGE_FITS, value['fit'])) return 'fit is not an available choice'
      if (!oneOf(IMAGE_FRAMES, value['frame'])) return 'frame is not an available choice'
      return validateSource(value['source'])
    case 'shape':
      return oneOf(SHAPE_NAMES, value['shape']) ? null : 'shape is not an available choice'
  }
}

/** Strict check of a whole list: count, each object, unique ids. Returns a short reason or null. */
export function validateObjects(value: unknown): string | null {
  if (!Array.isArray(value)) return 'Objects must be a list'
  if (value.length > OBJECT_LIMITS.maxObjects)
    return `A page can hold at most ${OBJECT_LIMITS.maxObjects} objects`
  const seen = new Set<string>()
  for (let i = 0; i < value.length; i++) {
    const problem = validateObject(value[i])
    if (problem) return `Object ${i + 1}: ${problem}`
    const id = (value[i] as { id: string }).id
    if (seen.has(id)) return `Object ${i + 1}: duplicate id`
    seen.add(id)
  }
  return null
}

// ───────────────────────── reading what is stored ─────────────────────────

export interface NormalizedObjects {
  objects: SceneObject[]
  /** True when something stored had to be corrected or dropped. */
  repaired: boolean
}

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Pull stray numbers back into range so a slightly-off object is kept rather than lost. */
function repairNumbers(o: Json): { value: Json; changed: boolean } {
  const out: Json = { ...o }
  let changed = false
  const fix = (key: string, lo: number, hi: number) => {
    const v = out[key]
    if (typeof v === 'number' && Number.isFinite(v)) {
      const c = clampTo(v, lo, hi)
      if (c !== v) {
        out[key] = c
        changed = true
      }
    }
  }
  const L = OBJECT_LIMITS
  fix('x', L.minPos, L.maxPos)
  fix('y', L.minPos, L.maxPos)
  fix('w', L.minSize, L.maxSize)
  fix('h', L.minSize, L.maxSize)
  fix('opacity', 0, 1)
  const r = out['rotation']
  if (typeof r === 'number' && Number.isFinite(r) && (r < 0 || r >= 360)) {
    const n = ((r % 360) + 360) % 360
    out['rotation'] = n === 360 ? 0 : n
    changed = true
  }
  return { value: out, changed }
}

/**
 * Lenient read of `objects_json` (older versions, hand-edited files, corruption). Every object is
 * judged on its own: out-of-range numbers are pulled back into range, and an object that is still
 * invalid, or repeats an id, is dropped. One bad object can never stop a page from opening.
 */
export function normalizeStoredObjects(raw: unknown): NormalizedObjects {
  if (!Array.isArray(raw)) return { objects: [], repaired: raw !== undefined }
  let repaired = raw.length > OBJECT_LIMITS.maxObjects
  const objects: SceneObject[] = []
  const seen = new Set<string>()
  for (const item of raw.slice(0, OBJECT_LIMITS.maxObjects)) {
    if (!isPlain(item)) {
      repaired = true
      continue
    }
    const fixed = repairNumbers(item)
    if (validateObject(fixed.value) !== null) {
      repaired = true
      continue
    }
    const o = fixed.value as unknown as SceneObject
    if (seen.has(o.id)) {
      repaired = true
      continue
    }
    seen.add(o.id)
    if (fixed.changed) repaired = true
    objects.push(o)
  }
  return { objects, repaired }
}

/** Parse the JSON in `notes.objects_json` safely. */
export function parseStoredObjects(json: string): NormalizedObjects {
  try {
    return normalizeStoredObjects(JSON.parse(json))
  } catch {
    return { objects: [], repaired: true }
  }
}

/** The imported files a page uses (hashes), each once, in a stable order. */
export function collectAssetIds(objects: readonly SceneObject[]): string[] {
  const ids = new Set<string>()
  for (const o of objects) {
    if ((o.kind === 'sticker' || o.kind === 'image') && o.source.type === 'asset')
      ids.add(o.source.id)
  }
  return [...ids].sort()
}

// ───────────────────────── zod ─────────────────────────

/** Strict: what the renderer is allowed to send. */
export const ObjectsInputSchema = z.custom<SceneObject[]>().superRefine((value, ctx) => {
  const problem = validateObjects(value)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})

/** Lenient: what main sends back (it has already normalized what it read). */
export const ObjectsOutputSchema = z.custom<SceneObject[]>((v) => Array.isArray(v))
