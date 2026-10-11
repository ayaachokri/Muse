import { Badge, Card } from '../../design-system'
import { MiniPage } from './MiniPage'
import type { AestheticPreview } from './presets'
import styles from './AestheticCard.module.css'

export function AestheticCard({ aesthetic }: { aesthetic: AestheticPreview }) {
  return (
    <Card as="article" padded={false} className={styles.card} aria-label={aesthetic.name}>
      <div className={styles.stage}>
        <div className={styles.tag}>
          <Badge tone="warning">Preview only</Badge>
        </div>
        <div className={styles.pageWrap}>
          <MiniPage aesthetic={aesthetic} />
        </div>
      </div>
      <div className={styles.meta}>
        <div className={styles.top}>
          <h3 className={styles.name}>{aesthetic.name}</h3>
          <Badge tone="neutral">{aesthetic.category}</Badge>
        </div>
        <p className={styles.tagline}>{aesthetic.tagline}</p>
        <div className={styles.swatches} aria-label="Color palette">
          {aesthetic.palette.map((color) => (
            <span
              key={color}
              className={styles.swatch}
              style={{ background: color }}
              title={color}
            />
          ))}
        </div>
        <p className={styles.fonts}>{aesthetic.fonts}</p>
      </div>
    </Card>
  )
}
