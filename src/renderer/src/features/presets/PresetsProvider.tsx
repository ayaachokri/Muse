import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import type { NoteStyle } from '@shared/model/noteStyle'
import type { UserTheme } from '@shared/model/userTheme'
import { presetRequestFor } from '../../themes/noteTheme'
import {
  favoriteIdSet,
  NO_PRESETS,
  withFavorite,
  withTheme,
  withoutTheme,
  type PresetsData
} from './presetsState'

export type Outcome<T> = ({ ok: true } & T) | { ok: false; message: string }

interface PresetsContextValue extends PresetsData {
  /** `loading` until the first list arrives; `error` if it never could. */
  status: 'loading' | 'ready' | 'error'
  /** Keep this page's whole current look as a new preset. */
  save: (name: string, style: NoteStyle) => Promise<Outcome<{ theme: UserTheme }>>
  /** Delete a preset. Pages that used it keep their look (the main process detaches them). */
  remove: (id: string) => Promise<Outcome<{ detachedNotes: number }>>
  /** Every favorited aesthetic and preset, by id. */
  favoriteIds: ReadonlySet<string>
  /** Ribbon (or un-ribbon) a built-in aesthetic or one of the person's presets. */
  setFavorite: (themeId: string, value: boolean) => Promise<Outcome<{ isFavorite: boolean }>>
}

const PresetsContext = createContext<PresetsContextValue | null>(null)

export function usePresets(): PresetsContextValue {
  const ctx = useContext(PresetsContext)
  if (!ctx) throw new Error('usePresets must be used inside <PresetsProvider>')
  return ctx
}

const BRIDGE_DOWN = 'MUSE could not reach its database. Try again in a moment.'

/** Loads the person's saved presets once and keeps them in step with what they save and delete. */
export function PresetsProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PresetsData>(NO_PRESETS)
  const [status, setStatus] = useState<PresetsContextValue['status']>('loading')

  useEffect(() => {
    let cancelled = false
    window.muse.themes
      .list()
      .then((r) => {
        if (cancelled) return
        if (r.ok) {
          setData({ themes: r.data.themes, favoriteBuiltIns: r.data.favoriteBuiltIns })
          setStatus('ready')
        } else setStatus('error')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [])

  const save = useCallback<PresetsContextValue['save']>(
    async (name, style) => {
      try {
        const r = await window.muse.themes.create(presetRequestFor(name, style, data.themes))
        if (!r.ok) return { ok: false, message: r.error.message }
        setData((d) => withTheme(d, r.data))
        return { ok: true, theme: r.data }
      } catch {
        return { ok: false, message: BRIDGE_DOWN }
      }
    },
    [data.themes]
  )

  const remove = useCallback<PresetsContextValue['remove']>(async (id) => {
    try {
      const r = await window.muse.themes.delete({ id })
      if (!r.ok) {
        // Already gone (deleted elsewhere): the list is simply out of date, so drop it.
        if (r.error.code === 'NOT_FOUND') setData((d) => withoutTheme(d, id))
        return { ok: false, message: r.error.message }
      }
      setData((d) => withoutTheme(d, id))
      return { ok: true, detachedNotes: r.data.detachedNotes }
    } catch {
      return { ok: false, message: BRIDGE_DOWN }
    }
  }, [])

  const setFavorite = useCallback<PresetsContextValue['setFavorite']>(async (themeId, value) => {
    try {
      const r = await window.muse.themes.setFavorite({ themeId, value })
      if (!r.ok) {
        // A preset deleted elsewhere: the list is out of date, so drop it.
        if (r.error.code === 'NOT_FOUND') setData((d) => withoutTheme(d, themeId))
        return { ok: false, message: r.error.message }
      }
      setData((d) => withFavorite(d, themeId, r.data.isFavorite))
      return { ok: true, isFavorite: r.data.isFavorite }
    } catch {
      return { ok: false, message: BRIDGE_DOWN }
    }
  }, [])

  const favoriteIds = useMemo(() => favoriteIdSet(data), [data])

  const value = useMemo(
    () => ({ ...data, status, save, remove, favoriteIds, setFavorite }),
    [data, status, save, remove, favoriteIds, setFavorite]
  )
  return <PresetsContext.Provider value={value}>{children}</PresetsContext.Provider>
}
