import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Art.module.css'

const SWATCHES: [string, string][] = [
  ['coral', '#e4572e'],
  ['teal', '#17bebb'],
  ['saffron', '#ffc914'],
  ['ink', '#2d2a32'],
  ['rose', '#f4a6b8'],
  ['cream', '#f4ebd7']
]
const ITEMS = ['mix a loud teal', 'cover art, track 4', 'gig poster sketch']

function Study() {
  return (
    <svg viewBox="0 0 124 92" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="124" height="92" fill="#f4ebd7" />
      <g stroke="#2d2a32" strokeWidth="0.35" opacity="0.35" fill="none">
        <path d="M0 70 L124 20 M0 30 L124 80 M62 0 V92" />
        <circle cx="46" cy="50" r="42" />
      </g>
      <circle cx="46" cy="50" r="34" fill="var(--muse-color-accent)" />
      <rect
        x="64"
        y="12"
        width="42"
        height="54"
        transform="rotate(8 85 39)"
        fill="var(--muse-color-heading)"
      />
      <path d="M70 92 A30 30 0 0 1 124 70 V92Z" fill="var(--muse-color-accent-2)" />
      <path
        d="M8 74 C 30 52 52 82 76 56 S 104 30 118 40"
        fill="none"
        stroke="#2d2a32"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <g transform="rotate(-9 30 28)">
        <rect
          x="16"
          y="14"
          width="26"
          height="22"
          fill="#fffaf0"
          stroke="#2d2a32"
          strokeWidth="0.5"
        />
        <path d="M19 20h20M19 25h14M19 30h18" stroke="#2d2a32" strokeWidth="0.8" opacity="0.6" />
      </g>
      <g fill="#2d2a32">
        <circle cx="96" cy="22" r="1.6" />
        <circle cx="102" cy="26" r="1.1" />
        <circle cx="92" cy="28" r="0.9" />
      </g>
    </svg>
  )
}

export function Art({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <h4 className={styles.title}>Studio Sketchbook</h4>

        <figure className={styles.frame}>
          <span className={`${styles.mtape} ${styles.mA}`} />
          <span className={`${styles.mtape} ${styles.mB}`} />
          <Study />
        </figure>
        <div className={styles.label}>
          <b>Untitled (Teal Study)</b>
          <span>acrylic &amp; collage on paper, 2026</span>
          <i>NFS</i>
        </div>

        <div className={styles.divider} />
        <ul className={styles.list}>
          {ITEMS.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>

        <div className={styles.swatches}>
          {SWATCHES.map(([name, color]) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>
        <div className={styles.sticky}>
          Paint something <mark>loud!</mark>
        </div>
      </div>
    </div>
  )
}
