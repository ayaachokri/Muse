import { z } from 'zod'

/**
 * How each page was last looked at: its zoom, and whether it was left in Arrange mode. This is
 * about the view, not the page, so it lives with the app's settings: changing it never makes a
 * page "unsaved" and never touches its revision.
 *
 * One small map, page id → view, capped so it can never grow without bound. The pages looked at
 * longest ago are forgotten first.
 */
export const VIEW_PAGES_KEY = 'view.pages' as const
export const VIEW_LIMITS = { maxPages: 200, maxChars: 30_000 } as const

export const PageViewSchema = z.strictObject({
  zoom: z.number().min(0.5).max(2),
  arrange: z.boolean()
})
export type PageView = z.infer<typeof PageViewSchema>

/** What a page looks like when nothing has been remembered about it. */
export const DEFAULT_VIEW: PageView = { zoom: 1, arrange: false }

const PAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ViewPagesSchema = z.record(z.string().regex(PAGE_ID), PageViewSchema)
export type ViewPages = Record<string, PageView>

export const isDefaultView = (v: PageView): boolean => v.zoom === 1 && !v.arrange

/** Strict: is this text a valid saved map? Used when something tries to write it. */
export function isValidViewPagesText(text: string): boolean {
  if (text.length > VIEW_LIMITS.maxChars) return false
  try {
    const parsed = ViewPagesSchema.safeParse(JSON.parse(text))
    return parsed.success && Object.keys(parsed.data).length <= VIEW_LIMITS.maxPages
  } catch {
    return false
  }
}

/** The value a write must carry. */
export const ViewPagesTextSchema = z
  .string()
  .max(VIEW_LIMITS.maxChars)
  .refine(isValidViewPagesText, 'That is not a valid saved view.')

/** Forgiving: read whatever is there, keep the entries that are sound, and never throw. */
export function parseViewPages(text: string | null | undefined): ViewPages {
  if (!text || text.length > VIEW_LIMITS.maxChars) return {}
  try {
    const raw: unknown = JSON.parse(text)
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
    const out: ViewPages = {}
    for (const [id, value] of Object.entries(raw)) {
      const view = PageViewSchema.safeParse(value)
      if (PAGE_ID.test(id) && view.success) out[id] = view.data
    }
    const ids = Object.keys(out)
    for (const id of ids.slice(0, Math.max(0, ids.length - VIEW_LIMITS.maxPages))) delete out[id]
    return out
  } catch {
    return {}
  }
}

/**
 * Remember (or forget) one page's view. A page back to its default is simply removed, so the map
 * only holds pages that were left in some special way. The page just changed becomes the newest.
 */
export function withPageView(map: ViewPages, id: string, view: PageView): ViewPages {
  const next: ViewPages = { ...map }
  delete next[id]
  if (isDefaultView(view)) return next
  next[id] = { zoom: Math.round(view.zoom * 100) / 100, arrange: view.arrange }
  const ids = Object.keys(next)
  for (const old of ids.slice(0, Math.max(0, ids.length - VIEW_LIMITS.maxPages))) delete next[old]
  return next
}

export const serializeViewPages = (map: ViewPages): string => JSON.stringify(map)
