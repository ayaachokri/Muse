import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'
import { closeSync, fstatSync, openSync, readSync, writeSync } from 'node:fs'

/**
 * A small ZIP writer and reader (no extra library), so a backup is a file Windows can open.
 * Limits: no ZIP64 (a backup must stay under 4 GB and 65,000 files), no encryption.
 * Entry names are checked on the way in AND out, so a crafted file cannot write outside the
 * folder it is unpacked into.
 */

export const ZIP_LIMITS = { maxEntries: 60_000, maxBytes: 3 * 1024 ** 3 } as const

const SAFE_NAME = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/

/** Only plain relative names made of letters, digits, dot, dash, underscore and slashes. */
export function isSafeEntryName(name: string): boolean {
  if (!SAFE_NAME.test(name)) return false
  return name.split('/').every((part) => part !== '.' && part !== '..')
}

const DOS_TIME = (d: Date): { time: number; date: number } => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
})

interface Written {
  name: string
  crc: number
  size: number
  packed: number
  offset: number
  method: number
}

export class ZipWriter {
  private readonly fd: number
  private pos = 0
  private readonly entries: Written[] = []
  private readonly stamp = DOS_TIME(new Date())
  private done = false

  constructor(path: string) {
    this.fd = openSync(path, 'w')
  }

  private write(buf: Buffer): void {
    let off = 0
    while (off < buf.length) off += writeSync(this.fd, buf, off, buf.length - off)
    this.pos += buf.length
  }

  /** `store` = keep as is (pictures are already compressed). */
  add(name: string, data: Buffer, store = false): void {
    if (!isSafeEntryName(name)) throw new Error(`Unsafe backup entry name: ${name}`)
    if (this.entries.length >= ZIP_LIMITS.maxEntries) throw new Error('Too many files for a backup.')
    const packed = store || data.length < 64 ? data : deflateRawSync(data)
    const method = packed === data ? 0 : 8
    const nameBuf = Buffer.from(name, 'utf8')
    const h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034b50, 0)
    h.writeUInt16LE(20, 4)
    h.writeUInt16LE(0x0800, 6) // UTF-8 names
    h.writeUInt16LE(method, 8)
    h.writeUInt16LE(this.stamp.time, 10)
    h.writeUInt16LE(this.stamp.date, 12)
    const crc = crc32(data)
    h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(packed.length, 18)
    h.writeUInt32LE(data.length, 22)
    h.writeUInt16LE(nameBuf.length, 26)
    const offset = this.pos
    this.write(Buffer.concat([h, nameBuf]))
    this.write(packed)
    this.entries.push({ name, crc, size: data.length, packed: packed.length, offset, method })
    if (this.pos > ZIP_LIMITS.maxBytes) throw new Error('This backup would be too large.')
  }

  /** Writes the index and closes the file. */
  finish(): void {
    if (this.done) return
    this.done = true
    const start = this.pos
    for (const e of this.entries) {
      const nameBuf = Buffer.from(e.name, 'utf8')
      const c = Buffer.alloc(46)
      c.writeUInt32LE(0x02014b50, 0)
      c.writeUInt16LE(20, 4)
      c.writeUInt16LE(20, 6)
      c.writeUInt16LE(0x0800, 8)
      c.writeUInt16LE(e.method, 10)
      c.writeUInt16LE(this.stamp.time, 12)
      c.writeUInt16LE(this.stamp.date, 14)
      c.writeUInt32LE(e.crc, 16)
      c.writeUInt32LE(e.packed, 20)
      c.writeUInt32LE(e.size, 24)
      c.writeUInt16LE(nameBuf.length, 28)
      c.writeUInt32LE(e.offset, 42)
      this.write(Buffer.concat([c, nameBuf]))
    }
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(this.entries.length, 8)
    end.writeUInt16LE(this.entries.length, 10)
    end.writeUInt32LE(this.pos - start, 12)
    end.writeUInt32LE(start, 16)
    this.write(end)
    closeSync(this.fd)
  }

  /** Close without finishing (after an error). */
  abort(): void {
    if (this.done) return
    this.done = true
    try {
      closeSync(this.fd)
    } catch {
      /* already closed */
    }
  }
}

export interface ZipEntry {
  name: string
  size: number
  crc: number
  /** Read, unpack and check the entry. Throws if it is damaged. */
  read(): Buffer
}

export class ZipReader {
  readonly entries: ZipEntry[]
  private readonly fd: number

  constructor(path: string) {
    this.fd = openSync(path, 'r')
    try {
      this.entries = this.index()
    } catch (err) {
      this.close()
      throw err
    }
  }

  close(): void {
    try {
      closeSync(this.fd)
    } catch {
      /* already closed */
    }
  }

  private readAt(pos: number, len: number): Buffer {
    const buf = Buffer.alloc(len)
    let got = 0
    while (got < len) {
      const n = readSync(this.fd, buf, got, len - got, pos + got)
      if (n === 0) throw new Error('The backup file ends too soon.')
      got += n
    }
    return buf
  }

  private index(): ZipEntry[] {
    const size = fstatSync(this.fd).size
    if (size < 22) throw new Error('This is not a MUSE backup.')
    const tailLen = Math.min(size, 22 + 65_535)
    const tail = this.readAt(size - tailLen, tailLen)
    let eocd = -1
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) throw new Error('This is not a MUSE backup.')
    const count = tail.readUInt16LE(eocd + 10)
    const dirSize = tail.readUInt32LE(eocd + 12)
    const dirStart = tail.readUInt32LE(eocd + 16)
    if (count > ZIP_LIMITS.maxEntries || dirStart + dirSize > size) {
      throw new Error('This backup file is damaged.')
    }
    const dir = this.readAt(dirStart, dirSize)
    const out: ZipEntry[] = []
    const seen = new Set<string>()
    let p = 0
    for (let i = 0; i < count; i++) {
      if (p + 46 > dir.length || dir.readUInt32LE(p) !== 0x02014b50) {
        throw new Error('This backup file is damaged.')
      }
      const method = dir.readUInt16LE(p + 10)
      const crc = dir.readUInt32LE(p + 16)
      const packed = dir.readUInt32LE(p + 20)
      const rawSize = dir.readUInt32LE(p + 24)
      const nameLen = dir.readUInt16LE(p + 28)
      const extra = dir.readUInt16LE(p + 30)
      const comment = dir.readUInt16LE(p + 32)
      const offset = dir.readUInt32LE(p + 42)
      const name = dir.toString('utf8', p + 46, p + 46 + nameLen)
      p += 46 + nameLen + extra + comment
      if (!isSafeEntryName(name) || seen.has(name)) throw new Error('This backup file is damaged.')
      seen.add(name)
      if (rawSize > ZIP_LIMITS.maxBytes || packed > size) throw new Error('This backup file is damaged.')
      out.push({
        name,
        size: rawSize,
        crc,
        read: () => {
          const head = this.readAt(offset, 30)
          if (head.readUInt32LE(0) !== 0x04034b50) throw new Error('This backup file is damaged.')
          const start = offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
          const body = this.readAt(start, packed)
          let data: Buffer
          if (method === 0) data = body
          else if (method === 8) data = inflateRawSync(body, { maxOutputLength: rawSize + 1 })
          else throw new Error('This backup uses an unsupported format.')
          if (data.length !== rawSize || crc32(data) !== crc) {
            throw new Error(`“${name}” in this backup is damaged.`)
          }
          return data
        }
      })
    }
    return out
  }
}
