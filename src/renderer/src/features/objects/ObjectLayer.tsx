import {
  useId,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement
} from 'react'
import { flushSync } from 'react-dom'
import type { ObjectLayerName, SceneObject } from '@shared/model/objects'
import { ObjectView } from './ObjectView'
import { screenToPageDelta, type Point } from './transform'
import styles from './ObjectLayer.module.css'

/** How far (screen pixels) the pointer must travel before a press becomes a drag. */
const DRAG_THRESHOLD = 3

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

interface Drag {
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
  delta: Point
}

interface Props {
  layer: ObjectLayerName
  objects: readonly SceneObject[]
  selected: readonly string[]
  /** 1 = 100%. Pointer movement is divided by this to get page pixels. */
  zoom: number
  interactive: boolean
  onSelect(id: string, how: 'replace' | 'toggle'): void
  onMove(ids: readonly string[], delta: Point): void
  onRemove(): void
  onDuplicate(): void
  onClearSelection(): void
  /** Hand the keyboard back to the page's text (Esc, or after deleting). */
  onLeave(): void
}

/**
 * One of the two object layers of a page. Pointer dragging and the keyboard equivalents both
 * live here, delegated from the layer, so 200 objects do not mean 200 sets of listeners.
 *
 * While dragging, ONLY a CSS `translate` on the dragged elements changes. Nothing re-renders per
 * mouse move, and the data changes once, on release.
 */
export function ObjectLayer({
  layer,
  objects,
  selected,
  zoom,
  interactive,
  onSelect,
  onMove,
  onRemove,
  onDuplicate,
  onClearSelection,
  onLeave
}: Props): ReactElement | null {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const focusFromPointer = useRef(false)
  const helpId = useId()

  const mine = useMemo(() => objects.filter((o) => o.layer === layer), [objects, layer])
  const selectedSet = useMemo(() => new Set(selected), [selected])

  if (mine.length === 0) return null

  const objectEl = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>('[data-object-id]') : null

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (!interactive || e.button !== 0) return
    const el = objectEl(e.target)
    const id = el?.dataset['objectId']
    if (!el || !id || !ref.current?.contains(el)) return

    // Pressing an object must not start a text selection or move the caret in the page.
    e.preventDefault()
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    const inGroup = selectedSet.has(id)
    if (additive) onSelect(id, 'toggle')
    else if (!inGroup) onSelect(id, 'replace')

    focusFromPointer.current = true
    el.focus({ preventScroll: true })
    focusFromPointer.current = false
    if (additive) return

    const group = inGroup ? [...selected] : [id]
    const movable = group.filter((gid) => !objects.find((o) => o.id === gid)?.locked)
    const els = movable.flatMap((gid) => {
      const found = ref.current?.ownerDocument.querySelector<HTMLElement>(
        `[data-object-id="${gid}"]`
      )
      return found ? [found] : []
    })
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ids: movable,
      els,
      pressedId: id,
      collapseOnClick: inGroup && selected.length > 1,
      moved: false,
      delta: { x: 0, y: 0 }
    }
    ref.current.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    const sx = e.clientX - d.startX
    const sy = e.clientY - d.startY
    if (!d.moved && Math.hypot(sx, sy) < DRAG_THRESHOLD) return
    d.moved = true
    d.delta = screenToPageDelta({ x: sx, y: sy }, zoom)
    for (const el of d.els) el.style.translate = `${d.delta.x}px ${d.delta.y}px`
  }

  const endDrag = (pointerId: number, commit: boolean): void => {
    const d = drag.current
    if (!d || pointerId !== d.pointerId) return
    drag.current = null
    try {
      ref.current?.releasePointerCapture(pointerId)
    } catch {
      /* already released */
    }
    if (d.moved && commit && d.ids.length > 0) flushSync(() => onMove(d.ids, d.delta))
    for (const el of d.els) el.style.translate = ''
    if (!d.moved && commit && d.collapseOnClick) onSelect(d.pressedId, 'replace')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const el = objectEl(e.target)
    if (!el) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (drag.current) {
        endDrag(drag.current.pointerId, false) // put everything back
        return
      }
      onClearSelection()
      onLeave()
      return
    }
    if (e.altKey) return
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      onDuplicate()
      return
    }
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      onRemove()
      onLeave()
      return
    }
    const dir = ARROWS[e.key]
    if (dir && !mod) {
      e.preventDefault()
      const step = e.shiftKey ? 10 : 1
      const ids = selected.length > 0 ? selected : [el.dataset['objectId'] ?? '']
      onMove(ids, { x: dir[0] * step, y: dir[1] * step })
    }
  }

  const onFocus = (e: React.FocusEvent<HTMLDivElement>): void => {
    if (focusFromPointer.current || !interactive) return
    const id = objectEl(e.target)?.dataset['objectId']
    if (id && !selectedSet.has(id)) onSelect(id, 'replace') // arriving by Tab selects it
  }

  return (
    <div
      ref={ref}
      className={styles.layer}
      data-layer={layer}
      data-interactive={interactive || undefined}
      role="group"
      aria-label={layer === 'above' ? 'Objects on top of the text' : 'Objects behind the text'}
      aria-describedby={helpId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e.pointerId, true)}
      onPointerCancel={(e) => endDrag(e.pointerId, false)}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onDragStart={(e) => e.preventDefault()}
    >
      <span id={helpId} className={styles.help}>
        Arrow keys move the selected object by 1 pixel, with Shift by 10. Delete removes it. Control
        and D duplicates it. Escape returns to the text.
      </span>
      {mine.map((o) => (
        <ObjectView
          key={o.id}
          object={o}
          selected={selectedSet.has(o.id)}
          interactive={interactive}
        />
      ))}
    </div>
  )
}
