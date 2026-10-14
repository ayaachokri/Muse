import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './SoftMinimal.module.css'

const ITEMS = ['Write one true sentence', 'Walk, no headphones', 'Reread the good chapter']

export function SoftMinimal({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <div className={styles.margin}>
          <span className={styles.week}>41</span>
          <span className={styles.label}>Week</span>
          <span className={`${styles.label} ${styles.gap}`}>11 Oct</span>
          <span className={styles.label}>Sunday</span>
          <span className={`${styles.label} ${styles.gap}`}>reading</span>
          <span className={styles.label}>walking</span>
        </div>

        <div className={styles.main}>
          <h4 className={styles.title}>
            slow notes
            <span className={styles.dot} />
          </h4>
          <p className={styles.sub}>reading, walking, less</p>

          <p className={styles.lede}>
            Make fewer plans, and <mark>keep the ones that matter</mark>.
          </p>

          <ol className={styles.list}>
            {ITEMS.map((item, i) => (
              <li key={item} data-current={i === 1 ? 'true' : undefined}>
                <span className={styles.no}>{String(i + 1).padStart(2, '0')}</span>
                {item}
              </li>
            ))}
          </ol>

          <p className={styles.foot}>* notes written slowly stay longer.</p>
        </div>

        <div className={styles.sticky}>less, but better</div>
      </div>
    </div>
  )
}
