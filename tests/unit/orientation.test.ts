import { describe, expect, it } from 'vitest'
import { jpegOrientation, orientPixels } from '../../src/main/assets/orientation'

function jpegWith(orientation: number): Buffer {
  const tiff = Buffer.from(
    '4949' + '2a00' + '08000000' + '0100' + '1201030001000000' + '00000000',
    'hex'
  )
  tiff.writeUInt16LE(orientation, 18)
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff])
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, body.length + 2])
  return Buffer.concat([head, body])
}

/** 2×3 picture whose pixels are numbered 0…5, one number per pixel. */
const pixels = Buffer.from([0, 1, 2, 3, 4, 5].flatMap((n) => [n, n, n, n]))
const turn = (o: number): number[] =>
  [...orientPixels(pixels, 2, 3, o).data].filter((_, i) => i % 4 === 0)

describe('photo orientation', () => {
  it('is read from EXIF, and is 1 when absent', () => {
    expect(jpegOrientation(jpegWith(6))).toBe(6)
    expect(jpegOrientation(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBe(1)
  })
  it('turns and mirrors pixels for all eight values', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(turn)).toEqual([
      [0, 1, 2, 3, 4, 5],
      [1, 0, 3, 2, 5, 4],
      [5, 4, 3, 2, 1, 0],
      [4, 5, 2, 3, 0, 1],
      [0, 2, 4, 1, 3, 5],
      [4, 2, 0, 5, 3, 1],
      [5, 3, 1, 4, 2, 0],
      [1, 3, 5, 0, 2, 4]
    ])
  })
})
