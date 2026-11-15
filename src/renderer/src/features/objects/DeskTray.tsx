import { useId, type ReactElement, type ReactNode } from 'react'
import type { ShapeName } from '@shared/model/objects'
import type { NewObjectSpec } from './objectsState'
import { ZOOM, stepZoom } from './transform'
import styles from './DeskTray.module.css'

const Svg = ({ children }: { children: ReactNode }): ReactElement => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
)

const GLYPHS: Record<string, ReactElement> = {
  sticky: (
    <Svg>
      <path d="M4 4h16v10l-6 6H4z" />
      <path d="M14 20v-6h6" />
    </Svg>
  ),
  textbox: (
    <Svg>
      <rect x="3" y="5" width="18" height="14" strokeDasharray="2.5 2.5" />
      <path d="M8 15l2.2-6h.6L13 15M8.9 13h3.2" />
    </Svg>
  ),
  rect: (
    <Svg>
      <rect x="4" y="6" width="16" height="12" />
    </Svg>
  ),
  ellipse: (
    <Svg>
      <ellipse cx="12" cy="12" rx="8" ry="6.5" />
    </Svg>
  ),
  star: (
    <Svg>
      <path d="M12 3.5l2.6 5.6 6 .6-4.5 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.4 9.7l6-.6z" />
    </Svg>
  ),
  heart: (
    <Svg>
      <path d="M12 20C5 15 3.5 11 5.3 8c1.7-2.6 5.2-2 6.7.6 1.5-2.6 5-3.2 6.7-.6C20.5 11 19 15 12 20z" />
    </Svg>
  ),
  arrow: (
    <Svg>
      <path d="M3.5 9.5h9V5l8 7-8 7v-4.5h-9z" />
    </Svg>
  ),
  blob: (
    <Svg>
      <path d="M12 3.8c4 0 8 3.4 7.6 8s-3.4 8.2-8 8.2S4 17 4.2 12.3 8 3.8 12 3.8z" />
    </Svg>
  ),
  tape: (
    <Svg>
      <path d="M3.5 7h17l-1.5 3 1.5 2-1.5 2 1.5 3h-17l1.5-3-1.5-2 1.5-2z" />
    </Svg>
  ),
  line: (
    <Svg>
      <path d="M4 18L20 6" />
    </Svg>
  ),
  copy: (
    <Svg>
      <rect x="8" y="8" width="12" height="12" />
      <path d="M16 8V4H4v12h4" />
    </Svg>
  ),
  trash: (
    <Svg>
      <path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </Svg>
  ),
  minus: (
    <Svg>
      <path d="M5 12h14" />
    </Svg>
  ),
  plus: (
    <Svg>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

const SHAPES: ReadonlyArray<{ shape: ShapeName; label: string }> = [
  { shape: 'rect', label: 'Rectangle' },
  { shape: 'ellipse', label: 'Ellipse' },
  { shape: 'star', label: 'Star' },
  { shape: 'heart', label: 'Heart' },
  { shape: 'arrow', label: 'Arrow' },
  { shape: 'blob', label: 'Blob' },
  { shape: 'tape', label: 'Washi tape' },
  { shape: 'line', label: 'Line' }
]

interface Props {
  open: boolean
  onToggle(): void
  /** Objects on the page, shown on the tag. */
  count: number
  selectedCount: number
  zoom: number
  onZoom(zoom: number): void
  onAdd(spec: NewObjectSpec): void
  onDuplicate(): void
  onRemove(): void
}

/**
 * The desk: a drawer hung under the type tray. Closed, it is a tag and the zoom control; open,
 * it is a case of compartments for putting things on the page.
 */
export function DeskTray({
  open,
  onToggle,
  count,
  selectedCount,
  zoom,
  onZoom,
  onAdd,
  onDuplicate,
  onRemove
}: Props): ReactElement {
  const drawerId = useId()
  const percent = Math.round(zoom * 100)
  return (
    <section className={styles.desk} aria-label="Desk: objects and zoom">
      <div className={styles.bar}>
        <button
          type="button"
          className={styles.tag}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={onToggle}
          title={open ? 'Close the desk drawer' : 'Open the desk drawer'}
        >
          <span>Desk</span>
          <svg
            className={styles.chev}
            width="9"
            height="9"
            viewBox="0 0 10 10"
            aria-hidden
            data-open={open || undefined}
          >
            <path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
        <span className={styles.count} aria-live="polite">
          {count === 0 ? 'Nothing on the page yet' : `${count} on the page`}
        </span>
        <span className={styles.tip}>Alt-drag the page to pick several</span>

        <div className={styles.zoom} role="group" aria-label="Zoom">
          <button
            type="button"
            className={styles.key}
            onClick={() => onZoom(stepZoom(zoom, -1))}
            disabled={zoom <= ZOOM.min}
            aria-label="Zoom out"
            title="Zoom out"
          >
            {GLYPHS['minus']}
          </button>
          <button
            type="button"
            className={`${styles.key} ${styles.percent}`}
            onClick={() => onZoom(1)}
            aria-label={`Zoom ${percent}%. Press to return to 100%`}
            title="Back to 100%"
          >
            {percent}%
          </button>
          <button
            type="button"
            className={styles.key}
            onClick={() => onZoom(stepZoom(zoom, 1))}
            disabled={zoom >= ZOOM.max}
            aria-label="Zoom in"
            title="Zoom in"
          >
            {GLYPHS['plus']}
          </button>
        </div>
      </div>

      {open && (
        <div id={drawerId} className={styles.drawer}>
          <div className={styles.group} role="group" aria-label="Add a note or text">
            <span className={styles.cap}>Paper</span>
            <div className={styles.keys}>
              <button
                type="button"
                className={`${styles.key} ${styles.wide}`}
                onClick={() => onAdd({ kind: 'sticky' })}
              >
                {GLYPHS['sticky']}
                <span>Sticky note</span>
              </button>
              <button
                type="button"
                className={`${styles.key} ${styles.wide}`}
                onClick={() => onAdd({ kind: 'textbox' })}
              >
                {GLYPHS['textbox']}
                <span>Text box</span>
              </button>
            </div>
          </div>

          <div className={styles.group} role="group" aria-label="Add a shape">
            <span className={styles.cap}>Shapes</span>
            <div className={styles.keys}>
              {SHAPES.map(({ shape, label }) => (
                <button
                  key={shape}
                  type="button"
                  className={styles.key}
                  onClick={() => onAdd({ kind: 'shape', shape })}
                  aria-label={`Add ${label.toLowerCase()}`}
                  title={label}
                >
                  {GLYPHS[shape]}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.group} role="group" aria-label="Selected objects">
            <span className={styles.cap}>
              {selectedCount === 0 ? 'Selection' : `${selectedCount} selected`}
            </span>
            <div className={styles.keys}>
              <button
                type="button"
                className={`${styles.key} ${styles.wide}`}
                onClick={onDuplicate}
                disabled={selectedCount === 0}
                title="Duplicate (Ctrl+D)"
              >
                {GLYPHS['copy']}
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                className={`${styles.key} ${styles.wide}`}
                onClick={onRemove}
                disabled={selectedCount === 0}
                title="Remove (Delete)"
              >
                {GLYPHS['trash']}
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
