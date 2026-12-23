/**
 * Smaller copies of very large photos, for the screen only. The original is never changed and is
 * still what export and backup use. Previews can be deleted at any time: they are made again.
 */
import { nativeImage } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { jpegOrientation, orientPixels } from './orientation'

const OVER = 2560
const TARGET = 2048

/** The file to show: a preview if the picture is huge, otherwise (or on any trouble) itself. */
export function screenFile(
  original: string,
  previewsDir: string,
  id: string,
  ext: string,
  width: number | null,
  height: number | null
): string {
  if (!['jpg', 'jpeg', 'png'].includes(ext) || Math.max(width ?? 0, height ?? 0) <= OVER)
    return original
  const file = join(previewsDir, `${id}.${ext}`)
  if (existsSync(file)) return file
  try {
    const image = nativeImage.createFromPath(original)
    const size = image.getSize()
    if (image.isEmpty()) return original
    const small = image.resize(
      size.width >= size.height
        ? { width: TARGET, quality: 'good' }
        : { height: TARGET, quality: 'good' }
    )
    const s = small.getSize()
    const orientation = ext === 'png' ? 1 : jpegOrientation(readFileSync(original))
    const turned = orientPixels(small.toBitmap(), s.width, s.height, orientation)
    const out = nativeImage.createFromBitmap(turned.data, {
      width: turned.width,
      height: turned.height
    })
    mkdirSync(previewsDir, { recursive: true })
    writeFileSync(`${file}.tmp`, ext === 'png' ? out.toPNG() : out.toJPEG(90))
    renameSync(`${file}.tmp`, file)
    return file
  } catch {
    return original
  }
}
