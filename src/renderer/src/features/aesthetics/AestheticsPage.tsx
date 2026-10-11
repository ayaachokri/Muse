import { Info } from 'lucide-react'
import { Card, PageHeader } from '../../design-system'
import { AestheticCard } from './AestheticCard'
import { AESTHETICS } from './presets'
import styles from './AestheticsPage.module.css'

export function AestheticsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Gallery"
        title="Aesthetics"
        description="Every page in MUSE can have its own personality. Presets are a starting point — you will always be able to change every detail."
      />
      <Card tone="tinted" className={styles.notice} role="note">
        <Info size={20} aria-hidden="true" />
        <p>
          <strong>These are visual previews.</strong> They are drawn with CSS to show where each
          aesthetic is headed. Applying an aesthetic to a note arrives with the editor and theme
          engine (Phases 4–6).
        </p>
      </Card>
      <div className={styles.grid}>
        {AESTHETICS.map((a) => (
          <AestheticCard key={a.id} aesthetic={a} />
        ))}
      </div>
    </>
  )
}
