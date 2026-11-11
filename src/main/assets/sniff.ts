import { IMAGE_LIMITS } from '@shared/model/assets'

/**
 * What a file really is, read from its own bytes. The file name and any type the page claims
 * are never consulted. Pure functions over bytes: no Node, no Electron, so they are easy to test.
 *
 * Supported: PNG, JPEG, GIF, WebP. Only the header is read, to learn the format and the size in
 * pixels. SVG is deliberately not accepted yet (it is text, and would need its own rules).
 */

export interface SniffedImage {
  mime: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'
  ext: 'png' | 'jpg' | 'gif' | 'webp'
  width: number
  height: number
}

export type SniffResult =
  { ok: true; image: SniffedImage } | { ok: false; reason: 'unsupported' | 'dimensions' }

type Bytes = Uint8Array
const at = (b: Bytes, i: number): number => b[i] ?? 0
const u16be = (b: Bytes, o: number) => (at(b, o) << 8) | at(b, o + 1)
const u16le = (b: Bytes, o: number) => at(b, o) | (at(b, o + 1) << 8)
const u24le = (b: Bytes, o: number) => at(b, o) | (at(b, o + 1) << 8) | (at(b, o + 2) << 16)
const u32be = (b: Bytes, o: number) =>
  ((at(b, o) << 24) | (at(b, o + 1) << 16) | (at(b, o + 2) << 8) | at(b, o + 3)) >>> 0
const u32le = (b: Bytes, o: number) =>
  (at(b, o) | (at(b, o + 1) << 8) | (at(b, o + 2) << 16) | (at(b, o + 3) << 24)) >>> 0
const ascii = (b: Bytes, o: number, s: string): boolean =>
  [...s].every((c, i) => at(b, o + i) === c.charCodeAt(0))

type Size = { width: number; height: number }

function png(b: Bytes): Size | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (b.length < 24 || !sig.every((v, i) => b[i] === v)) return null
  if (!ascii(b, 12, 'IHDR')) return null
  return { width: u32be(b, 16), height: u32be(b, 20) }
}

function gif(b: Bytes): Size | null {
  if (b.length < 10 || !(ascii(b, 0, 'GIF87a') || ascii(b, 0, 'GIF89a'))) return null
  return { width: u16le(b, 6), height: u16le(b, 8) }
}

/** Walk the marker segments until the frame header (SOFn), which holds the size. */
function jpeg(b: Bytes): Size | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null
  let i = 2
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return null
    const marker = at(b, i + 1)
    if (marker === 0xff) {
      i += 1 // fill byte
      continue
    }
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2 // markers with no length
      continue
    }
    if (marker === 0xd9 || marker === 0xda) return null // end of image / scan before any frame header
    const length = u16be(b, i + 2)
    if (length < 2) return null
    const isFrameHeader =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrameHeader) {
      if (length < 8 || i + 9 > b.length) return null
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) }
    }
    i += 2 + length
  }
  return null
}

function webp(b: Bytes): Size | null {
  if (b.length < 30 || !ascii(b, 0, 'RIFF') || !ascii(b, 8, 'WEBP')) return null
  if (ascii(b, 12, 'VP8 ')) {
    if (at(b, 23) !== 0x9d || at(b, 24) !== 0x01 || at(b, 25) !== 0x2a) return null
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff }
  }
  if (ascii(b, 12, 'VP8L')) {
    if (at(b, 20) !== 0x2f) return null
    const bits = u32le(b, 21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  if (ascii(b, 12, 'VP8X')) return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 }
  return null
}

const FORMATS: ReadonlyArray<{
  mime: SniffedImage['mime']
  ext: SniffedImage['ext']
  read: (b: Bytes) => Size | null
}> = [
  { mime: 'image/png', ext: 'png', read: png },
  { mime: 'image/jpeg', ext: 'jpg', read: jpeg },
  { mime: 'image/gif', ext: 'gif', read: gif },
  { mime: 'image/webp', ext: 'webp', read: webp }
]

export function sniffImage(bytes: Uint8Array): SniffResult {
  for (const f of FORMATS) {
    const size = f.read(bytes)
    if (!size) continue
    const { width, height } = size
    const { maxDimension, maxPixels } = IMAGE_LIMITS
    if (
      width < 1 ||
      height < 1 ||
      width > maxDimension ||
      height > maxDimension ||
      width * height > maxPixels
    ) {
      return { ok: false, reason: 'dimensions' }
    }
    return { ok: true, image: { mime: f.mime, ext: f.ext, width, height } }
  }
  return { ok: false, reason: 'unsupported' }
}
