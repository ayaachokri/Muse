import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ASSET_ID_RE } from '../../src/main/assets/paths'
import {
  ASSET_ID_PATTERN,
  OBJECT_LIMITS,
  ObjectsInputSchema,
  collectAssetIds,
  normalizeStoredObjects,
  parseStoredObjects,
  validateObject,
  validateObjects,
  type SceneObject
} from '../../src/shared/model/objects'
import { FONT_STACKS } from '../../src/shared/model/tokenCatalog'

const HASH_A = 'a'.repeat(64)
const HASH_B = 'b'.repeat(64)
const para = (t: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }]
})

const base = (extra: Record<string, unknown>): Record<string, unknown> => ({
  id: randomUUID(),
  layer: 'above',
  x: 40,
  y: 60,
  w: 200,
  h: 120,
  rotation: 0,
  locked: false,
  opacity: 1,
  style: {},
  ...extra
})

const sticky = (o: Record<string, unknown> = {}) =>
  base({ kind: 'sticky', text: para('call mum'), ...o })
const textbox = (o: Record<string, unknown> = {}) =>
  base({ kind: 'textbox', text: para('hello'), ...o })
const sticker = (o: Record<string, unknown> = {}) =>
  base({ kind: 'sticker', source: { type: 'builtin', id: 'star-1' }, flipX: false, ...o })
const image = (o: Record<string, unknown> = {}) =>
  base({
    kind: 'image',
    source: { type: 'asset', id: HASH_A },
    fit: 'cover',
    frame: 'polaroid',
    ...o
  })
const shape = (o: Record<string, unknown> = {}) => base({ kind: 'shape', shape: 'ellipse', ...o })

describe('validateObject accepts well-formed objects of every kind', () => {
  it.each([
    ['sticky', sticky()],
    ['textbox', textbox()],
    ['sticker', sticker()],
    ['image', image()],
    ['shape', shape()]
  ])('%s', (_k, o) => expect(validateObject(o)).toBeNull())

  it('accepts a full style, a name and a rotation', () => {
    const font = [...FONT_STACKS][0]
    const o = sticky({
      name: 'Shopping',
      rotation: 12.5,
      style: {
        fill: '#fde68a',
        stroke: '#333',
        strokeWidth: 2,
        strokeStyle: 'dashed',
        shadow: 'lifted',
        radius: 4,
        textColor: '#1f1f1f',
        font,
        fontSize: 18,
        textAlign: 'center'
      }
    })
    expect(validateObject(o)).toBeNull()
  })
})

describe('validateObject refuses anything outside the model', () => {
  const bad: [string, unknown][] = [
    ['not an object', 'x'],
    ['unknown kind', base({ kind: 'video' })],
    ['an extra field', sticky({ onclick: 'x' })],
    ['a field of another kind', shape({ text: para('x') })],
    ['a bad id', sticky({ id: '../../etc/passwd' })],
    ['a bad layer', sticky({ layer: 'middle' })],
    ['x out of range', sticky({ x: 20001 })],
    ['y out of range', sticky({ y: -2001 })],
    ['too small', sticky({ w: 7 })],
    ['too large', sticky({ h: 8001 })],
    ['rotation 360', sticky({ rotation: 360 })],
    ['negative rotation', sticky({ rotation: -1 })],
    ['NaN rotation', sticky({ rotation: Number.NaN })],
    ['opacity above 1', sticky({ opacity: 1.1 })],
    ['locked as text', sticky({ locked: 'no' })],
    ['multi-line name', sticky({ name: 'a\nb' })],
    ['long name', sticky({ name: 'a'.repeat(101) })],
    ['style as text', sticky({ style: 'color:red' })],
    ['an unknown style field', sticky({ style: { background: 'url(x)' } })],
    ['a named colour', sticky({ style: { fill: 'red' } })],
    ['a url as colour', sticky({ style: { fill: 'url(http://x)' } })],
    ['a font outside the bundled list', sticky({ style: { font: 'Comic Sans MS' } })],
    ['stroke too wide', sticky({ style: { strokeWidth: 25 } })],
    ['font size too small', sticky({ style: { fontSize: 7 } })],
    ['CSS as a shadow', sticky({ style: { shadow: '0 0 9px red' } })],
    ['a bad alignment', sticky({ style: { textAlign: 'justify' } })],
    [
      'an invalid text document',
      sticky({ text: { type: 'doc', content: [{ type: 'heading', attrs: { level: 9 } }] } })
    ],
    ['text over the size limit', sticky({ text: para('x'.repeat(OBJECT_LIMITS.maxTextBytes)) })],
    ['a sticker id that is a path', sticker({ source: { type: 'builtin', id: '../x' } })],
    ['an image id that is not a hash', image({ source: { type: 'asset', id: 'abc' } })],
    ['a source with extra keys', image({ source: { type: 'asset', id: HASH_A, url: 'x' } })],
    ['a source of an unknown type', image({ source: { type: 'url', id: HASH_A } })],
    ['a bad image fit', image({ fit: 'stretch' })],
    ['a bad frame', image({ frame: 'neon' })],
    ['a bad shape', shape({ shape: 'dragon' })],
    ['flipX as text', sticker({ flipX: 'yes' })]
  ]
  it.each(bad)('%s', (_label, o) => expect(validateObject(o)).not.toBeNull())
})

describe('validateObjects', () => {
  it('accepts an empty list and a normal page', () => {
    expect(validateObjects([])).toBeNull()
    expect(validateObjects([sticky(), image(), shape()])).toBeNull()
  })
  it('refuses a non-list, too many objects and duplicate ids', () => {
    expect(validateObjects({})).not.toBeNull()
    expect(validateObjects(Array.from({ length: 2001 }, () => shape()))).toMatch(/at most 2000/)
    const a = shape()
    expect(validateObjects([a, { ...a }])).toBe('Object 2: duplicate id')
  })
  it('names the object that is wrong', () => {
    expect(validateObjects([shape(), shape({ w: 1 })])).toMatch(/^Object 2: size must be/)
  })
  it('accepts 2000 objects', () => {
    expect(validateObjects(Array.from({ length: 2000 }, () => shape()))).toBeNull()
  })
  it('works as the strict Zod schema', () => {
    expect(ObjectsInputSchema.safeParse([sticky()]).success).toBe(true)
    expect(ObjectsInputSchema.safeParse([sticky({ x: 99999 })]).success).toBe(false)
  })
})

describe('reading stored objects leniently', () => {
  it('keeps what is valid and drops what is not', () => {
    const good = shape()
    const r = normalizeStoredObjects([good, { kind: 'nope' }, 7, null])
    expect(r.objects).toEqual([good])
    expect(r.repaired).toBe(true)
  })
  it('pulls stray numbers back into range instead of losing the object', () => {
    const o = sticky({ x: 99999, w: 2, opacity: 4, rotation: 370 })
    const r = normalizeStoredObjects([o])
    expect(r.objects).toHaveLength(1)
    expect(r.objects[0]).toMatchObject({ x: 20000, w: 8, opacity: 1, rotation: 10 })
    expect(r.repaired).toBe(true)
  })
  it('does not flag clean data as repaired', () => {
    expect(normalizeStoredObjects([sticky(), image()]).repaired).toBe(false)
  })
  it('drops a repeated id', () => {
    const a = shape()
    expect(normalizeStoredObjects([a, { ...a, x: 5 }]).objects).toEqual([a])
  })
  it('treats damage as an empty page, never an error', () => {
    expect(parseStoredObjects('not json')).toEqual({ objects: [], repaired: true })
    expect(parseStoredObjects('{}')).toEqual({ objects: [], repaired: true })
    expect(parseStoredObjects('[]')).toEqual({ objects: [], repaired: false })
  })
  it('caps what it reads at the object limit', () => {
    const many = Array.from({ length: 2005 }, () => shape())
    const r = normalizeStoredObjects(many)
    expect(r.objects).toHaveLength(2000)
    expect(r.repaired).toBe(true)
  })
})

describe('collectAssetIds', () => {
  it('lists each imported file once, sorted, ignoring bundled stickers', () => {
    const list = [
      image({ source: { type: 'asset', id: HASH_B } }),
      image({ source: { type: 'asset', id: HASH_A } }),
      sticker({ source: { type: 'asset', id: HASH_A } }),
      sticker(),
      sticky()
    ] as unknown as SceneObject[]
    expect(collectAssetIds(list)).toEqual([HASH_A, HASH_B])
  })
})

describe('asset id pattern', () => {
  it('is the same pattern the asset protocol uses', () => {
    expect(ASSET_ID_PATTERN.source).toBe(ASSET_ID_RE.source)
  })
})
