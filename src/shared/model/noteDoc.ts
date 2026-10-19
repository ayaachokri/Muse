import { isAllowedExternalUrl } from '../security'

/**
 * Rules for the rich-text document stored in `notes.content_json` (TipTap / ProseMirror JSON).
 * Pure functions, no Electron or Node imports: main uses them to validate every save, and
 * to derive the plain text, excerpt and word count that are stored next to the document.
 *
 * Phase 3 allows exactly what the editor offers: paragraphs, headings 1–3, bullet / numbered /
 * check lists, code blocks, line breaks, and bold / italic / link marks. Later phases extend
 * the allow-lists below when they add features (tables, images, colours, …).
 */

export interface NoteDoc {
  type: 'doc'
  content?: unknown[]
}

export const EMPTY_NOTE_DOC: NoteDoc = { type: 'doc', content: [{ type: 'paragraph' }] }

export const NOTE_DOC_LIMITS = {
  maxDepth: 24,
  maxNodes: 200_000,
  maxLinkLength: 2048,
  maxLanguageLength: 40
} as const

type Json = Record<string, unknown>

const BLOCKS = [
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'taskList',
  'codeBlock'
] as const
const INLINE = ['text', 'hardBreak'] as const

/** Which node types may appear directly inside each node type. */
const CHILDREN: Record<string, readonly string[]> = {
  doc: BLOCKS,
  paragraph: INLINE,
  heading: INLINE,
  codeBlock: ['text'],
  bulletList: ['listItem'],
  orderedList: ['listItem'],
  taskList: ['taskItem'],
  listItem: BLOCKS,
  taskItem: BLOCKS,
  text: [],
  hardBreak: []
}

const ALLOWED_MARKS = new Set(['bold', 'italic', 'link'])

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPrimitive = (v: unknown): boolean =>
  v === null || ['string', 'number', 'boolean'].includes(typeof v)

function checkAttrs(attrs: unknown, where: string): string | null {
  if (attrs === undefined) return null
  if (!isObject(attrs)) return `${where}: attrs must be an object`
  for (const [key, value] of Object.entries(attrs)) {
    if (!isPrimitive(value)) return `${where}: attribute "${key}" must be a simple value`
    if (typeof value === 'string' && value.length > 4096)
      return `${where}: attribute "${key}" is too long`
  }
  return null
}

function checkNodeAttrs(node: Json): string | null {
  const type = node['type'] as string
  const attrs = node['attrs']
  const generic = checkAttrs(attrs, type)
  if (generic) return generic
  const a = (isObject(attrs) ? attrs : {}) as Json

  if (type === 'heading') {
    const level = a['level']
    if (level !== 1 && level !== 2 && level !== 3) return 'heading: level must be 1, 2 or 3'
  }
  if (type === 'taskItem' && a['checked'] !== undefined && typeof a['checked'] !== 'boolean') {
    return 'taskItem: checked must be true or false'
  }
  if (type === 'orderedList' && a['start'] !== undefined && a['start'] !== null) {
    if (typeof a['start'] !== 'number' || !Number.isInteger(a['start']) || a['start'] < 1) {
      return 'orderedList: start must be a whole number of 1 or more'
    }
  }
  if (type === 'codeBlock') {
    const lang = a['language']
    if (lang !== undefined && lang !== null) {
      if (typeof lang !== 'string' || lang.length > NOTE_DOC_LIMITS.maxLanguageLength) {
        return 'codeBlock: invalid language'
      }
    }
  }
  return null
}

function checkMarks(marks: unknown): string | null {
  if (marks === undefined) return null
  if (!Array.isArray(marks)) return 'text: marks must be a list'
  for (const mark of marks) {
    if (!isObject(mark) || typeof mark['type'] !== 'string') return 'text: malformed mark'
    if (!ALLOWED_MARKS.has(mark['type'])) return `Formatting "${mark['type']}" is not supported yet`
    const generic = checkAttrs(mark['attrs'], `mark ${mark['type']}`)
    if (generic) return generic
    if (mark['type'] === 'link') {
      const href = isObject(mark['attrs']) ? mark['attrs']['href'] : undefined
      if (typeof href !== 'string' || href.length === 0) return 'link: missing address'
      if (href.length > NOTE_DOC_LIMITS.maxLinkLength) return 'link: address is too long'
      if (!isAllowedExternalUrl(href))
        return 'link: only http, https and mailto addresses are allowed'
    }
  }
  return null
}

/**
 * Returns a short human-readable reason if `value` is not an acceptable note document,
 * or `null` when it is. Never throws.
 */
export function validateNoteDoc(value: unknown): string | null {
  if (!isObject(value) || value['type'] !== 'doc') return 'Document must be an object of type "doc"'
  let nodes = 0

  const visit = (node: unknown, parentType: string, depth: number): string | null => {
    if (depth > NOTE_DOC_LIMITS.maxDepth) return 'Document is nested too deeply'
    if (++nodes > NOTE_DOC_LIMITS.maxNodes) return 'Document has too many elements'
    if (!isObject(node) || typeof node['type'] !== 'string') return 'Malformed document node'
    const type = node['type']

    const allowedHere = CHILDREN[parentType]
    if (!(type in CHILDREN) || !allowedHere || !allowedHere.includes(type)) {
      return `"${type}" is not allowed inside "${parentType}"`
    }
    const attrError = checkNodeAttrs(node)
    if (attrError) return attrError

    if (type === 'text') {
      if (typeof node['text'] !== 'string') return 'text: missing text'
      return checkMarks(node['marks'])
    }
    if (type === 'hardBreak') return null

    const content = node['content']
    if (content === undefined) return null
    if (!Array.isArray(content)) return `${type}: content must be a list`
    for (const child of content) {
      const err = visit(child, type, depth + 1)
      if (err) return err
    }
    return null
  }

  const content = value['content']
  if (content === undefined) return null
  if (!Array.isArray(content)) return 'doc: content must be a list'
  for (const child of content) {
    const err = visit(child, 'doc', 1)
    if (err) return err
  }
  return null
}

// ───────────────────────── derived data ─────────────────────────

export interface NoteDocSummary {
  plainText: string
  excerpt: string
  wordCount: number
}

export const EXCERPT_LENGTH = 160

function inlineText(node: Json): string {
  const content = Array.isArray(node['content']) ? (node['content'] as unknown[]) : []
  let out = ''
  for (const child of content) {
    if (!isObject(child)) continue
    if (child['type'] === 'text' && typeof child['text'] === 'string') out += child['text']
    else if (child['type'] === 'hardBreak') out += '\n'
  }
  return out
}

function collectLines(node: Json, lines: string[]): void {
  const type = node['type']
  if (type === 'paragraph' || type === 'heading' || type === 'codeBlock') {
    lines.push(inlineText(node))
    return
  }
  const content = Array.isArray(node['content']) ? (node['content'] as unknown[]) : []
  for (const child of content) if (isObject(child)) collectLines(child, lines)
}

let segmenter: Intl.Segmenter | null = null

/** Counts words in any script (Latin, Japanese, Chinese, …) using the platform's word segmenter. */
export function countWords(text: string): number {
  if (text.trim() === '') return 0
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' })
  let n = 0
  for (const part of segmenter.segment(text)) if (part.isWordLike) n++
  return n
}

/** Plain text, a short excerpt for cards, and a word count. Assumes a validated document. */
export function summarizeNoteDoc(doc: NoteDoc): NoteDocSummary {
  const lines: string[] = []
  collectLines(doc as unknown as Json, lines)
  const plainText = lines.filter((l) => l.trim() !== '').join('\n')
  const flat = plainText.replace(/\s+/g, ' ').trim()
  const excerpt = Array.from(flat).slice(0, EXCERPT_LENGTH).join('')
  return { plainText, excerpt, wordCount: countWords(plainText) }
}
