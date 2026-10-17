import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Ocean.module.css'

const DEPTHS = ['0 m', '−5 m', '−10 m', '−15 m', '−20 m']
const ITEMS = ['Collect blue glass', 'Count the tide pools', 'Dry the salt-stiff shirt']

function Shell({ className }: { className?: string }) {
  const ribs = [-62, -42, -21, 0, 21, 42, 62]
  return (
    <svg className={className} viewBox="0 0 100 90" aria-hidden="true">
      <g transform="translate(50 84)">
        <path
          d="M0 0 L-46 -42 A66 66 0 0 1 46 -42 Z"
          fill="var(--muse-color-accent-2)"
          stroke="var(--muse-color-heading)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {ribs.map((a) => (
          <line
            key={a}
            x1="0"
            y1="0"
            x2={Math.sin((a * Math.PI) / 180) * 64}
            y2={-Math.cos((a * Math.PI) / 180) * 64}
            stroke="var(--muse-color-heading)"
            strokeWidth="1.2"
            opacity="0.55"
          />
        ))}
        <rect x="-8" y="-2" width="16" height="7" rx="3" fill="var(--muse-color-heading)" />
      </g>
    </svg>
  )
}

export function Ocean({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <svg className={styles.waves} viewBox="0 0 100 44" preserveAspectRatio="none">
          <path
            d="M0 12 C12 4 24 4 36 12 S60 20 72 12 S92 4 100 10 V44 H0Z"
            fill="var(--muse-color-accent)"
            opacity="0.32"
          />
          <path
            d="M0 18 C14 10 28 10 42 18 S70 26 84 18 S96 14 100 16 V44 H0Z"
            fill="var(--muse-color-accent)"
            opacity="0.62"
          />
          <path
            d="M0 25 C16 18 30 18 46 25 S76 32 100 24 V44 H0Z"
            fill="var(--muse-color-heading)"
            opacity="0.78"
          />
          <path
            d="M0 32 C20 27 40 27 60 32 S88 36 100 31 V44 H0Z"
            fill="var(--muse-color-heading)"
          />
        </svg>

        <div className={styles.ruler}>
          {DEPTHS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className={styles.tide}>
          <span>high tide 14:20</span>
        </div>

        <h4 className={styles.title}>Tide Log</h4>
        <p className={styles.sub}>low tide 06:42 · north cove</p>
        <p className={styles.lede}>
          The water was <mark>sea-glass green</mark> before the wind turned.
        </p>
        <ul className={styles.list}>
          {ITEMS.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>

        <div className={styles.bubbles}>
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className={styles.sticky}>Back by high tide</div>
        <Shell className={styles.shell} />
      </div>
    </div>
  )
}
