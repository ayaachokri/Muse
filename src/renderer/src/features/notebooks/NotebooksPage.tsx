import { useState } from 'react'
import { useNavigate } from 'react-router'
import { folderTree } from '@shared/model/library'
import type { NoteSort, NotesListRequest } from '@shared/model/notes'
import { Button, EmptyState, PageHeader } from '../../design-system'
import { NotebookArt } from './Art'
import { FoldersDialog } from './FoldersDialog'
import { ImportResult } from './ImportResult'
import type { ImportFilesResponse } from '@shared/model/importPages'
import styles from './Library.module.css'
import { NoteList } from './NoteList'
import { useLibrary } from './useLibrary'
import { useNoteList } from './useNoteList'

/** The filter choices, kept while MUSE is open so coming back from a page does not reset them. */
interface Choices {
  folder: string // 'all', 'none' or a folder id
  tag: string // '' or a tag id
  sort: NoteSort
  archived: boolean
}
const ALL: Choices = { folder: 'all', tag: '', sort: 'updated', archived: false }
let remembered = ALL

export function NotebooksPage() {
  const navigate = useNavigate()
  const { library, refresh } = useLibrary()
  const [choices, setChoices] = useState(remembered)
  const [managing, setManaging] = useState(false)
  const choose = (change: Partial<Choices>) => {
    remembered = { ...choices, ...change }
    setChoices(remembered)
  }
  // A folder or tag that no longer exists counts as no choice.
  const folder =
    choices.folder === 'none' || library.folders.some((f) => f.id === choices.folder)
      ? choices.folder
      : 'all'
  const tag = library.tags.some((t) => t.id === choices.tag) ? choices.tag : ''
  const filter: NotesListRequest = { sort: choices.sort }
  if (folder !== 'all') filter.folderId = folder === 'none' ? null : folder
  if (tag) filter.tagId = tag
  if (choices.archived) filter.archived = true
  const filtered = folder !== 'all' || tag !== '' || choices.archived
  const list = useNoteList(false, filter)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [imported, setImported] = useState<Extract<ImportFilesResponse, { canceled: false }> | null>(null)

  const importFiles = async () => {
    setImporting(true)
    setCreateError(null)
    const result = await window.muse.importFiles().catch(() => null)
    setImporting(false)
    if (!result) setCreateError('Could not reach MUSE’s storage.')
    else if (!result.ok) setCreateError(result.error.message)
    else if (!result.data.canceled) {
      setImported(result.data)
      refresh()
      list.reload()
    }
  }

  const createPage = async () => {
    setCreating(true)
    setCreateError(null)
    try {
      const result = await window.muse.notes.create({})
      if (result.ok) {
        // A page started while looking at a folder belongs in it.
        if (folder !== 'all' && folder !== 'none') {
          await window.muse.notes.organize({ id: result.data.id, folderId: folder })
        }
        void navigate(`/notebooks/${result.data.id}`, { state: { fresh: true } })
        return
      }
      setCreateError(result.error.message)
    } catch {
      setCreateError('Could not reach MUSE’s storage.')
    }
    setCreating(false)
  }

  const newPage = (
    <Button variant="primary" onClick={() => void createPage()} disabled={creating}>
      New page
    </Button>
  )

  const count = list.state.status === 'ready' ? list.state.notes.length : null

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Notebooks"
        description={
          count === null
            ? 'Every page you write is kept here.'
            : `${count} ${count === 1 ? 'page' : 'pages'}${filtered ? ' match' + (count === 1 ? 'es' : '') : ''}. Pinned pages come first.`
        }
        actions={
          count === null ? undefined : (
            <>
              <Button onClick={() => void importFiles()} disabled={importing}>
                {importing ? 'Importing…' : 'Import…'}
              </Button>
              {count === 0 && !filtered ? null : newPage}
            </>
          )
        }
      />
      {imported && <ImportResult result={imported} onClose={() => setImported(null)} />}
      {createError && (
        <p role="alert" style={{ color: 'var(--ui-danger)', marginBottom: 'var(--ui-space-4)' }}>
          {createError}
        </p>
      )}
      <div className={styles.filters}>
        <label className={styles.field}>
          Folder
          <select value={folder} onChange={(e) => choose({ folder: e.target.value })}>
            <option value="all">All folders</option>
            <option value="none">No folder</option>
            {folderTree(library.folders).map(({ folder: f, depth }) => (
              <option key={f.id} value={f.id}>
                {'— '.repeat(depth) + f.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Tag
          <select value={tag} onChange={(e) => choose({ tag: e.target.value })}>
            <option value="">Any tag</option>
            {library.tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Sort by
          <select
            value={choices.sort}
            onChange={(e) => choose({ sort: e.target.value as NoteSort })}
          >
            <option value="updated">Last edited</option>
            <option value="created">Date created</option>
            <option value="title">Title</option>
          </select>
        </label>
        <label className={styles.field}>
          Show
          <select
            value={choices.archived ? 'archived' : 'current'}
            onChange={(e) => choose({ archived: e.target.value === 'archived' })}
          >
            <option value="current">Current pages</option>
            <option value="archived">Archive</option>
          </select>
        </label>
        <Button variant="ghost" onClick={() => setManaging(true)}>
          Folders…
        </Button>
      </div>
      {managing && (
        <FoldersDialog library={library} onChanged={refresh} onClose={() => setManaging(false)} />
      )}
      <NoteList
        list={list}
        onOrganized={refresh}
        empty={
          filtered ? (
            <EmptyState
              art={<NotebookArt />}
              title="Nothing here"
              text="No pages match these choices."
              actions={<Button onClick={() => choose(ALL)}>Show all pages</Button>}
            />
          ) : (
            <EmptyState
              art={<NotebookArt />}
              title="A blank notebook"
              text="Nothing written yet. Start a page and it will be kept here, newest edits first."
              actions={newPage}
            />
          )
        }
      />
    </>
  )
}
