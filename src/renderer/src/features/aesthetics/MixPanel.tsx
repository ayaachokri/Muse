import type { CSSProperties } from 'react'
import type { TokenMap } from '@shared/model/tokens'
import { Button } from '../../design-system'
import { HEADING_FONTS, fontFactor, scaleCqw } from '../../themes/fonts'
import { resetTokens, withReadableText } from '../../themes/resolve'
import type { AestheticPreset } from '../../themes/types'
import styles from './Studio.module.css'

const HIGHLIGHTS = [
  { name: 'Marker yellow', value: '#ffe066' },
  { name: 'Coral', value: '#ff9e8a' },
  { name: 'Mint', value: '#a8e6cf' },
  { name: 'Sky', value: '#9fd3ff' },
  { name: 'Lilac', value: '#d7b8ff' }
]
const STICKIES = [
  { name: 'Paper yellow', value: '#ffe680' },
  { name: 'Rose', value: '#ffc8d7' },
  { name: 'Forest green', value: '#9fcf95' },
  { name: 'Sky', value: '#b9ddf5' },
  { name: 'Lilac', value: '#dccdf7' }
]

const GROUPS = {
  font: ['font.h1.family', 'font.h1.size'],
  highlight: ['color.highlight', 'color.highlight-text'],
  sticky: ['object.sticky.bg', 'object.sticky.text']
}
const has = (o: TokenMap, paths: string[]) => paths.some((p) => o[p] !== undefined)

function Reset({ show, label, onClick }: { show: boolean; label: string; onClick: () => void }) {
  if (!show) return null
  return (
    <button
      type="button"
      className={styles.reset}
      onClick={onClick}
      aria-label={`Reset ${label} to the aesthetic's own`}
    >
      ↺ reset
    </button>
  )
}

export function MixPanel({
  aesthetic,
  baseTokens,
  tokens,
  overrides,
  onChange
}: {
  aesthetic: AestheticPreset
  /** The aesthetic alone, without the user's changes. */
  baseTokens: Record<string, string>
  /** What the specimen currently shows (aesthetic + changes). */
  tokens: Record<string, string>
  overrides: TokenMap
  onChange: (next: TokenMap) => void
}) {
  const count = Object.values(GROUPS).filter((paths) => has(overrides, paths)).length
  const baseFactor = fontFactor(baseTokens['font.h1.family'] ?? '')
  const set = (patch: TokenMap) => onChange(withReadableText({ ...overrides, ...patch }))
  const reset = (paths: string[]) => onChange(withReadableText(resetTokens(overrides, paths)))

  return (
    <section className={styles.panel} aria-labelledby="mix-title">
      <div className={styles.titleRow}>
        <h2 id="mix-title" className={styles.mixTitle}>
          Mix it
        </h2>
        <span className={styles.preview}>Preview only · not saved</span>
      </div>
      <p className={styles.tagline}>
        Presets are a starting point. Change a detail and it stays when you pick another aesthetic.
      </p>

      <fieldset className={styles.field}>
        <legend>
          Heading font{' '}
          <Reset
            show={has(overrides, GROUPS.font)}
            label="heading font"
            onClick={() => reset(GROUPS.font)}
          />
        </legend>
        <div className={styles.fonts}>
          {HEADING_FONTS.map((f) => {
            const active = overrides['font.h1.family'] === f.stack
            return (
              <button
                key={f.name}
                type="button"
                aria-pressed={active}
                className={styles.fontChip}
                style={{ fontFamily: f.stack } as CSSProperties}
                onClick={() =>
                  set({
                    'font.h1.family': f.stack,
                    'font.h1.size': scaleCqw(
                      baseTokens['font.h1.size'] ?? '8cqw',
                      f.factor / baseFactor
                    )
                  })
                }
              >
                <span>Aa</span>
                <small>{f.name}</small>
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className={styles.field}>
        <legend>
          Highlight color{' '}
          <Reset
            show={has(overrides, GROUPS.highlight)}
            label="highlight color"
            onClick={() => reset(GROUPS.highlight)}
          />
        </legend>
        <Swatches
          items={HIGHLIGHTS}
          current={overrides['color.highlight']}
          shown={tokens['color.highlight'] ?? '#ffe066'}
          label="Highlight"
          onPick={(v) => set({ 'color.highlight': v })}
        />
      </fieldset>

      <fieldset className={styles.field}>
        <legend>
          Sticky note color{' '}
          <Reset
            show={has(overrides, GROUPS.sticky)}
            label="sticky note color"
            onClick={() => reset(GROUPS.sticky)}
          />
        </legend>
        <Swatches
          items={STICKIES}
          current={overrides['object.sticky.bg']}
          shown={tokens['object.sticky.bg'] ?? '#ffe680'}
          label="Sticky note"
          onPick={(v) => set({ 'object.sticky.bg': v })}
        />
      </fieldset>

      <div className={styles.foot}>
        <span>
          {count === 0
            ? `Showing ${aesthetic.name} exactly as designed.`
            : `${count} ${count === 1 ? 'change' : 'changes'} applied — kept when you switch aesthetics.`}
        </span>
        <Button variant="secondary" size="sm" disabled={count === 0} onClick={() => onChange({})}>
          Start fresh
        </Button>
      </div>
    </section>
  )
}

function Swatches({
  items,
  current,
  shown,
  label,
  onPick
}: {
  items: { name: string; value: string }[]
  current: string | undefined
  shown: string
  label: string
  onPick: (value: string) => void
}) {
  return (
    <div className={styles.swatches}>
      {items.map((s) => (
        <button
          key={s.value}
          type="button"
          aria-pressed={current === s.value}
          aria-label={`${label}: ${s.name}`}
          title={s.name}
          className={styles.swatch}
          style={{ background: s.value }}
          onClick={() => onPick(s.value)}
        />
      ))}
      <label className={styles.custom} title="Pick any color">
        <input
          type="color"
          aria-label={`${label}: custom color`}
          value={/^#[0-9a-f]{6}$/i.test(shown) ? shown : '#ffe066'}
          onChange={(e) => onPick(e.target.value)}
        />
        <span>custom</span>
      </label>
    </div>
  )
}
