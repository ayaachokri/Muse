import { useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { Button, IconButton } from '../../design-system'
import { RibbonIcon } from '../editor/icons'
import { usePresets } from '../presets/PresetsProvider'
import { chipColors } from '../presets/chipColors'
import { favoriteAesthetics } from '../presets/presetsState'
import { styleForNewPage } from '../../themes/noteTheme'
import { AESTHETICS } from '../../themes/presets'
import styles from './FavoriteAesthetics.module.css'

/**
 * The aesthetics the person has ribboned, each one tap from a new page dressed in it. Built-in
 * aesthetics and the person's own presets sit together; un-ribboning removes one from here.
 */
export function FavoriteAesthetics() {
  const presets = usePresets()
  const navigate = useNavigate()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const favorites = useMemo(() => favoriteAesthetics(presets, AESTHETICS), [presets])

  const start = async (id: string) => {
    setBusyId(id)
    setError(null)
    try {
      const r = await window.muse.notes.create({ style: styleForNewPage(id, {}) })
      if (r.ok) {
        void navigate(`/notebooks/${r.data.id}`, { state: { fresh: true } })
        return
      }
      setError(r.error.message)
    } catch {
      setError('Could not reach MUSE’s storage.')
    }
    setBusyId(null)
  }

  const remove = async (id: string) => {
    setError(null)
    const r = await presets.setFavorite(id, false)
    if (!r.ok) setError(r.message)
  }

  return (
    <section className={styles.strip} aria-labelledby="favorite-aesthetics-title">
      <h2 id="favorite-aesthetics-title" className={styles.cap}>
        Favorite aesthetics
      </h2>
      {favorites.length === 0 ? (
        <p className={styles.hint}>
          Put a ribbon on an aesthetic, in the gallery or the page’s picker, and it waits here, one
          tap from a new page.
        </p>
      ) : (
        <ul className={styles.list}>
          {favorites.map((f) => {
            const colors = chipColors(f.id, presets.themes)
            return (
              <li key={f.id} className={styles.tag}>
                <span className={styles.chips} aria-hidden="true">
                  {colors.map((c, n) => (
                    <i key={n} style={{ background: c } as CSSProperties} />
                  ))}
                </span>
                <span className={styles.who}>
                  <span className={styles.name}>{f.name}</span>
                  <span className={styles.kind}>{f.saved ? 'My preset' : 'Aesthetic'}</span>
                </span>
                <span className={styles.actions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId !== null}
                    aria-label={`Start a page in ${f.name}`}
                    onClick={() => void start(f.id)}
                  >
                    Start a page
                  </Button>
                  <IconButton
                    label={`Remove ${f.name} from favorites`}
                    pressed
                    onClick={() => void remove(f.id)}
                  >
                    <RibbonIcon filled />
                  </IconButton>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
