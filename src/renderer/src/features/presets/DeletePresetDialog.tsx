import { useEffect, useState } from 'react'
import type { UserTheme } from '@shared/model/userTheme'
import { Button, Dialog } from '../../design-system'
import { usePresets } from './PresetsProvider'
import { pagesUsing } from './presetsState'
import styles from './PresetDialogs.module.css'

/**
 * Deleting a preset never changes how a page looks: pages that use it keep its values as their
 * own tweaks. The dialog says so, with the real number of pages when it can count them.
 */
export function DeletePresetDialog({
  theme,
  onClose,
  onDeleted
}: {
  theme: UserTheme
  onClose: () => void
  onDeleted: (theme: UserTheme) => void
}) {
  const presets = usePresets()
  const [pages, setPages] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.muse.notes
      .list({})
      .then((r) => !cancelled && r.ok && setPages(pagesUsing(r.data.notes, theme.id)))
      .catch(() => undefined) // the explanation still holds without a number
    return () => {
      cancelled = true
    }
  }, [theme.id])

  const remove = async () => {
    setBusy(true)
    setError(null)
    const r = await presets.remove(theme.id)
    if (r.ok) onDeleted(theme)
    else {
      setBusy(false)
      setError(r.message)
    }
  }

  // What happens to pages, in words that are right for 0, 1, many, or "couldn't count".
  const effect =
    pages === 0
      ? 'No page uses it, so no page changes.'
      : pages === null
        ? 'Any page using it keeps its exact look: the preset’s settings become that page’s own tweaks, so nothing on it changes.'
        : `${pages === 1 ? '1 page uses it. That page keeps' : `${pages} pages use it. Those pages keep`} its exact look: the preset’s settings become ${pages === 1 ? 'that page’s' : 'their'} own tweaks, so nothing on ${pages === 1 ? 'it' : 'them'} changes.`

  return (
    // Keys typed in the dialog belong to the dialog: Escape must not also close the dock behind it.
    <div onKeyDown={(e) => e.stopPropagation()}>
      <Dialog
        tag="Delete"
        tone="danger"
        title={`Delete “${theme.name}”?`}
        onClose={() => !busy && onClose()}
        actions={
          <>
            <Button data-autofocus="" disabled={busy} onClick={onClose}>
              Keep it
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void remove()}>
              {busy ? 'Deleting…' : 'Delete preset'}
            </Button>
          </>
        }
      >
        <p className={styles.note} style={{ marginTop: 0 }}>
          {effect} Your text is not touched.
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </div>
  )
}
