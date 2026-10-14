import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import { SPRITES, SPRITE_COLORS, type SpriteName } from './sprites'
import styles from './PixelRetro.module.css'

function Sprite({ name, className }: { name: SpriteName; className?: string }) {
  return (
    <svg viewBox="0 0 8 8" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {SPRITES[name].flatMap((row, y) =>
        [...row].map((c, x) =>
          c !== '.' ? (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={SPRITE_COLORS[c]} />
          ) : null
        )
      )}
    </svg>
  )
}

const SLOTS: (SpriteName | null)[] = [
  'sword',
  'potion',
  'key',
  'scroll',
  'heart',
  'coin',
  null,
  null
]
const QUESTS: [string, boolean][] = [
  ['Collect 3 gold coins', true],
  ['Rescue the party', false],
  ['Save at the inn', false]
]

export function PixelRetro({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div
        className={styles.page}
        data-pattern={tokens['page.pattern']}
        data-frame={tokens['decor.frame']}
      >
        <div className={styles.hud}>
          <div className={styles.hp}>
            <span className={styles.tag}>HP</span>
            <span className={styles.bar}>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} data-full={i < 8 ? 'true' : undefined} />
              ))}
            </span>
          </div>
          <div className={styles.stats}>
            <Sprite name="coin" className={styles.coin} />
            <span className={styles.tag}>x012</span>
            <span className={styles.tag}>LV 03</span>
          </div>
        </div>

        <h4 className={styles.title}>QUEST LOG</h4>
        <p className={styles.sub}>World 3 — The Deadlock Dragon</p>
        <div className={styles.sticky}>LEVEL UP!</div>

        <p className={styles.section}>ITEMS</p>
        <div className={styles.grid}>
          {SLOTS.map((s, i) => (
            <div key={i} className={styles.slot}>
              {s && <Sprite name={s} className={styles.sprite} />}
            </div>
          ))}
        </div>

        <ul className={styles.quests}>
          {QUESTS.map(([q, done]) => (
            <li key={q} data-done={done ? 'true' : undefined}>
              <span className={styles.check} />
              {q}
            </li>
          ))}
        </ul>

        <div className={styles.dialog}>
          <span className={styles.speaker}>SAGE</span>
          <p>
            Deadlock needs <mark>four conditions</mark>, hero.
          </p>
          <span className={styles.next}>▼</span>
        </div>
      </div>
    </div>
  )
}
