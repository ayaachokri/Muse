/** Minimal image headers for tests: just enough bytes for the sniffer to read a format and a size. */
const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff]
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const pad = (bytes: number[], to = 40) =>
  Uint8Array.from([...bytes, ...new Array(Math.max(0, to - bytes.length)).fill(0)])

export const png = (w: number, h: number, extra = 0) =>
  pad(
    [
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...be32(13),
      ...ascii('IHDR'),
      ...be32(w),
      ...be32(h)
    ],
    24 + extra
  )

export const gif = (w: number, h: number) => pad([...ascii('GIF89a'), ...le16(w), ...le16(h)])

/** `frame` is the SOF marker's low byte: 0xc0 baseline, 0xc2 progressive. A DHT segment comes first. */
export const jpeg = (w: number, h: number, frame = 0xc0) =>
  pad(
    [
      0xff,
      0xd8,
      0xff,
      0xe0,
      ...be16(16),
      ...new Array(14).fill(0x41),
      0xff,
      0xc4,
      ...be16(6),
      0x00,
      0x00,
      0x00,
      0x00,
      0xff,
      frame,
      ...be16(17),
      8,
      ...be16(h),
      ...be16(w),
      3,
      1,
      0x22,
      0,
      2,
      0x11,
      1,
      3,
      0x11,
      1
    ],
    60
  )

const riff = (fourcc: string, body: number[]) =>
  pad([
    ...ascii('RIFF'),
    ...le24(100),
    0,
    ...ascii('WEBP'),
    ...ascii(fourcc),
    ...le24(10),
    0,
    ...body
  ])

export const webpLossy = (w: number, h: number) =>
  riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h)])

export const webpLossless = (w: number, h: number) => {
  const bits = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14)
  return riff('VP8L', [
    0x2f,
    bits & 0xff,
    (bits >> 8) & 0xff,
    (bits >> 16) & 0xff,
    (bits >>> 24) & 0xff
  ])
}

export const webpExtended = (w: number, h: number) =>
  riff('VP8X', [0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)])

export const text = (s: string) => new TextEncoder().encode(s)
