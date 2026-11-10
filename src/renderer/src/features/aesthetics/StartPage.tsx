import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { TokenMap } from '@shared/model/tokens'
import { Button } from '../../design-system'
import { styleForNewPage } from '../../themes/noteTheme'
import type { AestheticPreset } from '../../themes/types'
import styles from './StartPage.module.css'

/**
 * Turns what you are looking at in the gallery into a real page: a new note already dressed in
 * this aesthetic, carrying any "Mix it" tweaks currently on screen.
 */
export function StartPage({
  aesthetic,
  overrides
}: {
  aesthetic: AestheticPreset
  overrides: TokenMap
}) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const style = useMemo(() => styleForNewPage(aesthetic.id, overrides), [aesthetic.id, overrides])
  const tweaks = Object.keys(style.overrides).length

  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await window.muse.notes.create({ style })
      if (result.ok) {
        void navigate(`/notebooks/${result.data.id}`, { state: { fresh: true } })
        return
      }
      setError(result.error.message)
    } catch {
      setError('Could not reach MUSE’s storage.')
    }
    setBusy(false)
  }

  return (
    <div className={styles.slip}>
      <Button variant="primary" onClick={() => void start()} disabled={busy}>
        Start a page in {aesthetic.name}
      </Button>
      <p className={styles.note}>
        {tweaks > 0
          ? `Opens a new page in this aesthetic. Your ${tweaks === 1 ? 'tweak comes' : `${tweaks} tweaks come`} along.`
          : 'Opens a new page already dressed in this aesthetic.'}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
