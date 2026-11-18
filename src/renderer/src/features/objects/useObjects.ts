import { useCallback, useRef, useState } from 'react'
import type { NoteDoc } from '@shared/model/noteDoc'
import type { SceneObject } from '@shared/model/objects'
import {
  addObject,
  clearSelection,
  duplicateSelected,
  emptyObjects,
  moveObjects,
  placeNew,
  removeSelected,
  replaceObjects,
  select,
  alignSelected,
  distributeSelected,
  reorderSelected,
  selectEverything,
  selectIds,
  selectLayer,
  setBoxes,
  setLayerSelected,
  setLocked,
  setOpacitySelected,
  setStyleSelected,
  setTextOf,
  transformSelected,
  type NewObjectSpec,
  type SelectionOp,
  type StackMove,
  type StylePatch,
  type ObjectsState
} from './objectsState'
import type { AlignMode, Box, DistributeAxis, Point } from './transform'

export interface ObjectsApi {
  objects: readonly SceneObject[]
  selected: readonly string[]
  /** Always the latest list, even inside a callback that was created earlier (used when saving). */
  objectsRef: { readonly current: ObjectsState }
  /** Add an object centred on `center` (page pixels), inside a page `pageWidth` wide. */
  add(spec: NewObjectSpec, center: Point, pageWidth: number): void
  remove(): void
  duplicate(): void
  /** Move objects by a page-space amount. */
  moveBy(ids: readonly string[], delta: Point): void
  select(id: string, how: 'replace' | 'toggle'): void
  /** Select several at once (marquee). */
  selectMany(ids: readonly string[], how: 'replace' | 'add'): void
  /** Select every object people can reach: just those on top of the text, or both layers. */
  selectAll(both?: boolean): void
  /** Lock or unlock the selection. */
  lock(locked: boolean): void
  /** Put the selection behind or in front of the text. */
  setLayer(layer: 'below' | 'above'): void
  /** Change where the selection sits in the stack. */
  reorder(how: StackMove): void
  align(mode: AlignMode): void
  /** Replace the text of a sticky note or text box. */
  setText(id: string, doc: NoteDoc): void
  /** Change how the selection looks (null takes a setting away). */
  setStyle(patch: StylePatch): void
  setOpacity(opacity: number): void
  distribute(axis: DistributeAxis): void
  /** Replace the position, size and rotation of some objects in one step. */
  setBoxes(updates: ReadonlyMap<string, Box>): void
  /** Resize or rotate the selection from the keyboard. Returns a short sentence to announce. */
  transform(op: SelectionOp): string
  clearSelection(): void
  /** Put a freshly loaded list in place. Not an edit. */
  adopt(objects: readonly SceneObject[]): void
}

/**
 * Owns the page's objects. A change to the objects themselves calls `onEdited` (the page now has
 * unsaved changes); changing the selection does not. Pass a stable `onEdited` (useCallback).
 */
export function useObjects(initial: readonly SceneObject[], onEdited: () => void): ObjectsApi {
  const [state, setState] = useState<ObjectsState>(() => emptyObjects(initial))
  // The instant truth that save logic and event handlers read, like the editor's other refs.
  const ref = useRef<ObjectsState>(state)

  const commit = useCallback(
    (next: ObjectsState, isEdit: boolean) => {
      if (next === ref.current) return
      ref.current = next
      setState(next)
      if (isEdit) onEdited()
    },
    [onEdited]
  )

  const add = useCallback(
    (spec: NewObjectSpec, center: Point, pageWidth: number) =>
      commit(
        addObject(ref.current, placeNew(ref.current, spec, crypto.randomUUID(), center, pageWidth)),
        true
      ),
    [commit]
  )
  const remove = useCallback(() => commit(removeSelected(ref.current), true), [commit])
  const duplicate = useCallback(
    () =>
      commit(
        duplicateSelected(ref.current, () => crypto.randomUUID()),
        true
      ),
    [commit]
  )
  const moveBy = useCallback(
    (ids: readonly string[], delta: Point) => commit(moveObjects(ref.current, ids, delta), true),
    [commit]
  )
  const selectOne = useCallback(
    (id: string, how: 'replace' | 'toggle') => commit(select(ref.current, id, how), false),
    [commit]
  )
  const selectMany = useCallback(
    (ids: readonly string[], how: 'replace' | 'add') =>
      commit(selectIds(ref.current, ids, how), false),
    [commit]
  )
  const selectAll = useCallback(
    (both: boolean = false) =>
      commit(both ? selectEverything(ref.current) : selectLayer(ref.current, 'above'), false),
    [commit]
  )
  const setText = useCallback(
    (id: string, doc: NoteDoc) => commit(setTextOf(ref.current, id, doc), true),
    [commit]
  )
  const setStyle = useCallback(
    (patch: StylePatch) => commit(setStyleSelected(ref.current, patch), true),
    [commit]
  )
  const setOpacity = useCallback(
    (v: number) => commit(setOpacitySelected(ref.current, v), true),
    [commit]
  )
  const lock = useCallback((v: boolean) => commit(setLocked(ref.current, v), true), [commit])
  const setLayer = useCallback(
    (layer: 'below' | 'above') => commit(setLayerSelected(ref.current, layer), true),
    [commit]
  )
  const reorder = useCallback(
    (how: StackMove) => commit(reorderSelected(ref.current, how), true),
    [commit]
  )
  const align = useCallback(
    (mode: AlignMode) => commit(alignSelected(ref.current, mode), true),
    [commit]
  )
  const distribute = useCallback(
    (axis: DistributeAxis) => commit(distributeSelected(ref.current, axis), true),
    [commit]
  )
  const setBoxesCb = useCallback(
    (updates: ReadonlyMap<string, Box>) => commit(setBoxes(ref.current, updates), true),
    [commit]
  )
  const transform = useCallback(
    (op: SelectionOp): string => {
      const before = ref.current
      const next = transformSelected(before, op)
      if (next === before) return 'No change'
      commit(next, true)
      const moved = next.objects.filter((o) => next.selected.includes(o.id) && !o.locked)
      const only = moved.length === 1 ? moved[0] : undefined
      if (only) {
        return op.type === 'rotate'
          ? `Rotated to ${Math.round(only.rotation)} degrees`
          : `Size ${Math.round(only.w)} by ${Math.round(only.h)}`
      }
      return op.type === 'rotate' ? 'Group rotated' : 'Group resized'
    },
    [commit]
  )
  const clear = useCallback(() => commit(clearSelection(ref.current), false), [commit])
  const adopt = useCallback(
    (objects: readonly SceneObject[]) => commit(replaceObjects(objects), false),
    [commit]
  )

  return {
    objects: state.objects,
    selected: state.selected,
    objectsRef: ref,
    add,
    remove,
    duplicate,
    moveBy,
    select: selectOne,
    selectMany,
    selectAll,
    lock,
    setLayer,
    reorder,
    align,
    distribute,
    setText,
    setStyle,
    setOpacity,
    setBoxes: setBoxesCb,
    transform,
    clearSelection: clear,
    adopt
  }
}
