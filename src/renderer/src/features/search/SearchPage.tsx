import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { folderTree } from '@shared/model/library'
import {
  findMatches,
  SEARCH_LIMITS,
  searchTerms,
  type SearchRequest,
  type SearchResponse,
  type SearchSort
} from '@shared/model/search'
import { PageHeader } from '../../design-system'
import { formatNoteDate } from '../notebooks/formatNoteDate'
import libraryStyles from '../notebooks/Library.module.css'
import { useLibrary } from '../notebooks/useLibrary'
import styles from './SearchPage.module.css'

interface Choices {
  query: string
  folder: string // 'all', 'none' or a folder id
  tag: string // '' or a tag id
  sort: SearchSort
  archived: boolean
}
// Kept while MUSE is open, so coming back from a result shows the same search.
let remembered: Choices = { query: '', folder: 'all', tag: '', sort: 'best', archived: false }

function Marked({ text, terms }: { text: string; terms: string[] }) {
  const parts: ReactNode[] = []
  let at = 0
  for (const [start, end] of findMatches(text, terms)) {
    parts.push(text.slice(at, start), <mark key={start}>{text.slice(start, end)}</mark>)
    at = end
  }
  parts.push(text.slice(at))
  return <>{parts}</>
}

export function SearchPage() {
  const [choices, setChoices] = useState(remembered)
  const [found, setFound] = useState<{ for: string; data: SearchResponse } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { library } = useLibrary()
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { key } = useLocation()

  // Each visit, including Ctrl+F while already here, puts the cursor in the box.
  useEffect(() => {
    input.current?.select()
    input.current?.focus()
  }, [key])

  const choose = (change: Partial<Choices>) => {
    remembered = { ...choices, ...change }
    setChoices(remembered)
  }

  const request: SearchRequest = { query: choices.query, sort: choices.sort }
  if (library.folders.some((f) => f.id === choices.folder)) request.folderId = choices.folder
  if (choices.folder === 'none') request.folderId = null
  if (library.tags.some((t) => t.id === choices.tag)) request.tagId = choices.tag
  if (choices.archived) request.includeArchived = true
  const asked = JSON.stringify(request)
  const terms = searchTerms(choices.query)

  useEffect(() => {
    const req = JSON.parse(asked) as SearchRequest
    if (searchTerms(req.query).length === 0) return
    let cancelled = false
    // A short pause, so a search does not run for every key while typing.
    const timer = window.setTimeout(() => {
      window.muse.notes
        .search(req)
        .catch(() => null)
        .then((result) => {
          if (cancelled) return
          if (result?.ok) setFound({ for: asked, data: result.data })
          setError(result?.ok ? null : (result?.error.message ?? 'Could not search.'))
        })
    }, 150)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [asked])

  const data = terms.length > 0 ? found?.data : undefined
  const current = found?.for === asked

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Search"
        description="Titles, pages, sticky notes, text boxes, tags and folder names. Ctrl+F from anywhere."
      />
      <input
        ref={input}
        type="search"
        className={styles.query}
        aria-label="Search your pages"
        placeholder="What are you looking for?"
        maxLength={SEARCH_LIMITS.queryMax}
        value={choices.query}
        onChange={(e) => choose({ query: e.target.value })}
        onKeyDown={(e) => {
          const first = data?.results[0]
          if (e.key === 'Enter' && current && first) void navigate(`/notebooks/${first.id}`)
        }}
      />
      <div className={libraryStyles.filters}>
        <label className={libraryStyles.field}>
          Folder
          <select value={choices.folder} onChange={(e) => choose({ folder: e.target.value })}>
            <option value="all">All folders</option>
            <option value="none">No folder</option>
            {folderTree(library.folders).map(({ folder, depth }) => (
              <option key={folder.id} value={folder.id}>
                {'— '.repeat(depth) + folder.name}
              </option>
            ))}
          </select>
        </label>
        <label className={libraryStyles.field}>
          Tag
          <select value={choices.tag} onChange={(e) => choose({ tag: e.target.value })}>
            <option value="">Any tag</option>
            {library.tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className={libraryStyles.field}>
          Sort by
          <select
            value={choices.sort}
            onChange={(e) => choose({ sort: e.target.value as SearchSort })}
          >
            <option value="best">Title matches first</option>
            <option value="updated">Last edited</option>
            <option value="created">Date created</option>
            <option value="title">Title</option>
          </select>
        </label>
        <label className={libraryStyles.check}>
          <input
            type="checkbox"
            checked={choices.archived}
            onChange={(e) => choose({ archived: e.target.checked })}
          />
          Include archive
        </label>
      </div>

      {error && (
        <p role="alert" className={libraryStyles.error}>
          {error}
        </p>
      )}
      <p role="status" className={styles.meta}>
        {data && current
          ? data.total === 0
            ? 'No pages match.'
            : data.total > data.results.length
              ? `Showing ${data.results.length} of ${data.total} pages.`
              : `${data.total} ${data.total === 1 ? 'page' : 'pages'}.`
          : ''}
      </p>
      <ul className={styles.results}>
        {data?.results.map((r) => (
          <li key={r.id}>
            <Link to={`/notebooks/${r.id}`} className={styles.result}>
              <span className={styles.name}>
                <Marked text={r.title || 'Untitled page'} terms={terms} />
              </span>
              <span className={styles.snippet}>
                <Marked text={r.snippet} terms={terms} />
              </span>
              <span className={styles.meta}>
                {[
                  formatNoteDate(r.updatedAt),
                  r.folder,
                  r.isArchived ? 'Archived' : null,
                  ...r.tags.map((t) => `#${t}`)
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
