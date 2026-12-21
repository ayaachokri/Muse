import { useState } from 'react'
import { folderTree, type Folder, type Library } from '@shared/model/library'
import type { IpcResult } from '@shared/ipc/result'
import { Button, Dialog } from '../../design-system'
import styles from './Library.module.css'

/** Create, rename, move and delete folders. */
export function FoldersDialog({
  library,
  onChanged,
  onClose
}: {
  library: Library
  onChanged: () => void
  onClose: () => void
}) {
  // The folder being edited; null = the form makes a new one.
  const [editing, setEditing] = useState<Folder | null>(null)
  const [deleting, setDeleting] = useState<Folder | null>(null)
  const [name, setName] = useState('')
  const [parentId, setParentId] = useState('')
  const [error, setError] = useState<string | null>(null)

  const run = async (call: Promise<IpcResult<unknown>>) => {
    const result = await call.catch(() => null)
    if (!result?.ok) {
      setError(result ? result.error.message : 'Could not reach MUSE’s storage.')
      return
    }
    setError(null)
    setEditing(null)
    setDeleting(null)
    setName('')
    setParentId('')
    onChanged()
  }

  const submit = () => {
    if (!name.trim()) return
    const values = { name, parentId: parentId || null }
    void run(
      editing
        ? window.muse.library.updateFolder({ id: editing.id, ...values })
        : window.muse.library.createFolder(values)
    )
  }

  return (
    <Dialog
      tag="Folders"
      title="Arrange your folders"
      onClose={onClose}
      actions={<Button onClick={onClose}>Close</Button>}
    >
      <ul className={styles.folders}>
        {folderTree(library.folders).map(({ folder, depth }) => (
          <li key={folder.id} style={{ paddingLeft: `${depth}rem` }}>
            <span className={styles.folderName}>{folder.name}</span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Edit folder ${folder.name}`}
              onClick={() => {
                setDeleting(null)
                setEditing(folder)
                setName(folder.name)
                setParentId(folder.parentId ?? '')
              }}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete folder ${folder.name}`}
              onClick={() => setDeleting(folder)}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>

      {deleting && (
        <p role="alert">
          Delete “{deleting.name}”? Its pages and subfolders are kept and move up one level.{' '}
          <Button
            size="sm"
            onClick={() => void run(window.muse.library.deleteFolder({ id: deleting.id }))}
          >
            Delete folder only
          </Button>{' '}
          <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>
            Keep it
          </Button>
        </p>
      )}

      <label className={styles.field}>
        {editing ? `Rename “${editing.name}”` : 'New folder'}
        <input
          data-autofocus=""
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
      </label>
      <label className={styles.field}>
        Inside
        <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Top level</option>
          {folderTree(library.folders)
            .filter(({ folder }) => folder.id !== editing?.id)
            .map(({ folder, depth }) => (
              <option key={folder.id} value={folder.id}>
                {'— '.repeat(depth) + folder.name}
              </option>
            ))}
        </select>
      </label>
      <Button size="sm" onClick={submit}>
        {editing ? 'Save folder' : 'Add folder'}
      </Button>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </Dialog>
  )
}
