import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, EmptyState, PageHeader } from '../../design-system'
import { NotebookArt } from './Art'
import { NoteList } from './NoteList'
import { useNoteList } from './useNoteList'

export function NotebooksPage() {
  const navigate = useNavigate()
  const list = useNoteList(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const createPage = async () => {
    setCreating(true)
    setCreateError(null)
    try {
      const result = await window.muse.notes.create({})
      if (result.ok) {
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
            ? 'Every page you write is kept here, most recently edited first.'
            : `${count} ${count === 1 ? 'page' : 'pages'}, most recently edited first.`
        }
        actions={count === null || count === 0 ? undefined : newPage}
      />
      {createError && (
        <p role="alert" style={{ color: 'var(--ui-danger)', marginBottom: 'var(--ui-space-4)' }}>
          {createError}
        </p>
      )}
      <NoteList
        list={list}
        empty={
          <EmptyState
            art={<NotebookArt />}
            title="A blank notebook"
            text="Nothing written yet. Start a page and it will be kept here, newest edits first."
            actions={newPage}
          />
        }
      />
    </>
  )
}
