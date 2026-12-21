import { useState } from 'react'
import { folderTree, type Library } from '@shared/model/library'
import type { NoteSummary } from '@shared/model/notes'
import { Button, Dialog } from '../../design-system'
import styles from './Library.module.css'

/** File one page: folder, tags, pin and archive. */
export function OrganizeDialog({
  note,
  library,
  onDone,
  onClose
}: {
  note: NoteSummary
  library: Library
  onDone: () => void
  onClose: () => void
}) {
  const [folderId, setFolderId] = useState(note.folderId ?? '')
  const [tags, setTags] = useState(note.tags.join(', '))
  const [isPinned, setPinned] = useState(note.isPinned)
  const [isArchived, setArchived] = useState(note.isArchived)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const result = await window.muse.notes
      .organize({
        id: note.id,
        folderId: folderId || null,
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        isPinned,
        isArchived
      })
      .catch(() => null)
    if (result?.ok) return onDone()
    setError(result ? result.error.message : 'Could not reach MUSE’s storage.')
    setBusy(false)
  }

  return (
    <Dialog
      tag="Organize"
      title={note.title || 'Untitled page'}
      onClose={onClose}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Done
          </Button>
        </>
      }
    >
      <label className={styles.field}>
        Folder
        <select data-autofocus="" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
          <option value="">No folder</option>
          {folderTree(library.folders).map(({ folder, depth }) => (
            <option key={folder.id} value={folder.id}>
              {'— '.repeat(depth) + folder.name}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        Tags, separated by commas
        <input value={tags} onChange={(e) => setTags(e.target.value)} />
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={isPinned} onChange={(e) => setPinned(e.target.checked)} />
        Pin to the top
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={isArchived}
          onChange={(e) => setArchived(e.target.checked)}
        />
        Archive (keep, but leave out of everyday lists)
      </label>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </Dialog>
  )
}
