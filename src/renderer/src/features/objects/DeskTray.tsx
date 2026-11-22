import { useId, useState, type ReactElement, type ReactNode } from 'react'
import type { ShapeName } from '@shared/model/objects'
import type { NewObjectSpec, StackMove } from './objectsState'
import { STICKERS, StickerArt } from './stickers'
import { ZOOM, stepZoom, type AlignMode, type DistributeAxis } from './transform'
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
  picture: (
    <Svg>
      <rect x="3.5" y="5" width="17" height="14" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17l5-4.5 3.5 3L16 12l4 4.5" />
    </Svg>
  ),
  look: (
    <Svg>
      <path d="M5 19c0-2 1.2-3 3-3 1.4 0 2 .8 2 2 0 1.2-1 2-2.6 2H5z" />
      <path d="M9.5 15.5L19 5.5l-1-1-9.8 9.6" />
      <path d="M17 4.5l2.5 2.5" />
    </Svg>
  ),
  undo: (
    <Svg>
      <path d="M9 7L4.5 11.5 9 16" />
      <path d="M5 11.5h8a6 6 0 0 1 0 12" transform="translate(0 -4)" />
    </Svg>
  ),
  redo: (
    <Svg>
      <path d="M15 7l4.5 4.5L15 16" />
      <path d="M19 11.5h-8a6 6 0 0 0 0 12" transform="translate(0 -4)" />
    </Svg>
  ),
  lock: (
    <Svg>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  ),
  unlock: (
    <Svg>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 7.5-2" />
    </Svg>
  ),
  snap: (
    <Svg>
      <path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z" />
      <path d="M6 7.5h4M14 7.5h4" />
    </Svg>
  ),
  arrange: (
    <Svg>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      <path d="M9 12h6M12 9v6" />
    </Svg>
  ),
  front: (
    <Svg>
      <rect x="4" y="9" width="11" height="11" />
      <rect x="9" y="4" width="11" height="11" fill="currentColor" />
    </Svg>
  ),
  back: (
    <Svg>
      <rect x="4" y="9" width="11" height="11" fill="currentColor" />
      <rect x="9" y="4" width="11" height="11" />
    </Svg>
  ),
  forward: (
    <Svg>
      <rect x="4" y="10" width="11" height="10" />
      <rect x="9" y="4" width="11" height="10" fill="currentColor" fillOpacity="0.25" />
      <path d="M14.5 11.5V8m-1.7 1.5l1.7-1.7 1.7 1.7" />
    </Svg>
  ),
  backward: (
    <Svg>
      <rect x="9" y="4" width="11" height="10" />
      <rect x="4" y="10" width="11" height="10" fill="currentColor" fillOpacity="0.25" />
      <path d="M9.5 12.5V16m-1.7-1.5l1.7 1.7 1.7-1.7" />
    </Svg>
  ),
  'align-left': (
    <Svg>
      <path d="M4 4v16" />
      <rect x="7" y="6" width="12" height="4" />
      <rect x="7" y="14" width="8" height="4" />
    </Svg>
  ),
  'align-center': (
    <Svg>
      <path d="M12 4v16" />
      <rect x="5" y="6" width="14" height="4" />
      <rect x="8" y="14" width="8" height="4" />
    </Svg>
  ),
  'align-right': (
    <Svg>
      <path d="M20 4v16" />
      <rect x="5" y="6" width="12" height="4" />
      <rect x="9" y="14" width="8" height="4" />
    </Svg>
  ),
  'align-top': (
    <Svg>
      <path d="M4 4h16" />
      <rect x="6" y="7" width="4" height="12" />
      <rect x="14" y="7" width="4" height="8" />
    </Svg>
  ),
  'align-middle': (
    <Svg>
      <path d="M4 12h16" />
      <rect x="6" y="5" width="4" height="14" />
      <rect x="14" y="8" width="4" height="8" />
    </Svg>
  ),
  'align-bottom': (
    <Svg>
      <path d="M4 20h16" />
      <rect x="6" y="5" width="4" height="12" />
      <rect x="14" y="9" width="4" height="8" />
    </Svg>
  ),
  'space-horizontal': (
    <Svg>
      <path d="M4 4v16M20 4v16" />
      <rect x="9" y="7" width="6" height="10" />
    </Svg>
  ),
  'space-vertical': (
    <Svg>
      <path d="M4 4h16M4 20h16" />
      <rect x="7" y="9" width="10" height="6" />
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

/** What is selected, boiled down to what the tray's keys need to know. */
export interface TraySelection {
  count: number
  /** Selected and not locked: the ones that can be moved, lined up or put behind the text. */
  free: number
  locked: number
  /** Where the selection sits: all behind the text, all in front, or both. */
  layer: 'above' | 'below' | 'mixed' | null
}

interface Props {
  open: boolean
  onToggle(): void
  /** Objects on the page, shown on the tag. */
  count: number
  zoom: number
  onZoom(zoom: number): void
  onAdd(spec: NewObjectSpec): void
  arrange: boolean
  onArrange(): void
  snap: boolean
  onSnap(): void
  selection: TraySelection
  /** A note's text is being edited in place. */
  editing: boolean
  /** Undo and redo for the objects on the page (the toolbar's own keys are for the text). */
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
  /** A short message to show for a moment: an undo, or why a picture was not added. */
  notice: string | null
  /** Open the dock's Objects pane. */
  onLook(): void
  /** Open the file picker to add pictures. */
  onAddPicture(): void
  onDuplicate(): void
  onRemove(): void
  onLock(): void
  onLayer(layer: 'below' | 'above'): void
  onReorder(how: StackMove): void
  onAlign(mode: AlignMode): void
  onDistribute(axis: DistributeAxis): void
}

const ALIGNS: ReadonlyArray<{ mode: AlignMode; label: string }> = [
  { mode: 'left', label: 'Align left edges' },
  { mode: 'center', label: 'Align centres across' },
  { mode: 'right', label: 'Align right edges' },
  { mode: 'top', label: 'Align top edges' },
  { mode: 'middle', label: 'Align centres down' },
  { mode: 'bottom', label: 'Align bottom edges' }
]

const ORDERS: ReadonlyArray<{ how: StackMove; label: string; glyph: string; hint: string }> = [
  { how: 'front', label: 'Bring to front', glyph: 'front', hint: 'Shift+]' },
  { how: 'forward', label: 'Bring forward', glyph: 'forward', hint: ']' },
  { how: 'backward', label: 'Send backward', glyph: 'backward', hint: '[' },
  { how: 'back', label: 'Send to back', glyph: 'back', hint: 'Shift+[' }
]

/**
 * The desk: a drawer hung under the type tray. Closed, it is a tag, the Snap and Arrange
 * switches and the zoom control. Open, it has two shallow drawers, one for putting things on the
 * page and one for handling them once they are there, so the tray never grows past one row.
 */
export function DeskTray({
  open,
  onToggle,
  count,
  zoom,
  onZoom,
  onAdd,
  arrange,
  onArrange,
  snap,
  onSnap,
  selection,
  editing,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  notice,
  onLook,
  onAddPicture,
  onDuplicate,
  onRemove,
  onLock,
  onLayer,
  onReorder,
  onAlign,
  onDistribute
}: Props): ReactElement {
  const drawerId = useId()
  const percent = Math.round(zoom * 100)
  const none = selection.count === 0
  const allLocked = selection.count > 0 && selection.locked === selection.count
  // Until someone picks a drawer, Arrange mode shows the handling one and writing shows the adding one.
  const [picked, setPicked] = useState<'add' | 'pictures' | 'handle' | 'lineup' | null>(null)
  const drawer = picked ?? (arrange ? 'handle' : 'add')
  return (
    <section
      className={styles.desk}
      aria-label="Desk: objects and zoom"
      data-arrange={arrange || undefined}
    >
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
          {count === 0 ? 'Nothing yet' : `${count} on the page`}
        </span>
        <span className={styles.tip} role="status" data-notice={notice ? '' : undefined}>
          {notice ??
            (editing
              ? 'Ctrl+B · Ctrl+I · Esc to finish'
              : arrange
                ? 'Esc lets go, Esc again leaves'
                : 'Double-click a note to write in it')}
        </span>

        <div className={styles.zoom} role="group" aria-label="Undo and redo for objects">
          <button
            type="button"
            className={styles.key}
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo object change"
            title="Undo the last change to the objects (Ctrl+Z when an object has the keyboard, or in Arrange mode)"
          >
            {GLYPHS['undo']}
          </button>
          <button
            type="button"
            className={styles.key}
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo object change"
            title="Redo (Ctrl+Y)"
          >
            {GLYPHS['redo']}
          </button>
        </div>

        <button
          type="button"
          className={`${styles.key} ${styles.wide}`}
          onClick={onSnap}
          aria-pressed={snap}
          title="Snap to the page and to other objects while dragging. Hold Alt to turn it off for one drag."
        >
          {GLYPHS['snap']}
          <span>Snap</span>
        </button>
        <button
          type="button"
          className={`${styles.key} ${styles.wide}`}
          aria-pressed={arrange}
          onClick={onArrange}
          title={
            arrange
              ? 'Leave Arrange mode and go back to writing (Esc)'
              : 'Arrange mode: the text is locked and objects behind it can be handled'
          }
        >
          {GLYPHS['arrange']}
          <span>Arrange</span>
        </button>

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
          <div className={styles.tabs} role="tablist" aria-label="Desk drawers">
            {(['add', 'pictures', 'handle', 'lineup'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={drawer === id}
                aria-controls={`${drawerId}-${id}`}
                onClick={() => setPicked(id)}
              >
                {id === 'add'
                  ? 'Add'
                  : id === 'pictures'
                    ? 'Pictures'
                    : id === 'handle'
                      ? 'Handle'
                      : 'Line up'}
              </button>
            ))}
          </div>

          {drawer === 'add' ? (
            <div id={`${drawerId}-add`} role="tabpanel" aria-label="Add" className={styles.panel}>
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
            </div>
          ) : drawer === 'pictures' ? (
            <div
              id={`${drawerId}-pictures`}
              role="tabpanel"
              aria-label="Pictures and stickers"
              className={styles.panel}
            >
              <div className={styles.group} role="group" aria-label="Add a picture">
                <span className={styles.cap}>Picture</span>
                <div className={styles.keys}>
                  <button
                    type="button"
                    className={`${styles.key} ${styles.wide}`}
                    onClick={onAddPicture}
                    title="Add pictures from your computer. You can also drop them on the page, or paste one."
                  >
                    {GLYPHS['picture']}
                    <span>From file…</span>
                  </button>
                </div>
              </div>
              <div className={styles.group} role="group" aria-label="Add a sticker">
                <span className={styles.cap}>Stickers</span>
                <div className={styles.keys}>
                  {STICKERS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`${styles.key} ${styles.sticker}`}
                      onClick={() => onAdd({ kind: 'sticker', stickerId: s.id })}
                      aria-label={`Add sticker: ${s.label}`}
                      title={s.label}
                    >
                      <StickerArt id={s.id} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : drawer === 'handle' ? (
            <div
              id={`${drawerId}-handle`}
              role="tabpanel"
              aria-label="Handle"
              className={styles.panel}
            >
              <div className={styles.group} role="group" aria-label="Selected objects">
                <span className={styles.cap}>
                  {none ? 'Selection' : `${selection.count} selected`}
                </span>
                <div className={styles.keys}>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={onDuplicate}
                    disabled={none}
                    aria-label="Duplicate"
                    title="Duplicate (Ctrl+D)"
                  >
                    {GLYPHS['copy']}
                  </button>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={onRemove}
                    disabled={none || selection.free === 0}
                    aria-label="Remove"
                    title="Remove (Delete)"
                  >
                    {GLYPHS['trash']}
                  </button>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={onLock}
                    disabled={none}
                    aria-pressed={allLocked}
                    aria-label={allLocked ? 'Unlock' : 'Lock'}
                    title="Lock or unlock (Ctrl+L). A locked object can be selected but not changed."
                  >
                    {GLYPHS[allLocked ? 'unlock' : 'lock']}
                  </button>
                </div>
              </div>

              <div
                className={styles.group}
                role="group"
                aria-label="Behind or in front of the text"
              >
                <span className={styles.cap}>Layer</span>
                <div className={styles.keys}>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={() => onLayer('below')}
                    disabled={selection.free === 0}
                    aria-pressed={selection.layer === 'below'}
                    title="Put the selection behind the text"
                  >
                    <span>Behind</span>
                  </button>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={() => onLayer('above')}
                    disabled={selection.free === 0}
                    aria-pressed={selection.layer === 'above'}
                    title="Put the selection in front of the text"
                  >
                    <span>In front</span>
                  </button>
                </div>
              </div>

              <div className={styles.group} role="group" aria-label="Appearance of the selection">
                <span className={styles.cap}>Look</span>
                <div className={styles.keys}>
                  <button
                    type="button"
                    className={`${styles.key} ${styles.wide}`}
                    onClick={onLook}
                    disabled={none}
                    title="Paper, ink, type, edge and shadow for the selection"
                  >
                    {GLYPHS['look']}
                    <span>Look</span>
                  </button>
                </div>
              </div>

              <div className={styles.group} role="group" aria-label="Stacking order">
                <span className={styles.cap}>Order</span>
                <div className={styles.keys}>
                  {ORDERS.map(({ how, label, glyph, hint }) => (
                    <button
                      key={how}
                      type="button"
                      className={styles.key}
                      onClick={() => onReorder(how)}
                      disabled={none}
                      aria-label={label}
                      title={`${label} (${hint})`}
                    >
                      {GLYPHS[glyph]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div
              id={`${drawerId}-lineup`}
              role="tabpanel"
              aria-label="Line up"
              className={styles.panel}
            >
              <div className={styles.group} role="group" aria-label="Line up and space out">
                <span className={styles.cap}>
                  {selection.free < 2 ? 'Line up · pick two or more' : 'Line up'}
                </span>
                <div className={styles.keys}>
                  {ALIGNS.map(({ mode, label }) => (
                    <button
                      key={mode}
                      type="button"
                      className={styles.key}
                      onClick={() => onAlign(mode)}
                      disabled={selection.free < 2}
                      aria-label={label}
                      title={label}
                    >
                      {GLYPHS[`align-${mode}`]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={styles.key}
                    onClick={() => onDistribute('horizontal')}
                    disabled={selection.free < 3}
                    aria-label="Space evenly across"
                    title="Space evenly across (needs three or more)"
                  >
                    {GLYPHS['space-horizontal']}
                  </button>
                  <button
                    type="button"
                    className={styles.key}
                    onClick={() => onDistribute('vertical')}
                    disabled={selection.free < 3}
                    aria-label="Space evenly down"
                    title="Space evenly down (needs three or more)"
                  >
                    {GLYPHS['space-vertical']}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
