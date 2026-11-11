import { describe, expect, it } from 'vitest'
import { sniffImage } from '../../src/main/assets/sniff'
import { IMAGE_LIMITS } from '../../src/shared/model/assets'
import { gif, jpeg, png, text, webpExtended, webpLossless, webpLossy } from './helpers-images'

const ok = (b: Uint8Array) => {
  const r = sniffImage(b)
  return r.ok ? r.image : r
}

describe('sniffImage reads the format and size from the bytes', () => {
  it('PNG', () =>
    expect(ok(png(640, 480))).toEqual({ mime: 'image/png', ext: 'png', width: 640, height: 480 }))
  it('GIF', () =>
    expect(ok(gif(120, 90))).toEqual({ mime: 'image/gif', ext: 'gif', width: 120, height: 90 }))
  it('JPEG, skipping segments before the frame header', () =>
    expect(ok(jpeg(1920, 1080))).toEqual({
      mime: 'image/jpeg',
      ext: 'jpg',
      width: 1920,
      height: 1080
    }))
  it('progressive JPEG', () =>
    expect(ok(jpeg(800, 600, 0xc2))).toMatchObject({ mime: 'image/jpeg', width: 800, height: 600 }))
  it.each([
    ['lossy', webpLossy(300, 200)],
    ['lossless', webpLossless(300, 200)],
    ['extended', webpExtended(300, 200)]
  ])('WebP %s', (_n, b) =>
    expect(ok(b)).toEqual({ mime: 'image/webp', ext: 'webp', width: 300, height: 200 })
  )
})

describe('sniffImage refuses what is not a supported picture', () => {
  const unsupported: [string, Uint8Array][] = [
    ['an empty file', new Uint8Array(0)],
    ['plain text', text('hello, this is a note')],
    ['html', text('<html><script>alert(1)</script></html>')],
    [
      'an SVG (not accepted yet)',
      text('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')
    ],
    ['a PDF', text('%PDF-1.7 ....................................')],
    ['a Windows program', Uint8Array.from([0x4d, 0x5a, ...new Array(60).fill(0)])],
    ['a PNG signature with no header chunk', png(10, 10).fill(0x00, 12, 16)],
    ['a truncated PNG', png(10, 10).slice(0, 20)],
    ['a truncated GIF', gif(10, 10).slice(0, 8)],
    [
      'a JPEG with no frame header',
      Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xd9, 0, 0])
    ],
    [
      'a JPEG whose segment runs off the end',
      Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0, 0])
    ],
    [
      'a JPEG segment of impossible length',
      Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 0, 0, 0, 0])
    ],
    [
      'a WebP that is not WebP',
      Uint8Array.from([...text('RIFF'), 0, 0, 0, 0, ...text('WAVE'), ...new Array(30).fill(0)])
    ],
    [
      'a lossy WebP with a wrong start code',
      (() => {
        const b = webpLossy(10, 10)
        b[23] = 0
        return b
      })()
    ]
  ]
  it.each(unsupported)('%s', (_n, b) =>
    expect(sniffImage(b)).toEqual({ ok: false, reason: 'unsupported' })
  )
})

describe('sniffImage size limits', () => {
  it.each([
    ['zero width', png(0, 10)],
    ['zero height', png(10, 0)],
    ['wider than the limit', png(IMAGE_LIMITS.maxDimension + 1, 10)],
    ['taller than the limit', gif(10, 0)],
    ['over 100 megapixels', png(10_000, 10_001)],
    ['huge in both directions', png(16_384, 16_384)]
  ])('%s', (_n, b) => expect(sniffImage(b)).toEqual({ ok: false, reason: 'dimensions' }))

  it('allows exactly 100 megapixels and the largest side', () => {
    expect(sniffImage(png(10_000, 10_000)).ok).toBe(true)
    expect(sniffImage(png(IMAGE_LIMITS.maxDimension, 1)).ok).toBe(true)
  })
})

describe('sniffImage never throws on garbage', () => {
  it('survives random bytes, with and without a real signature in front', () => {
    let seed = 42
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed
    }
    const heads = [
      [],
      [0x89, 0x50, 0x4e, 0x47],
      [0xff, 0xd8, 0xff],
      [0x47, 0x49, 0x46, 0x38],
      [0x52, 0x49, 0x46, 0x46]
    ]
    for (let i = 0; i < 3000; i++) {
      const head = heads[i % heads.length] as number[]
      const len = next() % 80
      const body = Array.from({ length: len }, () => next() & 0xff)
      expect(() => sniffImage(Uint8Array.from([...head, ...body]))).not.toThrow()
    }
  })
})
