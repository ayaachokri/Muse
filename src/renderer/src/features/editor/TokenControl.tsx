import { useId, useState, type ReactNode } from 'react'
import { FONT_CHOICES, type OverrideOnlyDef, type TokenDef } from '@shared/model/tokenCatalog'
import { validateOverride } from '@shared/model/noteStyle'
import type { ContrastNote } from '../../themes/inspector'
import { firstFamily } from '../../themes/toCssVars'
import { PAGE_UNIT_PX } from '../../themes/noteTheme'
import styles from './TokenControl.module.css'

type Def = TokenDef | OverrideOnlyDef

const fmt = (n: number): string => String(Math.round(n * 1000) / 1000)

/** '#abc' → '#aabbcc'. A native colour input needs exactly #rrggbb. */
export function toColorInput(value: string): string {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim())
  if (!m) return '#000000'
  let h = m[1] as string
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('')
  return `#${h.slice(0, 6).toLowerCase()}`
}

/** What a length or number reads as to a person: cqw is shown in pixels, as the page draws it. */
export function displayValue(def: Def, value: string): string {
  const spec = def.spec
  const n = parseFloat(value)
  if (!Number.isFinite(n)) return value
  if (spec.kind === 'length' && spec.unit === 'cqw') return `${Math.round(n * PAGE_UNIT_PX)}px`
  if (spec.kind === 'length') return `${fmt(n)}em`
  return fmt(n)
}

/** The stored form of a slider position. */
export function storedValue(def: Def, n: number): string {
  const spec = def.spec
  if (spec.kind === 'length') return `${fmt(n)}${spec.unit}`
  return fmt(n)
}

function HexField({ value, onCommit }: { value: string; onCommit: (hex: string) => void }) {
  // The parent re-keys this on every external change, so the draft always starts from the truth.
  const [draft, setDraft] = useState(value)
  const valid = draft === value || /^#[0-9a-f]{6}$/i.test(draft)
  return (
    <input
      className={styles.hex}
      type="text"
      value={draft}
      spellCheck={false}
      autoComplete="off"
      aria-label="Hex colour"
      aria-invalid={valid ? 'false' : 'true'}
      maxLength={7}
      onChange={(e) => {
        const next = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`
        setDraft(next)
        if (/^#[0-9a-f]{6}$/i.test(next)) onCommit(next.toLowerCase())
      }}
      onBlur={() => setDraft(value)}
    />
  )
}

/**
 * One row of the customization panel. What it shows is decided by the token's spec, so it can
 * only ever offer values the main process will accept.
 */
export function TokenControl({
  def,
  value,
  customized,
  onChange,
  onReset,
  swatches,
  note
}: {
  def: Def
  /** What the page uses right now (the preset's value unless the person changed it). */
  value: string
  customized: boolean
  onChange: (value: string) => void
  onReset: () => void
  swatches?: readonly string[]
  note?: ContrastNote | null
}) {
  const id = useId()
  const spec = def.spec
  let control: ReactNode = null

  if (spec.kind === 'color') {
    control = (
      <>
        <input
          id={id}
          className={styles.color}
          type="color"
          value={toColorInput(value)}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
        />
        <HexField key={value} value={toColorInput(value)} onCommit={onChange} />
        {swatches && swatches.length > 0 && (
          <span className={styles.swatches}>
            {swatches.map((c) => (
              <button
                key={c}
                type="button"
                className={styles.swatch}
                style={{ background: c }}
                aria-label={`Use ${c}`}
                title={c}
                onClick={() => onChange(c)}
              />
            ))}
          </span>
        )}
      </>
    )
  } else if (spec.kind === 'length' || spec.kind === 'number') {
    const n = parseFloat(value)
    if (spec.kind === 'number' && spec.step === 100) {
      const weights: number[] = []
      for (let w = spec.min; w <= spec.max; w += spec.step) weights.push(w)
      control = (
        <select
          id={id}
          className={styles.select}
          value={String(n)}
          onChange={(e) => onChange(e.target.value)}
        >
          {!weights.includes(n) && <option value={String(n)}>{fmt(n)}</option>}
          {weights.map((w) => (
            <option key={w} value={String(w)}>
              {w}
            </option>
          ))}
        </select>
      )
    } else {
      control = (
        <>
          <input
            id={id}
            className={styles.range}
            type="range"
            min={spec.min}
            max={spec.max}
            step={spec.step}
            value={Number.isFinite(n) ? n : spec.min}
            aria-valuetext={displayValue(def, value)}
            onChange={(e) => onChange(storedValue(def, parseFloat(e.target.value)))}
          />
          <output className={styles.out} htmlFor={id}>
            {displayValue(def, value)}
          </output>
        </>
      )
    }
  } else if (spec.kind === 'font') {
    const current = FONT_CHOICES.find((f) => f.name === firstFamily(value))
    control = (
      <select
        id={id}
        className={styles.select}
        value={current?.stack ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {!current && (
          <option value="" disabled>
            {firstFamily(value)}
          </option>
        )}
        {FONT_CHOICES.map((f) => (
          <option key={f.name} value={f.stack} style={{ fontFamily: f.stack }}>
            {f.name}
          </option>
        ))}
      </select>
    )
  } else if (spec.kind === 'enum') {
    const isGlyph = def.path === 'decor.bullet'
    if (isGlyph || spec.options.length <= 5) {
      control = (
        <span
          className={isGlyph ? styles.glyphs : styles.segmented}
          role="group"
          aria-label={def.label}
        >
          {spec.options.map((o) => (
            <button
              key={o}
              type="button"
              className={isGlyph ? styles.glyph : styles.seg}
              aria-pressed={o === value}
              aria-label={isGlyph ? `Bullet ${o.replaceAll('"', '')}` : undefined}
              onClick={() => onChange(o)}
            >
              {isGlyph ? o.replaceAll('"', '') : o.replaceAll('-', ' ')}
            </button>
          ))}
        </span>
      )
    } else {
      control = (
        <select
          id={id}
          className={styles.select}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {!spec.options.includes(value) && <option value={value}>{value}</option>}
          {spec.options.map((o) => (
            <option key={o} value={o}>
              {o.replaceAll('-', ' ')}
            </option>
          ))}
        </select>
      )
    }
  }

  return (
    <div className={styles.row} data-customized={customized ? 'true' : undefined}>
      <label className={styles.label} htmlFor={id}>
        {def.label}
        {customized && (
          <span
            className={styles.dot}
            role="img"
            aria-label="changed by you"
            title="Changed by you"
          />
        )}
      </label>
      <div className={styles.control}>{control}</div>
      {customized ? (
        <button
          type="button"
          className={styles.reset}
          aria-label={`Reset ${def.label}`}
          title="Back to the aesthetic’s value"
          onClick={onReset}
        >
          ↺
        </button>
      ) : (
        <span className={styles.resetSlot} aria-hidden="true" />
      )}
      {note && (
        <p className={styles.note} data-level={note.level}>
          {note.text}
        </p>
      )}
    </div>
  )
}

/** Exported so tests can check every control's value is something the validator accepts. */
export const isAcceptable = (path: string, value: string): boolean =>
  validateOverride(path, value) === null
