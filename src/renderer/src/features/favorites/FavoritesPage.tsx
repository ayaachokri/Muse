import { ButtonLink, EmptyState, PageHeader } from '../../design-system'
import { NoteList } from '../notebooks/NoteList'
import { useNoteList } from '../notebooks/useNoteList'
import { HeartArt } from '../notebooks/Art'
import { FavoriteAesthetics } from './FavoriteAesthetics'

export function FavoritesPage() {
  const list = useNoteList(true)
  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Favorites"
        description="Pages you have marked with a ribbon gather here, along with the aesthetics you like best."
      />
      <FavoriteAesthetics />
      <NoteList
        list={list}
        empty={
          <EmptyState
            art={<HeartArt />}
            title="No ribbons yet"
            text="Mark a page with its ribbon, in the notebook list or at the top of the page itself, and it will be kept close here."
            actions={
              <>
                <ButtonLink to="/notebooks" variant="primary">
                  Open notebooks
                </ButtonLink>
                <ButtonLink to="/aesthetics" variant="secondary">
                  Browse the gallery
                </ButtonLink>
              </>
            }
          />
        }
      />
    </>
  )
}
