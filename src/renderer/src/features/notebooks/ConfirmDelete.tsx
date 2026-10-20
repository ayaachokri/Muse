import { Button, Dialog } from '../../design-system'
import styles from './ConfirmDelete.module.css'

/** Asks before a page is removed. Focus starts on the safe choice. */
export function ConfirmDelete({
  name,
  busy,
  error,
  onConfirm,
  onCancel
}: {
  name: string
  busy: boolean
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog
      tag="Delete page"
      tone="danger"
      title={`Delete “${name}”?`}
      onClose={() => {
        if (!busy) onCancel()
      }}
      actions={
        <>
          <Button data-autofocus="" disabled={busy} onClick={onCancel}>
            Keep page
          </Button>
          <Button variant="primary" className={styles.danger} disabled={busy} onClick={onConfirm}>
            {busy ? 'Deleting…' : 'Delete page'}
          </Button>
        </>
      }
    >
      <p>
        It will disappear from your notebook. MUSE has no Trash yet, so there is no way to bring it
        back from inside the app.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
