import { useEffect, useRef } from 'react'
import {
  VIEW_PAGES_KEY,
  parseViewPages,
  serializeViewPages,
  withPageView,
  type PageView
} from '@shared/model/viewState'

async function writeView(noteId: string, view: PageView): Promise<void> {
  const current = await window.muse.settings.get(VIEW_PAGES_KEY)
  const map = current.ok ? parseViewPages(current.data.value) : {}
  await window.muse.settings.set({
    key: VIEW_PAGES_KEY,
    value: serializeViewPages(withPageView(map, noteId, view))
  })
}

const same = (a: PageView, b: PageView): boolean => a.zoom === b.zoom && a.arrange === b.arrange

/**
 * Remember a page's zoom and Arrange mode, so it reopens as it was left. A change is written a
 * moment after it settles, and anything still waiting is written when the page is left. This is
 * view state: it never makes the page "unsaved" and never changes its revision.
 */
export function usePersistedView(noteId: string, zoom: number, arrange: boolean): void {
  const latest = useRef<PageView>({ zoom, arrange })
  const written = useRef<PageView>({ zoom, arrange }) // what is stored already: what the page opened with
  useEffect(() => {
    latest.current = { zoom, arrange }
  })

  useEffect(() => {
    const now: PageView = { zoom, arrange }
    if (same(now, written.current)) return
    const timer = window.setTimeout(() => {
      written.current = now
      void writeView(noteId, now)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [noteId, zoom, arrange])

  useEffect(
    () => () => {
      if (!same(latest.current, written.current)) void writeView(noteId, latest.current)
    },
    [noteId]
  )
}
