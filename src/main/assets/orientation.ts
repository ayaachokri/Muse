/** EXIF orientation (1–8) of a JPEG, and turning raw BGRA/RGBA pixels to match. No Electron. */
export function jpegOrientation(bytes: Buffer): number {
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) return 1
  let at = 2
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1]
    const length = bytes.readUInt16BE(at + 2)
    if (marker === 0xda) break
    if (marker === 0xe1 && bytes.toString('latin1', at + 4, at + 10) === 'Exif\0\0') {
      const tiff = bytes.subarray(at + 10, at + 2 + length)
      if (tiff.length < 14) return 1
      const le = tiff.toString('latin1', 0, 2) === 'II'
      const u16 = (o: number): number => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o))
      const u32 = (o: number): number => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o))
      const ifd = u32(4)
      if (ifd + 2 > tiff.length) return 1
      for (let i = 0; i < u16(ifd); i++) {
        const entry = ifd + 2 + i * 12
        if (entry + 12 > tiff.length) break
        if (u16(entry) !== 0x0112) continue
        const value = u16(entry + 8)
        return value >= 1 && value <= 8 ? value : 1
      }
      return 1
    }
    at += 2 + length
  }
  return 1
}

export function orientPixels(
  src: Buffer,
  width: number,
  height: number,
  orientation: number
): { data: Buffer; width: number; height: number } {
  if (orientation <= 1) return { data: src, width, height }
  const turned = orientation >= 5
  const w = turned ? height : width
  const h = turned ? width : height
  const data = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // the source pixel that belongs at (x, y)
      const sx = turned
        ? orientation === 5 || orientation === 6
          ? y
          : width - 1 - y
        : orientation === 2 || orientation === 3
          ? width - 1 - x
          : x
      const sy = turned
        ? orientation === 5 || orientation === 8
          ? x
          : height - 1 - x
        : orientation === 3 || orientation === 4
          ? height - 1 - y
          : y
      src.copy(data, (y * w + x) * 4, (sy * width + sx) * 4, (sy * width + sx) * 4 + 4)
    }
  }
  return { data, width: w, height: h }
}
