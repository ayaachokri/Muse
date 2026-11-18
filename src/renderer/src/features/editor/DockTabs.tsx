import type { DockMode } from './useAppearance'
import styles from './AppearanceTray.module.css'

/** The panes of the appearance dock, set as index tabs on its top edge. */
export function DockTabs({ mode, onMode }: { mode: DockMode; onMode: (mode: DockMode) => void }) {
  return (
    <div className={styles.tabs} role="group" aria-label="Appearance">
      <button
        type="button"
        className={styles.tabBtn}
        aria-pressed={mode === 'aesthetic'}
        onClick={() => onMode('aesthetic')}
      >
        Aesthetic
      </button>
      <button
        type="button"
        className={styles.tabBtn}
        aria-pressed={mode === 'customize'}
        onClick={() => onMode('customize')}
      >
        Customize
      </button>
      <button
        type="button"
        className={styles.tabBtn}
        aria-pressed={mode === 'objects'}
        onClick={() => onMode('objects')}
      >
        Objects
      </button>
    </div>
  )
}
