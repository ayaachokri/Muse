import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, EmptyState, PageHeader } from '../../design-system'
import { useIpc } from '../../lib/useIpc'
import { NotebookArt } from './Art'
import { NoteLedger } from './NoteLedger'

export function NotebooksPage() {
  const navigate = useNavigate()
  const [nonce, setNonce] = useState(0)
  const load = useCallback(() => window.muse.notes.list({}), [])
  const loaded = useIpc(load, nonce)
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

  let count: number | null = null
  let body
  if (loaded.state === 'loading') {
    body = (
      <p role="status" style={{ color: 'var(--ui-text-muted)' }}>
        Opening the shelf…
      </p>
    )
  } else if (!loaded.result.ok) {
    body = (
      <EmptyState
        art={<NotebookArt />}
        title="Your pages couldn’t be loaded"
        text={loaded.result.error.message}
        actions={<Button onClick={() => setNonce((n) => n + 1)}>Try again</Button>}
      />
    )
  } else if (loaded.result.data.notes.length === 0) {
    body = (
      <EmptyState
        art={<NotebookArt />}
        title="A blank notebook"
        text="Nothing written yet. Start a page and it will be kept here, newest edits first."
        actions={newPage}
      />
    )
  } else {
    count = loaded.result.data.notes.length
    body = <NoteLedger notes={loaded.result.data.notes} />
  }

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
        actions={count === 0 || count === null ? undefined : newPage}
      />
      {createError && (
        <p role="alert" style={{ color: 'var(--ui-danger)', marginBottom: 'var(--ui-space-4)' }}>
          {createError}
        </p>
      )}
      {body}
    </>
  )
}
