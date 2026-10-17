import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Y2K.module.css'

function Cursor({ className }: { className?: string }) {
  // 12×19 pixel arrow
  const rows = [
    'K...........',
    'KK..........',
    'KWK.........',
    'KWWK........',
    'KWWWK.......',
    'KWWWWK......',
    'KWWWWWK.....',
    'KWWWWWWK....',
    'KWWWWWWWK...',
    'KWWWWWWWWK..',
    'KWWWWWKKKKK.',
    'KWWKWWK.....',
    'KWK.KWWK....',
    'KK..KWWK....',
    'K....KWWK...',
    '.....KWWK...',
    '......KK....'
  ]
  return (
    <svg className={className} viewBox="0 0 12 17" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === '.' ? null : (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill={c === 'K' ? '#111' : '#fff'}
            />
          )
        )
      )}
    </svg>
  )
}

function Burst({ className }: { className?: string }) {
  const pts = Array.from({ length: 24 }, (_, i) => {
    const r = i % 2 === 0 ? 48 : 36
    const a = (i / 24) * Math.PI * 2
    return `${50 + r * Math.sin(a)},${50 - r * Math.cos(a)}`
  }).join(' ')
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <polygon
        points={pts}
        fill="#fff35c"
        stroke="var(--muse-color-accent)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <text
        x="50"
        y="58"
        textAnchor="middle"
        fontFamily="'Michroma', sans-serif"
        fontSize="19"
        fill="var(--muse-color-accent)"
      >
        NEW!
      </text>
    </svg>
  )
}

const ITEMS = ['Burn the mixtape', 'Buy glitter gel pens', 'Learn HTML (finally)']

export function Y2K({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <div className={`${styles.win} ${styles.winA}`}>
          <div className={styles.bar}>
            <span className={styles.barTitle}>diary.txt</span>
            <span className={styles.btns}>
              <i>_</i>
              <i>□</i>
              <i>×</i>
            </span>
          </div>
          <div className={styles.body}>
            <h4 className={styles.title}>CYBER DIARY</h4>
            <p className={styles.sub}>saved 11:59 pm</p>
            <p className={styles.lede}>
              Tonight I <mark>logged on</mark> at eight.
            </p>
            <ul className={styles.list}>
              {ITEMS.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className={`${styles.win} ${styles.winB}`}>
          <div className={styles.bar}>
            <span className={styles.barTitle}>save.exe</span>
            <span className={styles.btns}>
              <i>×</i>
            </span>
          </div>
          <div className={styles.body}>
            <p className={styles.dl}>Saving memories… 87%</p>
            <span className={styles.progress}>
              {Array.from({ length: 18 }, (_, i) => (
                <i key={i} data-on={i < 15 ? 'true' : undefined} />
              ))}
            </span>
          </div>
        </div>

        <div className={styles.cd}>
          <span className={styles.cdHole} />
        </div>
        <Burst className={styles.burst} />
        <Cursor className={styles.cursor} />
        <div className={styles.sticky}>to do: mixtape</div>
      </div>
    </div>
  )
}
