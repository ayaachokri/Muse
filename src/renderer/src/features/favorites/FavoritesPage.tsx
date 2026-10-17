import { ButtonLink, EmptyState, PageHeader, Badge } from '../../design-system'
import { HeartArt } from '../notebooks/Art'

export function FavoritesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Favorites"
        description="Your favorite notes and aesthetics will gather here."
      />
      <EmptyState
        art={<HeartArt />}
        title="Nothing here yet"
        text="Favoriting notes arrives with notes in Phase 3, and favoriting aesthetics once they can be applied (Phase 4)."
        actions={
          <ButtonLink to="/aesthetics" variant="secondary">
            Browse the gallery
          </ButtonLink>
        }
        note={<Badge tone="warning">Not implemented yet</Badge>}
      />
    </>
  )
}
