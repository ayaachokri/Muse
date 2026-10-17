import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Kawaii.module.css'

function CloudFriend({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 110 80" aria-hidden="true">
      <g fill="#fff" stroke="var(--muse-color-accent)" strokeWidth="3" strokeLinejoin="round">
        <circle cx="32" cy="50" r="20" />
        <circle cx="56" cy="38" r="25" />
        <circle cx="80" cy="50" r="20" />
        <rect x="32" y="50" width="48" height="20" />
      </g>
      <rect x="30" y="52" width="52" height="16" fill="#fff" />
      <circle cx="46" cy="50" r="3" fill="#4b3a6b" />
      <circle cx="66" cy="50" r="3" fill="#4b3a6b" />
      <ellipse cx="40" cy="58" rx="5" ry="3.2" fill="#ffb3d1" />
      <ellipse cx="72" cy="58" rx="5" ry="3.2" fill="#ffb3d1" />
      <path
        d="M51 57q5 5 10 0"
        fill="none"
        stroke="#4b3a6b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function Landscape() {
  return (
    <svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="kw-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bde7f5" />
          <stop offset="1" stopColor="#ffe3ee" />
        </linearGradient>
      </defs>
      <rect width="100" height="80" fill="url(#kw-sky)" />
      <circle cx="74" cy="22" r="10" fill="#ffd479" />
      <g fill="#fff" opacity="0.95">
        <circle cx="22" cy="24" r="6" />
        <circle cx="30" cy="21" r="8" />
        <circle cx="39" cy="25" r="6" />
        <rect x="22" y="24" width="17" height="7" />
      </g>
      <ellipse cx="30" cy="84" rx="62" ry="30" fill="#a7ddb7" />
      <ellipse cx="82" cy="88" rx="48" ry="26" fill="#bfe8c8" />
      <g>
        <circle cx="52" cy="58" r="2.6" fill="#ff9ec7" />
        <circle cx="62" cy="64" r="2.2" fill="#fff" />
        <circle cx="42" cy="66" r="2.2" fill="#ffd479" />
      </g>
    </svg>
  )
}

const ITEMS: [string, boolean][] = [
  ['Cloud watching', true],
  ['Cinnamon rolls', false],
  ['Nap with the cat', false]
]

export function Kawaii({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <span className={`${styles.tape} ${styles.tapeA}`} />
        <span className={`${styles.tape} ${styles.tapeB}`} />

        <h4 className={styles.title}>Dream Journal</h4>
        <p className={styles.sub}>little things that felt good ♡</p>

        <p className={styles.lede}>
          Today was <mark>soft and slow</mark>, just how I like it.
        </p>

        <figure className={styles.polaroid}>
          <span className={styles.pTape} />
          <Landscape />
          <figcaption>nap time!</figcaption>
        </figure>
        <p className={styles.note}>my happy place ↑</p>

        <ul className={styles.list}>
          {ITEMS.map(([text, done]) => (
            <li key={text} data-done={done ? 'true' : undefined}>
              <span className={styles.heart} />
              {text}
            </li>
          ))}
        </ul>

        <CloudFriend className={styles.cloud} />
        <svg className={styles.star} viewBox="0 0 50 50" aria-hidden="true">
          <path
            d="M25 3l6.2 14.2 15.3 1.5-11.6 10.2 3.4 15L25 36l-13.3 7.9 3.4-15L3.5 18.7l15.3-1.5z"
            fill="#ffe08a"
            stroke="#fff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <div className={styles.sticky}>Be gentle today ♡</div>
      </div>
    </div>
  )
}
