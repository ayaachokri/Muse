import { z } from 'zod'

export const SEARCH_LIMITS = { queryMax: 200, terms: 8, results: 100 } as const
export const SEARCH_SORTS = ['best', 'updated', 'created', 'title'] as const
export type SearchSort = (typeof SEARCH_SORTS)[number]

export const SearchRequestSchema = z.strictObject({
  query: z.string().max(SEARCH_LIMITS.queryMax),
  folderId: z.uuid().nullable().optional(),
  tagId: z.uuid().optional(),
  includeArchived: z.boolean().optional(),
  sort: z.enum(SEARCH_SORTS).optional()
})
export type SearchRequest = z.infer<typeof SearchRequestSchema>

export const SearchResultSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  snippet: z.string(),
  tags: z.array(z.string()),
  folder: z.string().nullable(),
  isArchived: z.boolean(),
  updatedAt: z.number().int().nonnegative()
})
export type SearchResult = z.infer<typeof SearchResultSchema>

export const SearchResponseSchema = z.object({
  /** How many pages match; `results` holds at most `SEARCH_LIMITS.results` of them. */
  total: z.number().int().nonnegative(),
  results: z.array(SearchResultSchema)
})
export type SearchResponse = z.infer<typeof SearchResponseSchema>

/** The words to look for. Every one of them has to match. */
export function searchTerms(query: string): string[] {
  return [...new Set(query.split(/\s+/).filter(Boolean))].slice(0, SEARCH_LIMITS.terms)
}

/** Lower case without accents, remembering where each character came from. */
function fold(text: string): { plain: string; from: number[] } {
  let plain = ''
  const from: number[] = []
  let at = 0
  for (const char of text) {
    const bare = char
      .normalize('NFD')
      .replace(/\p{Mn}/gu, '')
      .toLowerCase()
    for (let i = 0; i < bare.length; i++) from.push(at)
    plain += bare
    at += char.length
  }
  from.push(text.length)
  return { plain, from }
}

/** Where the terms appear in the text, in order and without overlaps: [start, end) pairs. */
export function findMatches(text: string, terms: readonly string[]): [number, number][] {
  const { plain, from } = fold(text)
  const found: [number, number][] = []
  for (const term of terms) {
    const needle = fold(term).plain
    if (!needle) continue
    for (let i = plain.indexOf(needle); i >= 0; i = plain.indexOf(needle, i + needle.length)) {
      found.push([from[i]!, from[i + needle.length]!])
    }
  }
  found.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [start, end] of found) {
    const last = merged.at(-1)
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/** A short piece of the body around the first match. */
export function snippetOf(body: string, terms: readonly string[], length = 160): string {
  const text = body.replace(/\s+/g, ' ').trim()
  const first = findMatches(text, terms)[0]?.[0] ?? 0
  const start = Math.max(0, first - Math.floor(length / 4))
  const piece = text.slice(start, start + length)
  return `${start > 0 ? '…' : ''}${piece}${start + length < text.length ? '…' : ''}`
}
