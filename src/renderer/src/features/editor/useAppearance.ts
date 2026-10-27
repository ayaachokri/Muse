import { useCallback, useMemo, useRef, useState } from 'react'
import type { NoteStyle } from '@shared/model/noteStyle'
import { applyAesthetic, resetTweaks, sameStyle } from '../../themes/noteTheme'

export interface TrayState {
  /** The aesthetic being previewed (a preset id, or 'muse.plain@1' for none). Not applied yet. */
  previewId: string
  /** The rule for tweaks the note already has: keep them, or start fresh. */
  keepTweaks: boolean
}

/**
 * A note's appearance while it is open.
 *
 *   style      what the note looks like and what will be saved
 *   tray       the open picker; while it is open the page shows a live PREVIEW of its choice,
 *              which changes nothing until Apply
 *   renderStyle what to paint right now (the preview when one is open, otherwise `style`)
 *
 * `onChanged` is called whenever the applied style actually changes, so the editor can mark the
 * page as having unsaved changes. Nothing here saves anything.
 */
export function useAppearance(initial: NoteStyle, onChanged: () => void) {
  const [style, setStyleState] = useState(initial)
  // Like the editor's other refs: the instant truth that save logic reads.
  const styleRef = useRef(initial)
  const [tray, setTray] = useState<TrayState | null>(null)

  const commit = useCallback(
    (next: NoteStyle) => {
      if (sameStyle(next, styleRef.current)) return
      styleRef.current = next
      setStyleState(next)
      onChanged()
    },
    [onChanged]
  )

  const renderStyle = useMemo(
    () => (tray ? applyAesthetic(style, tray.previewId, tray.keepTweaks) : style),
    [style, tray]
  )

  return {
    style,
    styleRef,
    renderStyle,
    tray,
    open: () => setTray({ previewId: styleRef.current.themeId, keepTweaks: true }),
    cancel: () => setTray(null),
    select: (previewId: string) => setTray((t) => (t ? { ...t, previewId } : t)),
    setKeepTweaks: (keepTweaks: boolean) => setTray((t) => (t ? { ...t, keepTweaks } : t)),
    apply: () => {
      if (!tray) return
      commit(applyAesthetic(styleRef.current, tray.previewId, tray.keepTweaks))
      setTray(null)
    },
    reset: () => {
      commit(resetTweaks(styleRef.current))
      setTray(null)
    },
    /** Replace the style without counting it as an edit (loading the stored version). */
    adopt: (next: NoteStyle) => {
      styleRef.current = next
      setStyleState(next)
      setTray(null)
    }
  }
}
