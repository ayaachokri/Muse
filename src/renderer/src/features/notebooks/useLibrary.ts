import { useCallback, useEffect, useState } from 'react'
import type { Library } from '@shared/model/library'

const EMPTY: Library = { folders: [], tags: [] }

/** Folders and tags. `refresh` reads them again after a change. */
export function useLibrary(): { library: Library; refresh: () => void } {
  const [library, setLibrary] = useState(EMPTY)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let cancelled = false
    window.muse.library
      .get()
      .then((r) => {
        if (!cancelled && r.ok) setLibrary(r.data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [version])
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { library, refresh }
}
