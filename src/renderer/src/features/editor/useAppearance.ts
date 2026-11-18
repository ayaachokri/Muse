import { useCallback, useMemo, useRef, useState } from 'react'
import type { NoteStyle } from '@shared/model/noteStyle'
import type { UserTheme } from '@shared/model/userTheme'
import { applyAesthetic, detachPreset, resetTweaks, sameStyle } from '../../themes/noteTheme'

export type DockMode = 'aesthetic' | 'customize' | 'objects'

export interface TrayState {
  /** Which pane of the dock is showing. */
  mode: DockMode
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
    // Only the aesthetic pane previews; the Customize pane edits for real, live.
    () =>
      tray && tray.mode === 'aesthetic'
        ? applyAesthetic(style, tray.previewId, tray.keepTweaks)
        : style,
    [style, tray]
  )

  return {
    style,
    styleRef,
    renderStyle,
    tray,
    open: (mode: DockMode = 'aesthetic') =>
      setTray({ mode, previewId: styleRef.current.themeId, keepTweaks: true }),
    /** Switch pane. Any unapplied preview is dropped. */
    setMode: (mode: DockMode) =>
      setTray((t) => (t ? { ...t, mode, previewId: styleRef.current.themeId } : t)),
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
    /** Change one property. Live: the page shows it at once, and it counts as an unsaved edit. */
    setOverride: (path: string, value: string) =>
      commit({
        themeId: styleRef.current.themeId,
        overrides: { ...styleRef.current.overrides, [path]: value }
      }),
    /** Change several at once (borrowing a palette). `null` removes a tweak. */
    setOverrides: (patch: Record<string, string | null>) => {
      const overrides = { ...styleRef.current.overrides }
      for (const [path, value] of Object.entries(patch)) {
        if (value === null) delete overrides[path]
        else overrides[path] = value
      }
      commit({ themeId: styleRef.current.themeId, overrides })
    },
    /** Put one property back to the aesthetic's own value. */
    resetOverride: (path: string) => {
      const overrides = { ...styleRef.current.overrides }
      delete overrides[path]
      commit({ themeId: styleRef.current.themeId, overrides })
    },
    /** Drop every tweak but leave the dock open. */
    clearTweaks: () => commit(resetTweaks(styleRef.current)),
    /**
     * A saved preset was just deleted. Pages that used it keep its values as their own tweaks
     * (the main process did the same to every stored page), so the page looks exactly as before.
     * Not an edit: what is on screen simply catches up with what is stored.
     */
    detach: (theme: UserTheme) => {
      const next = detachPreset(styleRef.current, theme)
      if (next !== styleRef.current) {
        styleRef.current = next
        setStyleState(next)
      }
      setTray((t) => (t ? { ...t, previewId: next.themeId } : t))
    },
    /** Replace the style without counting it as an edit (loading the stored version). */
    adopt: (next: NoteStyle) => {
      styleRef.current = next
      setStyleState(next)
      setTray(null)
    }
  }
}
