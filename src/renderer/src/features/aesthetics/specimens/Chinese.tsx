import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Chinese.module.css'

const ITEMS = ['Study the mountain washes', 'Grind fresh ink', 'Visit the plum garden']

/** Ice-crack lattice: a jittered grid whose lines meet at irregular angles. */
function Lattice() {
  const pts: [number, number][][] = Array.from({ length: 5 }, (_, i) =>
    Array.from(
      { length: 5 },
      (_, j) =>
        [i * 15 + Math.sin(i * 7 + j * 3) * 4.5, j * 15 + Math.cos(i * 5 + j * 11) * 4.5] as [
          number,
          number
        ]
    )
  )
  const segs: string[] = []
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const p = pts[i]![j]!
      if (i < 4)
        segs.push(
          `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${pts[i + 1]![j]![0].toFixed(1)} ${pts[i + 1]![j]![1].toFixed(1)}`
        )
      if (j < 4)
        segs.push(
          `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${pts[i]![j + 1]![0].toFixed(1)} ${pts[i]![j + 1]![1].toFixed(1)}`
        )
      if ((i + j) % 2 === 0 && i < 4 && j < 4)
        segs.push(
          `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${pts[i + 1]![j + 1]![0].toFixed(1)} ${pts[i + 1]![j + 1]![1].toFixed(1)}`
        )
    }
  return (
    <svg className={styles.lattice} viewBox="-2 -2 64 64" aria-hidden="true">
      <path
        d={segs.join('')}
        fill="none"
        stroke="#4a2f26"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <rect x="-1" y="-1" width="62" height="62" fill="none" stroke="#4a2f26" strokeWidth="1.8" />
    </svg>
  )
}

const BLOSSOMS: [number, number, number][] = [
  [14, 14, 3.4],
  [27, 24, 3],
  [41, 31, 3.6],
  [20, 8, 2.4],
  [49, 21, 2.6]
]

function Plum() {
  return (
    <svg className={styles.plum} viewBox="0 0 60 50" aria-hidden="true">
      <path
        d="M60 40 C44 38 38 30 26 24 S10 14 6 8"
        fill="none"
        stroke="#3a2a22"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M38 31 C42 24 46 22 52 19 M26 24 C24 18 22 14 20 9 M44 35 C48 40 52 42 56 43"
        fill="none"
        stroke="#3a2a22"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {BLOSSOMS.map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <circle
              key={a}
              cx={x + Math.sin((a * Math.PI) / 180) * r * 0.62}
              cy={y - Math.cos((a * Math.PI) / 180) * r * 0.62}
              r={r * 0.5}
              fill="var(--muse-color-accent)"
            />
          ))}
          <circle cx={x} cy={y} r={r * 0.22} fill="#f1c85c" />
        </g>
      ))}
    </svg>
  )
}

export function Chinese({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <svg className={styles.mountains} viewBox="0 0 100 44" preserveAspectRatio="none">
          <circle cx="58" cy="15" r="7.5" fill="var(--muse-color-accent)" opacity="0.88" />
          <path
            d="M0 30 Q10 14 20 24 T40 14 T62 26 T82 18 T100 24 V44 H0Z"
            fill="#8a867b"
            opacity="0.5"
          />
          <ellipse cx="30" cy="27" rx="30" ry="3" fill="#f3ead7" opacity="0.8" />
          <path
            d="M0 36 Q14 20 28 32 T54 22 T78 34 T100 28 V44 H0Z"
            fill="#55524a"
            opacity="0.75"
          />
          <ellipse cx="72" cy="33" rx="28" ry="3" fill="#f3ead7" opacity="0.75" />
          <path d="M0 44 V38 Q18 30 34 38 T70 34 T100 40 V44Z" fill="#26241f" opacity="0.92" />
        </svg>
        <Lattice />

        <h4 className={styles.title}>Ink &amp; Mountain</h4>
        <p className={styles.sub}>NOTES ON LANDSCAPE PAINTING</p>
        <p className={styles.lede}>
          Mist first, then <mark>the mountain</mark>.
        </p>
        <ul className={styles.list}>
          {ITEMS.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>

        <div className={styles.vertical}>山水笔记</div>
        <span className={styles.chop}>墨</span>
        <Plum />
        <div className={styles.sticky}>Ink, then tea.</div>
      </div>
    </div>
  )
}
