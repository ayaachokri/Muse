import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Trainer.module.css'

/** Original creature designs (simple shapes). `seen` ones are drawn in colour, the rest as silhouettes. */
function Creature({ kind, seen }: { kind: number; seen: boolean }) {
  const dark = '#2b2f3e'
  if (kind === 0)
    return (
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <ellipse
          cx="22"
          cy="9"
          rx="4"
          ry="8"
          transform="rotate(-22 22 9)"
          fill={seen ? '#3f9a3c' : dark}
        />
        <ellipse
          cx="32"
          cy="8"
          rx="4"
          ry="9"
          transform="rotate(18 32 8)"
          fill={seen ? '#56b24a' : dark}
        />
        <circle cx="30" cy="35" r="21" fill={seen ? '#78c564' : dark} />
        <circle cx="12" cy="24" r="5" fill={seen ? '#78c564' : dark} />
        <circle cx="48" cy="24" r="5" fill={seen ? '#78c564' : dark} />
        {seen && (
          <>
            <ellipse cx="30" cy="42" rx="12" ry="9" fill="#c9eeb8" />
            <circle cx="22" cy="33" r="4.4" fill="#fff" />
            <circle cx="38" cy="33" r="4.4" fill="#fff" />
            <circle cx="23" cy="34" r="2.2" fill="#1e2230" />
            <circle cx="37" cy="34" r="2.2" fill="#1e2230" />
            <path
              d="M26 44q4 3 8 0"
              fill="none"
              stroke="#1e2230"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    )
  if (kind === 1)
    return (
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <rect x="9" y="14" width="42" height="36" rx="16" fill={seen ? '#9aa3b2' : dark} />
        <rect x="14" y="48" width="10" height="7" rx="3" fill={seen ? '#7d8696' : dark} />
        <rect x="36" y="48" width="10" height="7" rx="3" fill={seen ? '#7d8696' : dark} />
        {seen && (
          <>
            <circle cx="21" cy="26" r="2.4" fill="#7d8696" />
            <circle cx="42" cy="38" r="3" fill="#7d8696" />
            <circle cx="30" cy="31" r="7.5" fill="#ffe14d" />
            <circle cx="31" cy="31" r="3.4" fill="#1e2230" />
            <path d="M18 14l4-7 4 7M34 14l4-7 4 7" fill="#9aa3b2" />
          </>
        )}
      </svg>
    )
  if (kind === 2)
    return (
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <path d="M30 6 C46 24 50 34 50 40 A20 20 0 0 1 10 40 C10 34 14 24 30 6Z" fill={dark} />
      </svg>
    )
  if (kind === 3)
    return (
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <path d="M18 8l-4 14M42 8l4 14" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        <circle cx="14" cy="7" r="3" fill={dark} />
        <circle cx="46" cy="7" r="3" fill={dark} />
        <ellipse cx="30" cy="38" rx="22" ry="17" fill={dark} />
      </svg>
    )
  if (kind === 4)
    return (
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="36" r="18" fill={dark} />
        <path d="M14 22 Q8 6 24 14ZM46 22 Q52 6 36 14Z" fill={dark} />
        <path
          d="M48 40 q10 -2 8 -14"
          fill="none"
          stroke={dark}
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
    )
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <path d="M12 46 C6 30 16 12 30 12 S54 30 48 46 Q30 56 12 46Z" fill={dark} />
      <path d="M22 14 L18 4 M38 14 L42 4" stroke={dark} strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

const CARDS: { name: string; seen: boolean }[] = [
  { name: 'Mossling', seen: true },
  { name: 'Pebbit', seen: true },
  { name: '???', seen: false },
  { name: '???', seen: false },
  { name: '???', seen: false },
  { name: '???', seen: false }
]

const BADGE_SHAPES = ['circle', 'hex', 'star', 'drop', 'leaf', 'diamond', 'square', 'ring']

function Badge({ shape, on }: { shape: string; on: boolean }) {
  const fill = on ? 'var(--muse-color-accent-2)' : 'none'
  const stroke = on ? '#1e2230' : 'rgb(30 34 48 / 0.35)'
  const common = { fill, stroke, strokeWidth: 2.4, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true">
      {shape === 'circle' && (
        <circle cx="15" cy="15" r="11" {...common} fill={on ? '#e3350d' : 'none'} />
      )}
      {shape === 'hex' && <path d="M15 3l10 6v12l-10 6-10-6V9z" {...common} />}
      {shape === 'star' && (
        <path
          d="M15 3l3.6 8 8.4.8-6.4 5.6 2 8.4L15 21.4 7.4 25.8l2-8.4L3 11.8l8.4-.8z"
          {...common}
          fill={on ? '#ffde00' : 'none'}
        />
      )}
      {shape === 'drop' && (
        <path d="M15 3c7 8 9 12 9 15a9 9 0 0 1-18 0c0-3 2-7 9-15z" {...common} />
      )}
      {shape === 'leaf' && <path d="M5 25C5 11 13 5 25 5c0 12-6 20-20 20z" {...common} />}
      {shape === 'diamond' && <path d="M15 3l11 12-11 12L4 15z" {...common} />}
      {shape === 'square' && <rect x="5" y="5" width="20" height="20" rx="4" {...common} />}
      {shape === 'ring' && <circle cx="15" cy="15" r="10" {...common} strokeWidth={4} />}
    </svg>
  )
}

export function Trainer({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <div className={styles.head}>
          <h4 className={styles.title}>FIELD JOURNAL</h4>
          <p className={styles.sub}>day 12 · route 3</p>
        </div>
        <span className={styles.seam} />
        <span className={styles.button} />

        <div className={styles.grid}>
          {CARDS.map((c, i) => (
            <div key={i} className={styles.card} data-seen={c.seen ? 'true' : undefined}>
              <span className={styles.no}>No. {String(i + 1).padStart(3, '0')}</span>
              <Creature kind={i} seen={c.seen} />
              <b>{c.name}</b>
            </div>
          ))}
        </div>

        <div className={styles.case}>
          <span className={styles.caseLabel}>BADGES 3/8</span>
          {BADGE_SHAPES.map((s, i) => (
            <Badge key={s} shape={s} on={i < 3} />
          ))}
        </div>
        <div className={styles.sticky}>Found 2 of 6</div>
      </div>
    </div>
  )
}
