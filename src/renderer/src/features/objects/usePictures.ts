import { useCallback, useEffect, useRef } from 'react'
import {
  IMAGE_LIMITS,
  type AssetInfo,
  type AssetRejection,
  type AssetsImportResponse
} from '@shared/model/assets'
import type { Point } from './transform'

interface Options {
  /** Put an imported picture on the page. `client` is where it was dropped, in window pixels. */
  place(info: AssetInfo, client?: Point): void
  /** Show a short message: why something was not added. */
  say(text: string): void
}

const TOO_LARGE = `This picture is larger than ${IMAGE_LIMITS.maxBytes / (1024 * 1024)} MB.`

/**
 * Three ways to bring pictures onto a page: the file picker (main opens it, the page never names a
 * file), dropping files on the window, and pasting an image. Dropped and pasted files travel as
 * bytes; what a file really is gets decided in main, from its contents, never from its name.
 */
export function usePictures({ place, say }: Options): { pick: () => Promise<void> } {
  // The latest callbacks, without re-attaching the window listeners every time they change.
  const placeRef = useRef(place)
  const sayRef = useRef(say)
  useEffect(() => {
    placeRef.current = place
    sayRef.current = say
  })

  const finish = useCallback((result: AssetsImportResponse, client?: Point) => {
    for (const info of result.imported) placeRef.current(info, client)
    const [first] = result.rejected
    if (first) {
      sayRef.current(
        result.rejected.length === 1
          ? `${first.name}: ${first.reason}`
          : `${result.rejected.length} files were not added. ${first.name}: ${first.reason}`
      )
    }
  }, [])

  const pick = useCallback(async () => {
    const r = await window.muse.assets.importFromDialog()
    if (!r.ok) {
      sayRef.current('MUSE could not add the picture.')
      return
    }
    if (!r.data.canceled) finish(r.data)
  }, [finish])

  const importFiles = useCallback(
    async (files: File[], client?: Point) => {
      const merged: AssetsImportResponse = { imported: [], rejected: [], canceled: false }
      const reject = (name: string, reason: string): number =>
        merged.rejected.push({ name, reason } satisfies AssetRejection)
      for (const file of files.slice(0, IMAGE_LIMITS.maxFilesPerPick)) {
        // Check the size before reading: a huge file is refused without being loaded.
        if (file.size > IMAGE_LIMITS.maxBytes) {
          reject(file.name, TOO_LARGE)
          continue
        }
        try {
          const bytes = new Uint8Array(await file.arrayBuffer())
          const r = await window.muse.assets.importBytes({ name: file.name, bytes })
          if (r.ok) {
            merged.imported.push(...r.data.imported)
            merged.rejected.push(...r.data.rejected)
          } else reject(file.name, 'MUSE could not read this file.')
        } catch {
          reject(file.name, 'MUSE could not read this file.')
        }
      }
      for (const file of files.slice(IMAGE_LIMITS.maxFilesPerPick)) {
        reject(file.name, `Only ${IMAGE_LIMITS.maxFilesPerPick} pictures can be added at once.`)
      }
      finish(merged, client)
    },
    [finish]
  )

  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => e.dataTransfer?.types.includes('Files') === true
    const onDragOver = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault() // lets the drop happen here instead of the window opening the file
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onDrop = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      const files = [...(e.dataTransfer?.files ?? [])]
      if (files.length > 0) void importFiles(files, { x: e.clientX, y: e.clientY })
    }
    const onPaste = (e: ClipboardEvent): void => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
      if (files.length === 0) return // ordinary text: the editor's own paste
      e.preventDefault()
      void importFiles(files)
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [importFiles])

  return { pick }
}
