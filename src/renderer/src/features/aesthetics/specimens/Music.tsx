import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Music.module.css'

const TRACKS: [string, string, string][] = [
  ['01', 'Blue Hour', '4:12'],
  ['02', 'Slow Burn', '3:48'],
  ['03', 'After the Encore', '5:21'],
  ['04', 'Last Train Home', '3:05']
]
const BARS = Array.from(
  { length: 44 },
  (_, i) => 22 + Math.round(Math.abs(Math.sin(i * 0.7) * 38 + Math.sin(i * 0.23) * 30))
)

function Cover() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="#1d1830" />
      <circle cx="50" cy="58" r="44" fill="var(--muse-color-heading)" />
      <circle cx="50" cy="58" r="33" fill="var(--muse-color-accent)" />
      <circle cx="50" cy="58" r="22" fill="#1d1830" />
      <circle cx="50" cy="58" r="12" fill="var(--muse-color-accent-2)" />
      <path d="M0 78 Q25 66 50 78 T100 78 V100 H0Z" fill="#1d1830" opacity="0.88" />
      <text
        x="8"
        y="22"
        fontFamily="'Bebas Neue', Impact, sans-serif"
        fontSize="18"
        fill="#f4efe6"
        letterSpacing="1"
      >
        NIGHT
      </text>
      <text
        x="8"
        y="94"
        fontFamily="'Space Grotesk', sans-serif"
        fontSize="5"
        fill="#f4efe6"
        letterSpacing="1.4"
      >
        MUSE-001 · STEREO
      </text>
    </svg>
  )
}

function Vinyl() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill="#0c0a10" />
      {[44, 38, 32, 26].map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#fff" strokeOpacity="0.1" />
      ))}
      <path
        d="M18 30 A38 38 0 0 1 46 12"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="15" fill="var(--muse-color-accent)" />
      <circle cx="50" cy="50" r="2.4" fill="var(--muse-color-page-bg)" />
    </svg>
  )
}

export function Music({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <h4 className={styles.title}>
          LATE NIGHT
          <br />
          SESSIONS
        </h4>
        <div className={styles.vinyl}>
          <Vinyl />
        </div>
        <div className={styles.sleeve}>
          <Cover />
        </div>

        <p className={styles.side}>SIDE A</p>
        <ol className={styles.tracks}>
          {TRACKS.map(([n, name, t]) => (
            <li key={n} data-now={n === '02' ? 'true' : undefined}>
              <span className={styles.no}>{n}</span>
              {n === '02' ? <mark>{name}</mark> : name}
              <span className={styles.time}>{t}</span>
            </li>
          ))}
        </ol>

        <div className={styles.wave}>
          {BARS.map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} data-played={i < 18 ? 'true' : undefined} />
          ))}
        </div>

        <div className={styles.ticket}>
          <span>ADMIT ONE</span>
          <small>No. 0042 · Row F</small>
        </div>
      </div>
    </div>
  )
}
