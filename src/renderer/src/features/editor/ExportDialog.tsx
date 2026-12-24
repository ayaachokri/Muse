import { useState } from 'react'
import { EXPORT_FORMATS, EXPORT_LABELS, type ExportFormat } from '@shared/model/exportPage'
import { Button, Dialog } from '../../design-system'
import { makePrintCopy } from './printCopy'
import styles from './ExportDialog.module.css'

interface Done {
  name: string
  notes: string[]
}

/** Pick a format; MUSE asks where to save, writes the file, and says what (if anything) was left out. */
export function ExportDialog({ noteId, onClose }: { noteId: string; onClose: () => void }) {
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (format: ExportFormat) => {
    setBusy(format)
    setError(null)
    const copy = format === 'styled' ? await makePrintCopy().catch(() => null) : null
    const result = await window.muse
      .exportPage({ id: noteId, format, ...(copy && { size: copy.size }) })
      .catch(() => null)
    copy?.remove()
    setBusy(null)
    if (!result) setError('Could not reach MUSE’s storage.')
    else if (!result.ok) setError(result.error.message)
    else if (!result.data.canceled) setDone({ name: result.data.name, notes: result.data.notes })
  }

  return (
    <Dialog
      tag="Copy of this page"
      title="Export this page"
      onClose={() => {
        if (!busy) onClose()
      }}
      actions={
        <Button data-autofocus="" disabled={busy !== null} onClick={onClose}>
          {done ? 'Done' : 'Cancel'}
        </Button>
      }
    >
      <p className={styles.text}>
        Choose the PDF that looks like your page, or a plain copy with the text first and then
        sticky notes and pictures. The page itself is not changed.
      </p>
      <ul className={styles.list}>
        {EXPORT_FORMATS.map((f) => (
          <li key={f} className={styles.item}>
            <div>
              <p className={styles.name}>{EXPORT_LABELS[f].name}</p>
              <p className={styles.hint}>{EXPORT_LABELS[f].hint}</p>
            </div>
            <Button size="sm" disabled={busy !== null} onClick={() => void run(f)}>
              {busy === f ? 'Exporting…' : 'Export…'}
            </Button>
          </li>
        ))}
      </ul>
      <div role="status" className={styles.result}>
        {done && (
          <>
            <p>
              <strong>Saved “{done.name}”.</strong>
            </p>
            {done.notes.map((n) => (
              <p key={n} className={styles.hint}>
                {n}
              </p>
            ))}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </Dialog>
  )
}
