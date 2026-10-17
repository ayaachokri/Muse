import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import { Sticker } from '../Stickers'
import styles from './Academia.module.css'

const FIELDS: [string, string][] = [
  ['Call No.', 'PN 4041 .R5'],
  ['Author', 'Aristotle'],
  ['Title', 'Rhetoric, Book II'],
  ['Subject', 'Emotion; persuasion'],
  ['Due', '14 Nov']
]
const ITEMS = ['Ethos, pathos, logos', 'Return the library volume', 'Ink the margins']

export function Academia({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <div className={styles.card}>
          <h4 className={styles.title}>Notes on Rhetoric</h4>
          <p className={styles.sub}>Michaelmas term · Book II</p>
          <span className={styles.redline} />

          <div className={styles.rules} />
          <dl className={styles.fields}>
            {FIELDS.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          <p className={styles.lede}>
            To persuade is to <mark>move the reader</mark>.
          </p>
          <ul className={styles.list}>
            {ITEMS.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>

          <div className={styles.stamp}>
            <span>RETURN BY</span>
            <b>12 NOV</b>
          </div>
          <p className={styles.margin}>
            cf. Ethics I.7 !
            <svg viewBox="0 0 60 30" aria-hidden="true">
              <path
                d="M2 4C20 2 40 8 52 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M44 24l9 1-2-9"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </p>

          <div className={styles.seal}>
            <Sticker name="wax-seal" />
          </div>
          <svg className={styles.blot} viewBox="0 0 90 90" aria-hidden="true">
            <path
              d="M20 50C8 40 14 18 34 20C42 6 66 12 64 30C84 30 90 52 70 58C74 76 50 84 40 70C24 78 6 66 20 50Z"
              fill="#2a2118"
              opacity="0.78"
            />
            <circle cx="78" cy="22" r="3" fill="#2a2118" opacity="0.7" />
            <circle cx="12" cy="76" r="2" fill="#2a2118" opacity="0.7" />
          </svg>
          <span className={styles.hole} />
          <div className={styles.sticky}>
            <i />
            Office hours, Thurs.
          </div>
        </div>
      </div>
    </div>
  )
}
