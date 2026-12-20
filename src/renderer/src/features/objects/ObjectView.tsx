import { memo, useState, type CSSProperties, type ReactElement } from 'react'
import type { NoteDoc } from '@shared/model/noteDoc'
import type { SceneObject, ObjectStyle } from '@shared/model/objects'
import { docToLines } from './docText'
import { DocView } from './DocView'
import { ObjectTextEditor } from './ObjectTextEditor'
import { StickerArt, hasSticker } from './stickers'
import { handleCursor, type HandleId } from './transform'
import styles from './ObjectView.module.css'

/** Shadow when the person has not chosen one: stickies and pictures lift, the rest sit flat. */
const DEFAULT_SHADOW: Record<SceneObject['kind'], NonNullable<ObjectStyle['shadow']>> = {
  sticky: 'lifted',
  image: 'soft',
  sticker: 'soft',
  textbox: 'none',
  shape: 'none'
}

/**
 * The few things a person can set become CSS custom properties on the object. Every value was
 * validated (hex colours, numbers in range, bundled font stacks) before it was ever stored, and
 * the stylesheet decides what each one means, so no CSS text ever comes from the data.
 */
function styleVars(s: ObjectStyle): CSSProperties {
  const v: Record<string, string> = {}
  if (s.fill) v['--o-fill'] = s.fill
  if (s.stroke) v['--o-stroke'] = s.stroke
  if (s.strokeWidth !== undefined) v['--o-stroke-w'] = `${s.strokeWidth}px`
  if (s.strokeStyle) v['--o-stroke-style'] = s.strokeStyle
  if (s.radius !== undefined) v['--o-radius'] = `${s.radius}px`
  if (s.textColor) v['--o-text'] = s.textColor
  if (s.font) v['--o-font'] = s.font
  if (s.fontSize !== undefined) v['--o-size'] = `${s.fontSize}px`
  if (s.textAlign) v['--o-align'] = s.textAlign
  return v as CSSProperties
}

export function objectLabel(o: SceneObject): string {
  switch (o.kind) {
    case 'sticky':
      return `Sticky note: ${docToLines(o.text).join(' ').slice(0, 60) || 'empty'}`
    case 'textbox':
      return `Text box: ${docToLines(o.text).join(' ').slice(0, 60) || 'empty'}`
    case 'shape':
      return `${o.shape === 'rect' ? 'Rectangle' : o.shape[0]?.toUpperCase() + o.shape.slice(1)} shape`
    case 'sticker':
      return 'Sticker'
    case 'image':
      return o.name ? `Picture: ${o.name}` : 'Picture'
  }
}

const SHAPE_PATHS: Partial<Record<string, ReactElement>> = {
  rect: <rect x="1" y="1" width="98" height="98" />,
  ellipse: <ellipse cx="50" cy="50" rx="49" ry="49" />,
  star: <polygon points="50,3 61,38 97,38 68,59 79,94 50,73 21,94 32,59 3,38 39,38" />,
  heart: (
    <path d="M50 92 C8 62 2 38 14 22 C26 6 46 12 50 28 C54 12 74 6 86 22 C98 38 92 62 50 92 Z" />
  ),
  arrow: <path d="M2 34 H58 V8 L98 50 L58 92 V66 H2 Z" />,
  blob: <path d="M50 4 C74 2 96 22 94 48 C92 74 76 96 48 94 C22 92 4 74 6 46 C8 22 28 6 50 4 Z" />
}

interface FaceProps {
  o: SceneObject
  editing: boolean
  onText?: (id: string, doc: NoteDoc) => void
  onDone?: (id: string, reason: 'escape' | 'blur') => void
}

function Face({ o, editing, onText, onDone }: FaceProps): ReactElement {
  const [broken, setBroken] = useState(false)
  switch (o.kind) {
    case 'sticky':
    case 'textbox':
      return (
        <div className={o.kind === 'sticky' ? styles.sticky : styles.textbox}>
          {editing ? (
            <ObjectTextEditor
              doc={o.text}
              onChange={(doc) => onText?.(o.id, doc)}
              onDone={(reason) => onDone?.(o.id, reason)}
            />
          ) : (
            <DocView doc={o.text} />
          )}
        </div>
      )
    case 'shape':
      if (o.shape === 'tape') return <div className={styles.tape} />
      if (o.shape === 'line') {
        return (
          <svg className={styles.line} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
            <line x1="0" y1="5" x2="100" y2="5" />
          </svg>
        )
      }
      return (
        <svg className={styles.shape} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {SHAPE_PATHS[o.shape]}
        </svg>
      )
    case 'sticker':
    case 'image': {
      if (o.source.type === 'builtin') {
        // A sticker MUSE ships with. One it does not know (from a newer version) shows its name.
        return hasSticker(o.source.id) ? (
          <div
            className={styles.stickerArt}
            data-flip={o.kind === 'sticker' && o.flipX ? '' : undefined}
          >
            <StickerArt id={o.source.id} />
          </div>
        ) : (
          <div className={styles.pending}>{o.source.id}</div>
        )
      }
      if (broken) return <div className={styles.missing}>Picture missing</div>
      return (
        <img
          className={o.kind === 'image' ? styles.image : styles.sticker}
          data-frame={o.kind === 'image' ? o.frame : undefined}
          data-fit={o.kind === 'image' ? o.fit : 'contain'}
          data-flip={o.kind === 'sticker' && o.flipX ? 'true' : undefined}
          src={`muse-asset://${o.source.id}`}
          alt=""
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
        />
      )
    }
  }
}

/** Corners first: they carry the crop marks, so they are the ones people grab most. */
const HANDLES: readonly HandleId[] = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w']

interface Props {
  object: SceneObject
  selected: boolean
  interactive: boolean
  /** Show the resize and rotate handles: this is the one selected, unlocked object. */
  handles: boolean
  /** This note's text is being edited in place. */
  editing: boolean
  onText?: (id: string, doc: NoteDoc) => void
  onDone?: (id: string, reason: 'escape' | 'blur') => void
}

/**
 * One object on the page. Memoised, so dragging one object never repaints the other 199: only
 * an object whose data or selection changed renders again.
 */
export const ObjectView = memo(function ObjectView({
  object: o,
  selected,
  interactive,
  handles,
  editing,
  onText,
  onDone
}: Props): ReactElement {
  const label = objectLabel(o) + (selected ? ', selected' : '') + (o.locked ? ', locked' : '')
  return (
    <div
      className={styles.object}
      data-object-id={o.id}
      data-kind={o.kind}
      data-shape={o.kind === 'shape' ? o.shape : undefined}
      data-selected={selected || undefined}
      data-locked={o.locked || undefined}
      data-editing={editing || undefined}
      data-shadow={o.style.shadow ?? DEFAULT_SHADOW[o.kind]}
      data-stroke-style={o.style.strokeStyle}
      role="group"
      aria-roledescription="movable object"
      aria-label={label}
      tabIndex={interactive ? 0 : -1}
      style={{
        left: o.x,
        top: o.y,
        width: o.w,
        height: o.h,
        rotate: o.rotation === 0 ? undefined : `${o.rotation}deg`,
        opacity: o.opacity === 1 ? undefined : o.opacity,
        ...styleVars(o.style)
      }}
    >
      <div className={styles.face}>
        <Face o={o} editing={editing} onText={onText} onDone={onDone} />
      </div>
      {handles && (
        <span aria-hidden>
          {HANDLES.map((h) => (
            <i key={h} data-handle={h} style={{ cursor: handleCursor(h, o.rotation) }} />
          ))}
          <b data-handle="rotate" />
        </span>
      )}
      {o.locked && (
        <span className={styles.lock} aria-hidden>
          <svg
            width="11"
            height="11"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          >
            <rect
              x="2.2"
              y="5.4"
              width="7.6"
              height="5"
              rx="0.8"
              fill="currentColor"
              stroke="none"
            />
            <path d="M4 5.4V3.8a2 2 0 0 1 4 0v1.6" />
          </svg>
        </span>
      )}
      {selected && (
        <span className={styles.marks} aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </div>
  )
})
