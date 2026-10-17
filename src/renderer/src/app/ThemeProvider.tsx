import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { AppThemeSchema, DEFAULT_APP_THEME, type AppTheme } from '@shared/model/settings'

const CACHE_KEY = 'muse.theme'

/** Synchronous first paint: read the last theme from a local cache so Ink users never see a Paper flash. */
export function applyCachedTheme(): void {
  try {
    const cached = AppThemeSchema.safeParse(localStorage.getItem(CACHE_KEY))
    document.documentElement.dataset['theme'] = cached.success ? cached.data : DEFAULT_APP_THEME
  } catch {
    document.documentElement.dataset['theme'] = DEFAULT_APP_THEME
  }
}

interface ThemeContextValue {
  theme: AppTheme
  setTheme: (theme: AppTheme) => void
  /** Set when the last save to the database failed; the theme still applies for this session. */
  saveError: string | null
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useAppTheme must be used inside <ThemeProvider>')
  return ctx
}

/** The database is the source of truth; localStorage is only a first-paint cache. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const attr = AppThemeSchema.safeParse(document.documentElement.dataset['theme'])
    return attr.success ? attr.data : DEFAULT_APP_THEME
  })
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme
    try {
      localStorage.setItem(CACHE_KEY, theme)
    } catch {
      /* cache is optional */
    }
  }, [theme])

  // keep the native window buttons matching the theme (best effort)
  useEffect(() => {
    window.muse.window.applyTheme(theme).catch(() => undefined)
  }, [theme])

  useEffect(() => {
    let cancelled = false
    window.muse.settings
      .get('app.theme')
      .then((r) => {
        if (cancelled || !r.ok) return
        const parsed = AppThemeSchema.safeParse(r.data.value)
        if (parsed.success) setThemeState(parsed.data)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next)
    setSaveError(null)
    window.muse.settings
      .set({ key: 'app.theme', value: next })
      .then((r) => {
        if (!r.ok) setSaveError(r.error.message)
      })
      .catch(() => setSaveError('Could not save your choice.'))
  }, [])

  const value = useMemo(() => ({ theme, setTheme, saveError }), [theme, setTheme, saveError])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
