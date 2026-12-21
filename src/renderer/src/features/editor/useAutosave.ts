import { useEffect, useRef } from 'react'

/** Save after this long without an edit, and never leave an edit waiting longer than `maxMs`. */
export const AUTOSAVE = { quietMs: 1500, maxMs: 10_000 } as const

export function autosaveDelay(now: number, waitingSince: number): number {
  return Math.max(0, Math.min(AUTOSAVE.quietMs, waitingSince + AUTOSAVE.maxMs - now))
}

/**
 * Timed saving. Each edit restarts a short timer; continuous editing still saves every few seconds.
 * A failed save is not retried in a loop: it stays on screen until the next edit or Ctrl+S.
 */
export function useAutosave({
  editSeq,
  dirty,
  paused,
  save
}: {
  editSeq: number
  dirty: boolean
  /** True while a question is on screen, so nothing is written behind the person's back. */
  paused: boolean
  save: () => Promise<boolean>
}): void {
  const waitingSince = useRef<number | null>(null)

  useEffect(() => {
    if (!dirty) {
      waitingSince.current = null
      return
    }
    if (paused) return
    waitingSince.current ??= Date.now()
    const timer = window.setTimeout(
      () => {
        waitingSince.current = null
        void save()
      },
      autosaveDelay(Date.now(), waitingSince.current)
    )
    return () => window.clearTimeout(timer)
  }, [editSeq, dirty, paused, save])
}
