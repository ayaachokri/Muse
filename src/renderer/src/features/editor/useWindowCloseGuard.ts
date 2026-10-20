import { useEffect, useState } from 'react'

/**
 * Keeps the main process informed about unsaved changes, and shows a prompt when the window is
 * being closed while there are some.
 *
 * Protocol (see src/main/closeGuard.ts): the page reports `dirty`; if the window is closed while
 * dirty, main holds the close and sends a request here. We answer "showing" at once, then the
 * person's choice: "close" or "cancel".
 */
export function useWindowCloseGuard({
  dirty,
  save
}: {
  dirty: boolean
  save: () => Promise<boolean>
}) {
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    void window.muse.window.setDirty({ dirty })
  }, [dirty])

  // Leaving the page (or the app) clean-slates the flag so a stale "dirty" can never block closing.
  useEffect(
    () => () => {
      void window.muse.window.setDirty({ dirty: false })
    },
    []
  )

  useEffect(
    () =>
      window.muse.window.onCloseRequested(() => {
        setBusy(false)
        setFailed(false)
        setAsked(true)
        void window.muse.window.closeResponse({ decision: 'showing' })
      }),
    []
  )

  return {
    asked,
    busy,
    failed,
    keepEditing: () => {
      setAsked(false)
      void window.muse.window.closeResponse({ decision: 'cancel' })
    },
    closeWithoutSaving: () => {
      void window.muse.window.closeResponse({ decision: 'close' })
    },
    saveAndClose: async () => {
      setBusy(true)
      setFailed(false)
      const ok = await save()
      setBusy(false)
      if (ok) void window.muse.window.closeResponse({ decision: 'close' })
      else setFailed(true)
    }
  }
}
