import { useId, type ReactElement, type ReactNode } from 'react'
import { FONT_CHOICES } from '@shared/model/tokenCatalog'
import type { ObjectStyle, SceneObject } from '@shared/model/objects'
import { DockTabs } from '../editor/DockTabs'
import type { DockMode } from '../editor/useAppearance'
import dock from '../editor/AppearanceTray.module.css'
import { selectionTraits, sharedStyle, type ImagePatch, type StylePatch } from './objectsState'
import { INK_COLOURS, PAPER_COLOURS } from './palette'
import styles from './ObjectsPanel.module.css'

const SHADOWS = [
  { value: 'none', label: 'None' },
  { value: 'soft', label: 'Soft' },
  { value: 'lifted', label: 'Lifted' },
  { value: 'hard', label: 'Hard' }
] as const
const STROKES = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'double', label: 'Double' }
] as const
const FITS = [
  { value: 'cover', label: 'Fill' },
  { value: 'contain', label: 'Whole' },
  { value: 'fill', label: 'Stretch' }
] as const
const FRAMES = [
  { value: 'none', label: 'None' },
  { value: 'polaroid', label: 'Polaroid' },
  { value: 'tape', label: 'Outline' },
  { value: 'rounded', label: 'Rounded' }
] as const
const ALIGNS = [
  { value: 'left', label: 'Align left' },
  { value: 'center', label: 'Align centre' },
  { value: 'right', label: 'Align right' }
] as const
const STYLE_KEYS: ReadonlyArray<keyof ObjectStyle> = [
  'fill',
  'stroke',
  'strokeWidth',
  'strokeStyle',
  'shadow',
  'radius',
  'textColor',
  'font',
  'fontSize',
  'textAlign'
]

const hex = (v: unknown): string | undefined =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined

/** A labelled compartment, like the printed labels on the rest of the dock. */
function Field({
  label,
  children,
  wide
}: {
  label: string
  children: ReactNode
  wide?: boolean
}): ReactElement {
  return (
    <div className={`${styles.field} ${wide ? styles.wide2 : ''}`} role="group" aria-label={label}>
      <span className={styles.cap}>{label}</span>
      {children}
    </div>
  )
}

/** Colour chips, a way back to "let the aesthetic decide", and any colour at all. */
function Colour({
  label,
  colours,
  value,
  onPick,
  fallback,
  wide
}: {
  wide?: boolean
  label: string
  colours: ReadonlyArray<{ name: string; hex: string }>
  value: unknown
  onPick: (hex: string | null) => void
  fallback: string
}): ReactElement {
  const current = hex(value)
  const unset = value === undefined
  return (
    <Field label={label} wide={wide}>
      <div className={styles.chips}>
        <button
          type="button"
          className={`${styles.chip} ${styles.auto}`}
          aria-pressed={unset}
          aria-label={`${label}: follow the aesthetic`}
          title="Follow the aesthetic"
          onClick={() => onPick(null)}
        />
        {colours.map((c) => (
          <button
            key={c.hex}
            type="button"
            className={styles.chip}
            style={{ background: c.hex }}
            aria-pressed={current === c.hex}
            aria-label={`${label}: ${c.name}`}
            title={c.name}
            onClick={() => onPick(c.hex)}
          />
        ))}
        <input
          type="color"
          className={styles.custom}
          aria-label={`${label}: any colour`}
          title="Any colour"
          value={current ?? fallback}
          onChange={(e) => onPick(e.target.value.toLowerCase())}
        />
      </div>
    </Field>
  )
}

function Segments<T extends string>({
  label,
  options,
  value,
  onPick,
  wide
}: {
  wide?: boolean
  label: string
  options: ReadonlyArray<{ value: T; label: string }>
  value: unknown
  onPick: (v: T) => void
}): ReactElement {
  return (
    <Field label={label} wide={wide}>
      <div className={styles.segs}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={styles.seg}
            aria-pressed={value === o.value}
            onClick={() => onPick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Field>
  )
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  unit,
  onChange
}: {
  label: string
  min: number
  max: number
  step: number
  value: number | 'mixed' | undefined
  unit: string
  onChange: (v: number) => void
}): ReactElement {
  const id = useId()
  const shown = typeof value === 'number' ? value : min
  return (
    <Field label={label}>
      <div className={styles.slider}>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={shown}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output htmlFor={id}>{value === 'mixed' ? 'mixed' : `${shown}${unit}`}</output>
      </div>
    </Field>
  )
}

interface Props {
  /** The selected objects (locked ones included, so the panel can say why it is idle). */
  selected: readonly SceneObject[]
  onStyle(patch: StylePatch): void
  onOpacity(opacity: number): void
  onImage(patch: ImagePatch): void
  onMode(mode: DockMode): void
  onClose(): void
}

/**
 * How the selected objects look: paper, ink, type, edge and depth. Every control offers only
 * what MUSE can store, and "follow the aesthetic" is always one press away, so an object can be
 * made personal without losing the page's own character.
 */
export function ObjectsPanel({
  selected,
  onStyle,
  onOpacity,
  onImage,
  onMode,
  onClose
}: Props): ReactElement {
  const free = selected.filter((o) => !o.locked)
  const shared = sharedStyle(free)
  const traits = selectionTraits(free)
  const fontValue = shared.font === 'mixed' ? '__mixed' : (shared.font ?? '')
  const size = typeof shared.fontSize === 'number' ? shared.fontSize : undefined
  const pictures = free.filter((o) => o.kind === 'image')
  const stickers = free.filter((o) => o.kind === 'sticker')
  const same = <T,>(values: T[]): T | 'mixed' | undefined =>
    values.length === 0 ? undefined : values.every((v) => v === values[0]) ? values[0] : 'mixed'
  const fitNow = same(pictures.map((o) => (o.kind === 'image' ? o.fit : 'cover')))
  const frameNow = same(pictures.map((o) => (o.kind === 'image' ? o.frame : 'none')))
  const flippedNow = same(stickers.map((o) => (o.kind === 'sticker' ? o.flipX : false)))

  return (
    <section
      className={dock.tray}
      aria-label="How the selected objects look"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <DockTabs mode="objects" onMode={onMode} />
      <p className={dock.state} role="status">
        {selected.length === 0
          ? 'Select a note, shape or picture on the page to change how it looks.'
          : free.length === 0
            ? 'Everything selected is locked. Unlock it to change how it looks.'
            : `Changing ${free.length === 1 ? 'one object' : `${free.length} objects`}.${selected.length > free.length ? ' Locked ones stay as they are.' : ''}`}
      </p>

      {free.length > 0 && (
        <div className={styles.grid}>
          {pictures.length > 0 && (
            <>
              <Segments
                label="Picture fit"
                wide
                options={FITS}
                value={fitNow}
                onPick={(v) => onImage({ fit: v })}
              />
              <Segments
                label="Frame"
                wide
                options={FRAMES}
                value={frameNow}
                onPick={(v) => onImage({ frame: v })}
              />
            </>
          )}
          {stickers.length > 0 && (
            <Field label="Direction">
              <div className={styles.segs}>
                <button
                  type="button"
                  className={styles.seg}
                  aria-pressed={flippedNow === true}
                  onClick={() => onImage({ flipX: flippedNow !== true })}
                >
                  Flip
                </button>
              </div>
            </Field>
          )}
          {traits.hasFill && (
            <Colour
              label="Paper"
              wide
              colours={PAPER_COLOURS}
              value={shared.fill}
              fallback="#ffe680"
              onPick={(c) => onStyle({ fill: c })}
            />
          )}
          <Slider
            label="Opacity"
            min={10}
            max={100}
            step={5}
            unit="%"
            value={shared.opacity === 'mixed' ? 'mixed' : Math.round(shared.opacity * 100)}
            onChange={(v) => onOpacity(v / 100)}
          />
          {traits.hasText && (
            <>
              <Colour
                label="Ink"
                colours={INK_COLOURS}
                value={shared.textColor}
                fallback="#25222a"
                onPick={(c) => onStyle({ textColor: c })}
              />
              <Field label="Type">
                <div className={styles.row}>
                  <select
                    className={styles.select}
                    aria-label="Font"
                    value={fontValue}
                    onChange={(e) =>
                      onStyle({ font: e.target.value === '' ? null : e.target.value })
                    }
                  >
                    <option value="">Page font</option>
                    {fontValue === '__mixed' && <option value="__mixed">Mixed</option>}
                    {FONT_CHOICES.map((f) => (
                      <option key={f.stack} value={f.stack}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <div className={styles.stepper} role="group" aria-label="Text size">
                    <button
                      type="button"
                      className={styles.step}
                      aria-label="Smaller text"
                      onClick={() => onStyle({ fontSize: Math.max(8, (size ?? 17) - 1) })}
                    >
                      −
                    </button>
                    <output>{size ?? 'Auto'}</output>
                    <button
                      type="button"
                      className={styles.step}
                      aria-label="Larger text"
                      onClick={() => onStyle({ fontSize: Math.min(96, (size ?? 17) + 1) })}
                    >
                      +
                    </button>
                  </div>
                </div>
              </Field>
              <Field label="Align">
                <div className={styles.segs}>
                  {ALIGNS.map((a) => (
                    <button
                      key={a.value}
                      type="button"
                      className={`${styles.seg} ${styles.icon}`}
                      aria-pressed={shared.textAlign === a.value}
                      aria-label={a.label}
                      title={a.label}
                      onClick={() => onStyle({ textAlign: a.value })}
                    >
                      <svg
                        width="16"
                        height="14"
                        viewBox="0 0 16 14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        aria-hidden
                      >
                        {a.value === 'left' && <path d="M1 2h14M1 6h9M1 10h12" />}
                        {a.value === 'center' && <path d="M1 2h14M4 6h8M2 10h12" />}
                        {a.value === 'right' && <path d="M1 2h14M6 6h9M3 10h12" />}
                      </svg>
                    </button>
                  ))}
                </div>
              </Field>
            </>
          )}
          <Slider
            label="Border"
            min={0}
            max={12}
            step={1}
            unit="px"
            value={
              typeof shared.strokeWidth === 'number'
                ? shared.strokeWidth
                : shared.strokeWidth === 'mixed'
                  ? 'mixed'
                  : 0
            }
            onChange={(v) => onStyle({ strokeWidth: v === 0 ? null : v })}
          />
          <Segments
            label="Border style"
            options={STROKES}
            value={shared.strokeStyle ?? 'solid'}
            onPick={(v) => onStyle({ strokeStyle: v })}
          />
          <Colour
            label="Border colour"
            colours={INK_COLOURS}
            value={shared.stroke}
            fallback="#25222a"
            onPick={(c) => onStyle({ stroke: c })}
          />
          <Slider
            label="Corners"
            min={0}
            max={40}
            step={1}
            unit="px"
            value={
              typeof shared.radius === 'number'
                ? shared.radius
                : shared.radius === 'mixed'
                  ? 'mixed'
                  : 0
            }
            onChange={(v) => onStyle({ radius: v })}
          />
          <Segments
            label="Shadow"
            wide
            options={SHADOWS}
            value={shared.shadow}
            onPick={(v) => onStyle({ shadow: v })}
          />
        </div>
      )}

      <div className={styles.foot}>
        {free.length > 0 && (
          <button
            type="button"
            className={styles.reset}
            onClick={() => {
              onStyle(Object.fromEntries(STYLE_KEYS.map((k) => [k, null])) as StylePatch)
              onOpacity(1)
            }}
          >
            Back to the aesthetic’s look
          </button>
        )}
        <button type="button" className={styles.reset} onClick={onClose}>
          Done
        </button>
      </div>
    </section>
  )
}
