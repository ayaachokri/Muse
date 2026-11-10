import { useState } from 'react'
import { IconButton } from '../../design-system'
import { RibbonIcon } from '../editor/icons'
import { usePresets } from './PresetsProvider'
import styles from './PresetDialogs.module.css'

/**
 * The ribbon on an aesthetic, the same mark and behaviour as the ribbon on a page. Works for a
 * built-in aesthetic (by slug) and for one of the person's saved presets.
 */
export function FavoriteToggle({ themeId, name }: { themeId: string; name: string }) {
  const { favoriteIds, setFavorite } = usePresets()
  const [error, setError] = useState<string | null>(null)
  const on = favoriteIds.has(themeId)

  const toggle = async () => {
    setError(null)
    const r = await setFavorite(themeId, !on)
    if (!r.ok) setError(r.message)
  }

  return (
    <>
      <IconButton
        label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
        pressed={on}
        onClick={() => void toggle()}
      >
        <RibbonIcon filled={on} />
      </IconButton>
      {error && (
        <span className={styles.inlineError} role="alert">
          {error}
        </span>
      )}
    </>
  )
}
