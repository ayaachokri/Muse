import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Forest.module.css'

const P0 = [46, 138] as const
const P1 = [38, 70] as const
const P2 = [62, 6] as const

function onStem(t: number) {
  const u = 1 - t
  const x = u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0]
  const y = u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]
  const dx = 2 * u * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0])
  const dy = 2 * u * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1])
  return { x, y, deg: (Math.atan2(dy, dx) * 180) / Math.PI }
}

const LEAFLETS = Array.from({ length: 15 }, (_, i) => {
  const t = 0.1 + i * 0.058
  return { i, t, len: 27 * (1 - t * 0.72), ...onStem(t) }
})

/** A hand-built pressed fern: every leaflet is placed along a curved stem. */
function Fern() {
  const stem = `M${P0[0]} ${P0[1]} Q${P1[0]} ${P1[1]} ${P2[0]} ${P2[1]}`
  const tipLabel = LEAFLETS[6]!
  const midLabel = onStem(0.42)
  const soriLeaf = LEAFLETS[4]!
  return (
    <svg className={styles.fern} viewBox="-44 0 154 146" aria-hidden="true">
      <path
        d={stem}
        fill="none"
        stroke="var(--muse-color-accent-2)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {LEAFLETS.map(({ i, x, y, deg, len }) =>
        [-1, 1].map((side) => (
          <g
            key={`${i}-${side}`}
            transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(deg + side * 64).toFixed(1)})`}
          >
            <ellipse
              cx={len / 2}
              cy="0"
              rx={len / 2}
              ry={len * 0.19}
              fill={
                i % 2
                  ? 'var(--muse-color-accent)'
                  : 'color-mix(in srgb, var(--muse-color-accent) 72%, var(--muse-color-heading))'
              }
              stroke="color-mix(in srgb, var(--muse-color-heading) 70%, black)"
              strokeWidth="0.5"
            />
            <line
              x1="0"
              y1="0"
              x2={len * 0.95}
              y2="0"
              stroke="color-mix(in srgb, var(--muse-color-heading) 55%, black)"
              strokeWidth="0.45"
            />
            {side === -1 && i >= 3 && i <= 8 && (
              <g fill="var(--muse-color-accent-2)">
                <circle cx={len * 0.35} cy={len * 0.07} r="0.9" />
                <circle cx={len * 0.55} cy={len * 0.07} r="0.9" />
                <circle cx={len * 0.75} cy={len * 0.06} r="0.8" />
              </g>
            )}
          </g>
        ))
      )}
      <g fill="var(--muse-color-accent-2)">
        <circle cx="52" cy="126" r="2.6" />
        <circle cx="58" cy="122" r="2" />
        <circle cx="49" cy="120" r="1.8" />
      </g>

      {/* numbered leader lines */}
      <g stroke="var(--muse-color-text-muted)" strokeWidth="0.5" fill="none">
        <path d={`M${midLabel.x - 2} ${midLabel.y} L-32 ${midLabel.y}`} />
        <path d={`M${tipLabel.x - 14} ${tipLabel.y - 14} L-32 ${tipLabel.y - 14}`} />
        <path d={`M${soriLeaf.x - 16} ${soriLeaf.y - 12} L-32 ${soriLeaf.y + 6}`} />
      </g>
      {[
        [midLabel.y, '1', 'frond'],
        [tipLabel.y - 14, '2', 'pinna'],
        [soriLeaf.y + 6, '3', 'sori']
      ].map(([y, n, label]) => (
        <g key={n as string}>
          <circle
            cx="-36"
            cy={y as number}
            r="3.6"
            fill="var(--muse-color-page-bg)"
            stroke="var(--muse-color-text-muted)"
            strokeWidth="0.6"
          />
          <text x="-36" y={(y as number) + 1.6} textAnchor="middle" className={styles.num}>
            {n}
          </text>
          <text x="-42" y={(y as number) + 9} className={styles.leader}>
            {label}
          </text>
        </g>
      ))}
    </svg>
  )
}

/** Deterministic torn-paper edge as a CSS polygon (percent coordinates). */
function tornEdge(): string {
  const top = Array.from(
    { length: 41 },
    (_, i) => `${(i * 2.5).toFixed(1)}% ${(((i * 37) % 5) * 0.3 + (i % 2) * 0.5).toFixed(2)}%`
  )
  const bottom = Array.from(
    { length: 41 },
    (_, i) =>
      `${(100 - i * 2.5).toFixed(1)}% ${(100 - (((i * 53) % 5) * 0.3 + (i % 2) * 0.5)).toFixed(2)}%`
  )
  return `polygon(${[...top, ...bottom].join(',')})`
}
const TORN = tornEdge()

const ITEMS = ['Count the fronds', 'Press a maple leaf', 'Owl at dusk']

export function Forest({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page} style={{ clipPath: TORN }}>
        <h4 className={styles.title}>Field Notes</h4>
        <p className={styles.sub}>Hollow Oak Trail · October</p>

        <p className={styles.card}>
          FIG. 2 · POLYSTICHUM
          <br />
          SWORD FERN
        </p>
        <p className={styles.lede}>
          After rain the <mark>whole slope</mark> smelled of moss.
        </p>
        <ul className={styles.list}>
          {ITEMS.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>

        <Fern />
        <p className={styles.hand}>
          curled up tight
          <br />
          when it&rsquo;s young!
        </p>

        <div className={styles.tag}>
          <span className={styles.hole} />
          Mushrooms
          <br />
          after rain
        </div>
        <div className={styles.sign}>
          <i />
          HOLLOW OAK TRAIL &nbsp;→
          <i />
        </div>
      </div>
    </div>
  )
}
