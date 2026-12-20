import {
  useId,
  useMemo,
  useRef,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement
} from 'react'
import { flushSync } from 'react-dom'
import type { NoteDoc } from '@shared/model/noteDoc'
import type { ObjectLayerName, SceneObject } from '@shared/model/objects'
import { ObjectView } from './ObjectView'
import { keepsProportions, toBox, type SelectionOp, type StackMove } from './objectsState'
import {
  boundsOfBoxes,
  centerOf,
  resize,
  resizeGroup,
  rotateAbout,
  rotateGroup,
  rotatedBounds,
  roundForStorage,
  screenToPageDelta,
  snapMove,
  sweptAngle,
  type Box,
  type CornerHandle,
  type HandleId,
  type Point,
  type Rect
} from './transform'
import styles from './ObjectLayer.module.css'

/** How far (screen pixels) the pointer must travel before a press becomes a drag. */
const DRAG_THRESHOLD = 3
/** Space between a group's objects and the outline drawn around them, in screen pixels. */
const GROUP_PAD = 10
/** How close (screen pixels) an edge or middle must come to a neighbour before it snaps. */
const SNAP_PIXELS = 6

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

interface MoveSession {
  kind: 'move'
  pointerId: number
  startX: number
  startY: number
  /** The objects that will move: the selection, minus anything locked. */
  ids: string[]
  els: HTMLElement[]
  pressedId: string
  /** Pressing an already-selected object in a group, without dragging, narrows to that object. */
  collapseOnClick: boolean
  moved: boolean
  /** This press is the second of a double click, if it ends without moving. */
  secondPress: boolean
  delta: Point
  /** Where the moving objects' outline began, and the outlines they can snap to. */
  snapStart: Rect | null
  snapTargets: Rect[]
  pageWidth: number
}

/** Resize, rotate and group-resize share one shape: the boxes at the start and the live result. */
interface TransformSession {
  kind: 'resize' | 'rotate' | 'groupResize'
  pointerId: number
  startX: number
  startY: number
  handle: HandleId | CornerHandle | 'rotate'
  ids: string[]
  els: HTMLElement[]
  starts: Box[]
  /** Proportions locked by default for this object (single resize only). */
  lockDefault: boolean
  /** The turning point, in screen pixels (for angles) and in page pixels (to move members). */
  centerScreen: Point
  centerPage: Point
  /** The outline element when several objects are selected. */
  groupEl: HTMLElement | null
  live: Box[] | null
}

type Session = MoveSession | TransformSession

interface Props {
  layer: ObjectLayerName
  objects: readonly SceneObject[]
  selected: readonly string[]
  /** 1 = 100%. Pointer movement is divided by this to get page pixels. */
  zoom: number
  interactive: boolean
  /** Arrange mode: the text is switched off and both layers can be handled. */
  arrange: boolean
  /** Snap to the page and to other objects while dragging (Alt held turns it off). */
  snap: boolean
  onSelect(id: string, how: 'replace' | 'toggle'): void
  onMove(ids: readonly string[], delta: Point): void
  onSetBoxes(updates: ReadonlyMap<string, Box>): void
  /** Keyboard resize and rotate. Returns a sentence to announce. */
  onTransform(op: SelectionOp): string
  onSelectAll(): void
  /** Esc with nothing selected, in Arrange mode. */
  onExitArrange(): void
  onLock(): void
  onReorder(how: StackMove): void
  /** The note whose text is being edited in place, if any. */
  editingId: string | null
  onEdit(id: string): void
  onText(id: string, doc: NoteDoc): void
  onStopEditing(id: string, reason: 'escape' | 'blur'): void
  onRemove(): void
  onDuplicate(): void
  onClearSelection(): void
  /** After deleting: the keyboard stays with the page, so Ctrl+Z can bring the object back. */
  onRemoved(): void
  /** Hand the keyboard back to the page's text (Esc). */
  onLeave(): void
}

/** Write a box straight onto an element: used while a gesture is in progress. */
function applyBox(el: HTMLElement, b: Box): void {
  el.style.left = `${b.x}px`
  el.style.top = `${b.y}px`
  el.style.width = `${b.w}px`
  el.style.height = `${b.h}px`
  el.style.rotate = b.rotation === 0 ? '' : `${b.rotation}deg`
}

function applyRect(el: HTMLElement, r: Rect, pad: number): void {
  el.style.left = `${r.x - pad}px`
  el.style.top = `${r.y - pad}px`
  el.style.width = `${r.w + pad * 2}px`
  el.style.height = `${r.h + pad * 2}px`
}

/** A sticky note or text box that is not locked: the objects that have text to edit. */
const isEditable = (el: HTMLElement): boolean =>
  (el.dataset['kind'] === 'sticky' || el.dataset['kind'] === 'textbox') && !el.dataset['locked']

const round1 = (n: number): number => Math.round(n * 10) / 10

/**
 * One of the two object layers of a page. Pointer gestures and their keyboard equivalents both
 * live here, delegated from the layer, so 200 objects do not mean 200 sets of listeners.
 *
 * While a gesture is under way, ONLY the dragged elements are written to (a CSS translate for a
 * move; position, size and rotation for a resize or turn). Nothing re-renders per mouse move,
 * and the data changes once, on release.
 */
export function ObjectLayer({
  layer,
  objects,
  selected,
  zoom,
  interactive,
  arrange,
  snap,
  onSelect,
  onMove,
  onSetBoxes,
  onTransform,
  onSelectAll,
  onExitArrange,
  onLock,
  onReorder,
  onRemoved,
  editingId,
  onEdit,
  onText,
  onStopEditing,
  onRemove,
  onDuplicate,
  onClearSelection,
  onLeave
}: Props): ReactElement | null {
  const ref = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLOutputElement>(null)
  const liveRef = useRef<HTMLSpanElement>(null)
  const session = useRef<Session | null>(null)
  const focusFromPointer = useRef(false)
  /** The last press that was a plain click on an object, to recognise a double press. */
  const lastClick = useRef<{ id: string; time: number; x: number; y: number } | null>(null)
  const helpId = useId()

  const mine = useMemo(() => objects.filter((o) => o.layer === layer), [objects, layer])
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const movable = useMemo(
    () => mine.filter((o) => selectedSet.has(o.id) && !o.locked),
    [mine, selectedSet]
  )
  /** One selected, unlocked object gets its own handles; two or more share an outline. */
  const handlesFor =
    interactive && movable.length === 1 && selected.length === 1 ? movable[0]?.id : null
  const groupRect = useMemo<Rect | null>(
    () => (interactive && movable.length >= 2 ? boundsOfBoxes(movable.map(toBox)) : null),
    [interactive, movable]
  )

  if (mine.length === 0) return null

  const pad = GROUP_PAD / zoom
  const objectEl = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>('[data-object-id]') : null
  const elFor = (id: string): HTMLElement | null =>
    ref.current?.querySelector<HTMLElement>(`[data-object-id="${id}"]`) ?? null
  const elsFor = (ids: readonly string[]): HTMLElement[] =>
    ids.flatMap((id) => {
      const el = elFor(id)
      return el ? [el] : []
    })

  // ───────── the little tag that shows the numbers during a resize or turn ─────────
  const showReadout = (text: string, bounds: Rect): void => {
    const el = readoutRef.current
    if (!el) return
    el.textContent = text
    el.hidden = false
    el.style.left = `${bounds.x + bounds.w / 2}px`
    el.style.top = `${bounds.y + bounds.h + pad + 14 / zoom}px`
  }
  // ───────── snap guides: thin lines drawn while an edge or middle lines up ─────────
  const showGuides = (xs: readonly number[], ys: readonly number[]): void => {
    const root = ref.current
    if (!root) return
    const place = (selector: string, values: readonly number[], prop: 'left' | 'top'): void => {
      root.querySelectorAll<HTMLElement>(selector).forEach((el, i) => {
        const v = values[i]
        // Write only what changed: this runs on every pointer move, and a write that changes
        // nothing is still a DOM mutation.
        const hide = v === undefined
        if (el.hidden !== hide) el.hidden = hide
        if (v !== undefined && el.style[prop] !== `${v}px`) el.style[prop] = `${v}px`
      })
    }
    place('[data-guide="v"]', xs, 'left')
    place('[data-guide="h"]', ys, 'top')
  }
  const hideGuides = (): void => showGuides([], [])

  const hideReadout = (): void => {
    if (readoutRef.current) readoutRef.current.hidden = true
  }

  const announce = (message: string): void => {
    if (liveRef.current) liveRef.current.textContent = message
  }

  // ───────── pressing ─────────
  const startHandle = (e: PointerEvent<HTMLDivElement>, handleEl: HTMLElement): void => {
    const handle = handleEl.dataset['handle'] as TransformSession['handle'] | undefined
    if (!handle || !ref.current) return
    e.preventDefault()
    const groupEl = handleEl.closest<HTMLElement>('[data-group-box]')
    const owner = objectEl(handleEl)

    let ids: string[]
    if (groupEl) ids = movable.map((o) => o.id)
    else if (owner?.dataset['objectId']) ids = [owner.dataset['objectId']]
    else return
    const members = ids.flatMap((id) => {
      const o = objects.find((x) => x.id === id)
      return o && !o.locked ? [o] : []
    })
    if (members.length === 0) return
    const starts = members.map(toBox)
    const hostRect = (groupEl ?? owner)?.getBoundingClientRect()
    if (!hostRect) return
    const bounds = boundsOfBoxes(starts)

    const kind: TransformSession['kind'] =
      handle === 'rotate' ? 'rotate' : groupEl ? 'groupResize' : 'resize'
    session.current = {
      kind,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      handle,
      ids: members.map((o) => o.id),
      els: elsFor(members.map((o) => o.id)),
      starts,
      lockDefault: members.length === 1 ? keepsProportions(members[0] as SceneObject) : true,
      centerScreen: {
        x: hostRect.left + hostRect.width / 2,
        y: hostRect.top + hostRect.height / 2
      },
      centerPage:
        members.length === 1
          ? centerOf(starts[0] as Box)
          : { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 },
      groupEl,
      live: null
    }
    ref.current.setPointerCapture(e.pointerId)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (!interactive || e.button !== 0) return
    // Inside a note being edited, the press belongs to its text: caret and selection, not a drag.
    if (e.target instanceof Element && e.target.closest('[data-editing]')) return
    const handleEl =
      e.target instanceof Element ? e.target.closest<HTMLElement>('[data-handle]') : null
    if (handleEl) {
      startHandle(e, handleEl)
      return
    }
    const el = objectEl(e.target)
    const id = el?.dataset['objectId']
    if (!el || !id || !ref.current?.contains(el)) return

    // Pressing an object must not start a text selection or move the caret in the page.
    e.preventDefault()
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    // A second press on the same note, soon after and in the same place, is the start of a double
    // click. It only counts if the pointer is let go without having moved: a second press that
    // moves is still a drag. (The browser's own dblclick cannot be used: the layer captures the
    // pointer, which sends it to the layer instead of the note.)
    const prev = lastClick.current
    const secondPress =
      !!prev &&
      !additive &&
      interactive &&
      isEditable(el) &&
      prev.id === id &&
      performance.now() - prev.time < 450 &&
      Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 6
    const inGroup = selectedSet.has(id)
    if (additive) onSelect(id, 'toggle')
    else if (!inGroup) onSelect(id, 'replace')

    focusFromPointer.current = true
    el.focus({ preventScroll: true })
    focusFromPointer.current = false
    if (additive) return

    const group = inGroup ? [...selected] : [id]
    const free = group.filter((gid) => !objects.find((o) => o.id === gid)?.locked)
    session.current = {
      kind: 'move',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ids: free,
      els: elsFor(free),
      pressedId: id,
      collapseOnClick: inGroup && selected.length > 1,
      moved: false,
      secondPress,
      delta: { x: 0, y: 0 },
      snapStart:
        snap && free.length > 0
          ? boundsOfBoxes(objects.filter((o) => free.includes(o.id)).map(toBox))
          : null,
      snapTargets: snap
        ? objects.filter((o) => !free.includes(o.id)).map((o) => rotatedBounds(toBox(o)))
        : [],
      pageWidth: ref.current.getBoundingClientRect().width / zoom
    }
    ref.current.setPointerCapture(e.pointerId)
  }

  // ───────── moving the pointer ─────────
  const liveTransform = (s: TransformSession, e: PointerEvent<HTMLDivElement>): void => {
    const delta = screenToPageDelta({ x: e.clientX - s.startX, y: e.clientY - s.startY }, zoom)
    const first = s.starts[0] as Box
    let boxes: Box[]
    let label: string

    if (s.kind === 'resize') {
      const lock = s.lockDefault !== e.shiftKey // Shift flips what the object does by default
      const b = resize(first, s.handle as HandleId, delta, {
        keepAspect: lock,
        fromCenter: e.altKey
      })
      boxes = [b]
      label = `${Math.round(b.w)} × ${Math.round(b.h)}`
    } else if (s.kind === 'groupResize') {
      boxes = resizeGroup(s.starts, s.handle as CornerHandle, delta, { fromCenter: e.altKey })
      const r = boundsOfBoxes(boxes)
      label = `${Math.round(r.w)} × ${Math.round(r.h)}`
    } else {
      const pointer = { x: e.clientX, y: e.clientY }
      const start = { x: s.startX, y: s.startY }
      if (s.starts.length === 1) {
        const rotation = rotateAbout(first.rotation, s.centerScreen, start, pointer, {
          snap: e.shiftKey
        })
        boxes = [{ ...first, rotation }]
        label = `${Math.round(rotation)}°`
      } else {
        const deg = sweptAngle(s.centerScreen, start, pointer, { snap: e.shiftKey })
        boxes = rotateGroup(s.starts, s.centerPage, deg)
        label = `${round1(((deg % 360) + 360) % 360)}°`
      }
    }

    s.live = boxes
    boxes.forEach((b, i) => {
      const el = s.els[i]
      if (el) applyBox(el, b)
    })
    const bounds = boundsOfBoxes(boxes)
    if (s.groupEl) applyRect(s.groupEl, bounds, pad)
    showReadout(label, boxes.length === 1 ? rotatedBounds(boxes[0] as Box) : bounds)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    const s = session.current
    if (!s || e.pointerId !== s.pointerId) return
    if (s.kind !== 'move') {
      liveTransform(s, e)
      return
    }
    const sx = e.clientX - s.startX
    const sy = e.clientY - s.startY
    if (!s.moved && Math.hypot(sx, sy) < DRAG_THRESHOLD) return
    s.moved = true
    s.delta = screenToPageDelta({ x: sx, y: sy }, zoom)
    if (s.snapStart && !e.altKey) {
      const wanted = { ...s.snapStart, x: s.snapStart.x + s.delta.x, y: s.snapStart.y + s.delta.y }
      const r = snapMove(wanted, s.snapTargets, s.pageWidth, SNAP_PIXELS / zoom)
      s.delta = { x: s.delta.x + r.dx, y: s.delta.y + r.dy }
      showGuides(r.guidesX, r.guidesY)
    } else {
      hideGuides()
    }
    for (const el of s.els) el.style.translate = `${s.delta.x}px ${s.delta.y}px`
    if (groupRect && s.ids.length > 1) {
      const outline = ref.current?.querySelector<HTMLElement>('[data-group-box]')
      if (outline) {
        applyRect(
          outline,
          { ...groupRect, x: groupRect.x + s.delta.x, y: groupRect.y + s.delta.y },
          pad
        )
      }
    }
  }

  // ───────── letting go (or giving up) ─────────
  const endSession = (pointerId: number, commit: boolean): void => {
    const s = session.current
    if (!s || pointerId !== s.pointerId) return
    session.current = null
    try {
      ref.current?.releasePointerCapture(pointerId)
    } catch {
      /* already released */
    }

    if (s.kind === 'move') {
      hideGuides()
      if (s.moved && commit && s.ids.length > 0) flushSync(() => onMove(s.ids, s.delta))
      for (const el of s.els) el.style.translate = ''
      const outline = ref.current?.querySelector<HTMLElement>('[data-group-box]')
      if (outline && groupRect) {
        const delta = s.moved && commit ? s.delta : { x: 0, y: 0 }
        applyRect(
          outline,
          { ...groupRect, x: groupRect.x + delta.x, y: groupRect.y + delta.y },
          pad
        )
      }
      if (!s.moved && commit && s.secondPress) {
        lastClick.current = null
        onEdit(s.pressedId)
        return
      }
      lastClick.current =
        !s.moved && commit
          ? { id: s.pressedId, time: performance.now(), x: s.startX, y: s.startY }
          : null
      if (!s.moved && commit && s.collapseOnClick) onSelect(s.pressedId, 'replace')
      return
    }

    hideReadout()
    let finals = s.starts
    if (commit && s.live) {
      const live = s.live
      flushSync(() => onSetBoxes(new Map(s.ids.map((id, i) => [id, live[i] as Box]))))
      finals = live.map(roundForStorage)
    }
    // Leave the elements showing exactly what is stored (or what was there before).
    finals.forEach((b, i) => {
      const el = s.els[i]
      if (el) applyBox(el, b)
    })
    if (s.groupEl) applyRect(s.groupEl, boundsOfBoxes(finals), pad)
  }

  // ───────── the keyboard ─────────
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const el = objectEl(e.target)
    if (!el) return
    if (e.target instanceof Element && e.target.closest('[data-editing]')) return // the note's own editor
    if (
      e.key === 'Enter' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.shiftKey &&
      interactive &&
      isEditable(el)
    ) {
      e.preventDefault()
      onEdit(el.dataset['objectId'] ?? '')
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      if (session.current) {
        endSession(session.current.pointerId, false) // put everything back
        return
      }
      if (arrange) {
        // First Esc lets go of the selection; the next one leaves Arrange mode.
        if (selected.length > 0) onClearSelection()
        else onExitArrange()
        return
      }
      onClearSelection()
      onLeave()
      return
    }
    if (e.altKey) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'd') {
      e.preventDefault()
      onDuplicate()
      return
    }
    if (mod && key === 'a') {
      e.preventDefault()
      onSelectAll()
      return
    }
    if (mod && key === 'l') {
      e.preventDefault()
      onLock()
      announce('Lock toggled')
      return
    }
    if (!mod && (e.key === '[' || e.key === ']' || e.key === '{' || e.key === '}')) {
      e.preventDefault()
      onReorder(
        e.key === ']' ? 'forward' : e.key === '[' ? 'backward' : e.key === '}' ? 'front' : 'back'
      )
      announce(
        e.key === ']'
          ? 'Moved forward'
          : e.key === '['
            ? 'Moved backward'
            : e.key === '}'
              ? 'Brought to the front'
              : 'Sent to the back'
      )
      return
    }
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      onRemove()
      onRemoved()
      return
    }
    const step = e.shiftKey ? 10 : 1
    const dir = ARROWS[e.key]
    if (dir && !mod) {
      e.preventDefault()
      const ids = selected.length > 0 ? selected : [el.dataset['objectId'] ?? '']
      onMove(ids, { x: dir[0] * step, y: dir[1] * step })
      return
    }
    if (dir && mod) {
      // Control + arrow: Right and Down grow the width and height, Left and Up shrink them.
      e.preventDefault()
      announce(onTransform({ type: 'resize', dx: dir[0] * step, dy: dir[1] * step }))
      return
    }
    if (!mod && (e.key === ',' || e.key === '<' || e.key === '.' || e.key === '>')) {
      e.preventDefault()
      const turn = (e.key === ',' || e.key === '<' ? -1 : 1) * (e.shiftKey ? 15 : 1)
      announce(onTransform({ type: 'rotate', deg: turn }))
    }
  }

  const onFocus = (e: FocusEvent<HTMLDivElement>): void => {
    if (focusFromPointer.current || !interactive) return
    const id = objectEl(e.target)?.dataset['objectId']
    if (id && !selectedSet.has(id)) onSelect(id, 'replace') // arriving by Tab selects it
  }

  const rootStyle = { '--inv': 1 / zoom } as CSSProperties
  return (
    <div
      ref={ref}
      className={styles.layer}
      data-layer={layer}
      data-interactive={interactive || undefined}
      style={rootStyle}
      role="group"
      aria-label={layer === 'above' ? 'Objects on top of the text' : 'Objects behind the text'}
      aria-describedby={helpId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endSession(e.pointerId, true)}
      onPointerCancel={(e) => endSession(e.pointerId, false)}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onDragStart={(e) => e.preventDefault()}
    >
      <span id={helpId} className={styles.help}>
        Enter or a double click edits a note's text. Arrow keys move the selected object by 1 pixel,
        with Shift by 10. Control and arrow keys resize it. The comma and full stop keys turn it,
        with Shift by 15 degrees. Control and A select every object. Control and L locks or unlocks.
        The square bracket keys move it forward or backward in the stack, with Shift to the front or
        back. Control and D duplicates. Delete removes. Escape returns to the text.
      </span>
      <span ref={liveRef} className={styles.help} role="status" aria-live="polite" />
      {mine.map((o) => (
        <ObjectView
          key={o.id}
          object={o}
          selected={selectedSet.has(o.id)}
          interactive={interactive}
          handles={o.id === handlesFor}
          editing={o.id === editingId}
          onText={onText}
          onDone={onStopEditing}
        />
      ))}
      {groupRect && (
        <div
          className={styles.group}
          data-group-box
          style={{
            left: groupRect.x - pad,
            top: groupRect.y - pad,
            width: groupRect.w + pad * 2,
            height: groupRect.h + pad * 2
          }}
        >
          {(['nw', 'ne', 'se', 'sw'] as const).map((h) => (
            <i
              key={h}
              data-handle={h}
              style={{ cursor: h === 'nw' || h === 'se' ? 'nwse-resize' : 'nesw-resize' }}
            />
          ))}
          <b data-handle="rotate" />
          <u aria-hidden />
          <u aria-hidden />
          <u aria-hidden />
          <u aria-hidden />
        </div>
      )}
      <output ref={readoutRef} className={styles.readout} aria-hidden hidden />
      {[0, 1, 2, 3].map((i) => (
        <i key={`v${i}`} className={styles.guide} data-guide="v" aria-hidden hidden />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <i key={`h${i}`} className={styles.guide} data-guide="h" aria-hidden hidden />
      ))}
    </div>
  )
}
