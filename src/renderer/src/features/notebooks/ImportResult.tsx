import type { ImportFilesResponse } from '@shared/model/importPages'
import { Button, Dialog } from '../../design-system'
import styles from './ImportResult.module.css'

type Done = Extract<ImportFilesResponse, { canceled: false }>

/** What an import did: the new folder, each page with what was simplified, and each file left out and why. */
export function ImportResult({ result, onClose }: { result: Done; onClose: () => void }) {
  const n = result.imported.length
  return (
    <Dialog
      tag="Import finished"
      title={n === 0 ? 'Nothing was imported' : `${n} ${n === 1 ? 'page' : 'pages'} imported`}
      onClose={onClose}
      actions={
        <Button data-autofocus="" variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {result.folderName && (
        <p>
          The new pages are in the folder <strong>{result.folderName}</strong>. Nothing you already
          had was changed.
        </p>
      )}
      {result.imported.some((p) => p.notes.length > 0) && (
        <ul className={styles.list} aria-label="Pages that were simplified">
          {result.imported
            .filter((p) => p.notes.length > 0)
            .map((p) => (
              <li key={p.id}>
                <strong>{p.title || 'Untitled page'}</strong>
                <br />
                {p.notes.join(' ')}
              </li>
            ))}
        </ul>
      )}
      {result.skipped.length > 0 && (
        <>
          <p>
            <strong>Not imported</strong>
          </p>
          <ul className={styles.list} aria-label="Files that were not imported">
            {result.skipped.map((s) => (
              <li key={s.name}>
                {s.name}: {s.reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}
