import { useCallback, useRef, useState } from 'react'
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
  type NewObjectSpec,
  type ObjectsState
} from './objectsState'
import type { Point } from './transform'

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
    clearSelection: clear,
    adopt
  }
}
