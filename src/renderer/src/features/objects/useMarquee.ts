import { useRef, type PointerEvent, type RefObject } from 'react'
import type { SceneObject } from '@shared/model/objects'
import { rotatedBounds, type Rect } from './transform'

/** Pointer travel (screen pixels) below which an Alt-press counts as a click, not a drag. */
const CLICK_SLOP = 3

export interface Marquee {
  /** Put this on the page's marquee element; it is drawn, and measured, in page pixels. */
  boxRef: RefObject<HTMLDivElement | null>
  /** Call from the page's capture-phase pointer-down. True when it began a marquee. */
  start(e: PointerEvent<HTMLElement>): boolean
  move(e: PointerEvent<HTMLElement>): void
  end(e: PointerEvent<HTMLElement>): void
  cancel(e: PointerEvent<HTMLElement>): void
}

interface Options {
  zoom: number
  /** True in Arrange mode: a plain drag on the page makes the marquee, no Alt needed. */
  always?: boolean
  /** The objects a marquee can pick (read when the gesture ends): which layers count is up to the page. */
  getObjects(): readonly SceneObject[]
  onPick(ids: readonly string[], how: 'replace' | 'add'): void
  /** Called with the ids that were picked, so the keyboard can move to them. */
  onPicked?(ids: readonly string[]): void
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/**
 * Alt-drag across the page to select several objects at once. A plain drag stays what it always
 * was, selecting text; the Alt key is what says "I mean the objects".
 */
export function useMarquee({ zoom, always, getObjects, onPick, onPicked }: Options): Marquee {
  const boxRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    pointerId: number
    startX: number
    startY: number
    /** Where the page's top-left corner is on screen, measured when the gesture began. */
    originX: number
    originY: number
    add: boolean
  } | null>(null)

  const toPage = (d: NonNullable<typeof drag.current>, x: number, y: number) => ({
    x: (x - d.originX) / zoom,
    y: (y - d.originY) / zoom
  })

  const rectOf = (d: NonNullable<typeof drag.current>, e: PointerEvent<HTMLElement>): Rect => {
    const a = toPage(d, d.startX, d.startY)
    const b = toPage(d, e.clientX, e.clientY)
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y)
    }
  }

  const reset = (): void => {
    const el = boxRef.current
    if (!el) return
    el.removeAttribute('data-active')
    el.style.left = '0px'
    el.style.top = '0px'
    el.style.width = '0px'
    el.style.height = '0px'
  }

  const start: Marquee['start'] = (e) => {
    if ((!e.altKey && !always) || e.button !== 0 || !boxRef.current) return false
    const target = e.target
    if (
      target instanceof Element &&
      target.closest('[data-object-id], [data-handle], [data-group-box]')
    )
      return false
    // While idle the marquee element sits at the page's origin with no size: measure it there.
    const origin = boxRef.current.getBoundingClientRect()
    e.preventDefault() // no text selection, no caret
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: origin.left,
      originY: origin.top,
      add: e.shiftKey
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    return true
  }

  const move: Marquee['move'] = (e) => {
    const d = drag.current
    const el = boxRef.current
    if (!d || !el || e.pointerId !== d.pointerId) return
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < CLICK_SLOP) return
    const r = rectOf(d, e)
    el.setAttribute('data-active', '')
    el.style.left = `${r.x}px`
    el.style.top = `${r.y}px`
    el.style.width = `${r.w}px`
    el.style.height = `${r.h}px`
  }

  const end: Marquee['end'] = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    const dragged = Math.hypot(e.clientX - d.startX, e.clientY - d.startY) >= CLICK_SLOP
    const rect = rectOf(d, e)
    reset()
    if (!dragged) {
      if (!d.add) onPick([], 'replace') // Alt-click on empty page: let go of the selection
      return
    }
    const hit = getObjects()
      .filter((o) => overlaps(rect, rotatedBounds(o)))
      .map((o) => o.id)
    onPick(hit, d.add ? 'add' : 'replace')
    if (hit.length > 0) onPicked?.(hit)
  }

  const cancel: Marquee['cancel'] = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    reset()
  }

  return { boxRef, start, move, end, cancel }
}
