import { ButtonLink, EmptyState, PageHeader, Badge } from '../../design-system'
import { NotebookArt } from './Art'

export function NotebooksPage() {
  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Notebooks"
        description="Notebooks and folders will hold your pages, each in its own style."
      />
      <EmptyState
        art={<NotebookArt />}
        title="No notebooks yet"
        text="Creating notebooks and notes arrives in Phase 3. The database that will store them is already running — you can check it under Settings."
        actions={
          <ButtonLink to="/aesthetics" variant="primary">
            Explore aesthetics
          </ButtonLink>
        }
        note={<Badge tone="warning">Not implemented yet</Badge>}
      />
    </>
  )
}
