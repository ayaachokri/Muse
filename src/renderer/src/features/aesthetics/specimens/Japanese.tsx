import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import { Sticker } from '../Stickers'
import styles from './Japanese.module.css'

const GRID = ['は', 'る', 'の', 'さ', 'ん', 'ぽ']
const ITEMS: [string, string][] = [
  ['Blossom walk', '桜'],
  ['Buy washi tape', '和紙'],
  ['Tea at four', '茶']
]

export function Japanese({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <span className={`${styles.tape} ${styles.tapeA}`} />
        <span className={`${styles.tape} ${styles.tapeB}`} />

        <p className={styles.kicker}>SPRING NOTEBOOK · 2026</p>
        <p className={styles.lede}>
          A walk beneath the <mark>first blossoms</mark>.
        </p>

        <div className={styles.grid}>
          {GRID.map((c) => (
            <span key={c} className={styles.cell}>
              {c}
            </span>
          ))}
        </div>

        <ul className={styles.list}>
          {ITEMS.map(([en, ja]) => (
            <li key={en}>
              {en}
              <span className={styles.ja}>{ja}</span>
            </li>
          ))}
        </ul>

        <h4 className={styles.title}>春の手帳</h4>
        <span className={styles.hanko}>桜</span>
        <div className={styles.sakura}>
          <Sticker name="sakura" />
        </div>
        <div className={styles.tanzaku}>Tea at four</div>
      </div>
    </div>
  )
}
