import { isAllowedExternalUrl } from '../security'
import { NOTE_DOC_LIMITS, validateNoteDoc, type NoteDoc } from '../model/noteDoc'

/**
 * Reads Markdown or plain text into a MUSE page. Pure and forgiving: it understands what MUSE
 * pages can hold (headings 1–3, paragraphs, bullet / numbered / task lists, code blocks, bold,
 * italic, links) and turns everything else into plain text rather than losing it.
 * It never produces a document the database would refuse: the result is validated, and if that
 * fails the file is imported as plain paragraphs instead.
 */

type Json = Record<string, unknown>

export interface ParsedPage {
  title: string
  doc: NoteDoc
  /** What was simplified, in plain words. */
  notes: string[]
}

interface Mark {
  type: 'bold' | 'italic' | 'link'
  attrs?: { href: string }
}
const PUNCT = /[\\`*_{}[\]()#+\-.!|<>~"'&]/

class Notes {
  private readonly counts = new Map<string, number>()
  add(key: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
  }
  list(): string[] {
    const text: Record<string, (n: number) => string> = {
      image: (n) => `${n} ${n === 1 ? 'image' : 'images'} became text (“[Image: …]”).`,
      table: (n) => `${n} ${n === 1 ? 'table' : 'tables'} kept as plain lines.`,
      quote: (n) => `${n} ${n === 1 ? 'quote' : 'quotes'} lost the quote mark.`,
      rule: (n) => `${n} horizontal ${n === 1 ? 'rule' : 'rules'} left out.`,
      html: (n) => `${n} ${n === 1 ? 'line' : 'lines'} of HTML kept as text.`,
      link: (n) => `${n} ${n === 1 ? 'link' : 'links'} kept as text (only web and email addresses are links).`,
      depth: () => 'Some very deep nesting was flattened.',
      plain: () => 'The formatting was too complex, so the page was imported as plain text.'
    }
    return [...this.counts].map(([k, n]) => (text[k] ?? (() => k))(n))
  }
}

// ───────────────────────── inline ─────────────────────────

function pushText(out: Json[], text: string, marks: Mark[]): void {
  if (text === '') return
  const last = out[out.length - 1]
  const same =
    last &&
    last['type'] === 'text' &&
    JSON.stringify(last['marks'] ?? []) === JSON.stringify(marks.length ? marks : [])
  if (same) last['text'] = (last['text'] as string) + text
  else out.push({ type: 'text', text, ...(marks.length ? { marks } : {}) })
}

function closeOf(s: string, from: number, delim: string): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') {
      i++
      continue
    }
    if (s[i] === '`') {
      const run = /^`+/.exec(s.slice(i))![0]
      const end = s.indexOf(run, i + run.length)
      if (end > 0) i = end + run.length - 1
      continue
    }
    if (s.startsWith(delim, i)) {
      // a single * or _ must not be the start of a double one
      if (delim.length === 1 && s[i + 1] === delim) {
        i++
        continue
      }
      return i
    }
  }
  return -1
}

function inline(s: string, marks: Mark[], out: Json[], notes: Notes, depth = 0): void {
  let buf = ''
  const flush = () => {
    pushText(out, buf, marks)
    buf = ''
  }
  let i = 0
  while (i < s.length) {
    const c = s[i]!
    if (c === '\\' && i + 1 < s.length && PUNCT.test(s[i + 1]!)) {
      buf += s[i + 1]
      i += 2
      continue
    }
    if (c === '\\' && s[i + 1] === '\n') {
      flush()
      out.push({ type: 'hardBreak' })
      i += 2
      continue
    }
    if (c === ' ' && s.startsWith('  \n', i)) {
      flush()
      out.push({ type: 'hardBreak' })
      i += 3
      continue
    }
    if (c === '\n') {
      buf += ' '
      i++
      continue
    }
    if (c === '`') {
      const run = /^`+/.exec(s.slice(i))![0]
      const end = s.indexOf(run, i + run.length)
      if (end > 0) {
        buf += s.slice(i + run.length, end).replace(/\n/g, ' ')
        i = end + run.length
        continue
      }
    }
    if (c === '!' && s[i + 1] === '[') {
      const m = /^!\[([^\]]*)\]\(([^)]*)\)/.exec(s.slice(i))
      if (m) {
        notes.add('image')
        buf += `[Image: ${m[1] || 'picture'}]`
        i += m[0].length
        continue
      }
    }
    if (c === '[' && depth < 6) {
      const m = /^\[((?:\\.|[^\]\\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/.exec(s.slice(i))
      if (m) {
        const href = m[2]!
        if (isAllowedExternalUrl(href) && href.length <= NOTE_DOC_LIMITS.maxLinkLength) {
          flush()
          inline(m[1]!, [...marks, { type: 'link', attrs: { href } }], out, notes, depth + 1)
        } else {
          notes.add('link')
          buf += m[1]!.replace(/\\(.)/g, '$1')
        }
        i += m[0].length
        continue
      }
    }
    if (c === '*' || c === '_') {
      const delim = s.startsWith(c.repeat(3), i) ? c.repeat(3) : s.startsWith(c + c, i) ? c + c : c
      const intraword = c === '_' && i > 0 && /[A-Za-z0-9]/.test(s[i - 1]!)
      if (!intraword && depth < 6 && !/\s/.test(s[i + delim.length] ?? ' ')) {
        const end = closeOf(s, i + delim.length, delim)
        const after = s[end + delim.length]
        const ok =
          end > i + delim.length &&
          !/\s/.test(s[end - 1]!) &&
          !(c === '_' && after !== undefined && /[A-Za-z0-9]/.test(after))
        if (ok) {
          flush()
          const added: Mark[] =
            delim.length === 3
              ? [{ type: 'italic' }, { type: 'bold' }]
              : [{ type: delim.length === 2 ? 'bold' : 'italic' }]
          inline(s.slice(i + delim.length, end), [...marks, ...added], out, notes, depth + 1)
          i = end + delim.length
          continue
        }
      }
    }
    buf += c
    i++
  }
  flush()
}

const para = (text: string, notes: Notes): Json => {
  const content: Json[] = []
  inline(text, [], content, notes)
  while (content.length && content[content.length - 1]!['type'] === 'hardBreak') content.pop()
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' }
}

// ───────────────────────── blocks ─────────────────────────

const ITEM = /^( {0,12}|\t*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/
const RULE = /^ {0,3}([-*_])([ \t]*\1){2,}[ \t]*$/

const indentOf = (l: string): number => l.length - l.trimStart().length
const blank = (l: string): boolean => l.trim() === ''

function blocksOf(lines: string[], notes: Notes, level = 0): Json[] {
  const out: Json[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    if (blank(line)) {
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      const mark = fence[1]!
      const code: string[] = []
      i++
      while (i < lines.length && !new RegExp(`^ {0,3}${mark[0]}{${mark.length},}\\s*$`).test(lines[i]!)) {
        code.push(lines[i]!)
        i++
      }
      i++
      const lang = (fence[2] ?? '').slice(0, NOTE_DOC_LIMITS.maxLanguageLength)
      out.push({
        type: 'codeBlock',
        ...(lang ? { attrs: { language: lang } } : {}),
        ...(code.length ? { content: [{ type: 'text', text: code.join('\n') }] } : {})
      })
      continue
    }
    const h = HEADING.exec(line)
    if (h) {
      const text = h[2]!
      const content: Json[] = []
      inline(text, [], content, notes)
      out.push({
        type: 'heading',
        attrs: { level: Math.min(3, h[1]!.length) },
        ...(content.length ? { content } : {})
      })
      i++
      continue
    }
    if (RULE.test(line) && !ITEM.test(line)) {
      notes.add('rule')
      i++
      continue
    }
    const item = ITEM.exec(line)
    if (item) {
      const r = listFrom(lines, i, notes, level)
      out.push(r.node)
      i = r.next
      continue
    }
    // paragraph (or quote / table / html kept as text) until a blank line or another block
    const text: string[] = []
    while (i < lines.length && !blank(lines[i]!)) {
      const l = lines[i]!
      if (text.length && (FENCE.test(l) || HEADING.test(l) || ITEM.test(l))) break
      let t = l.trim() + (/ {2,}$/.test(l) ? '  ' : '')
      if (/^>/.test(t)) {
        t = t.replace(/^(>\s?)+/, '')
        notes.add('quote')
      } else if (/^\|.*\|$/.test(t)) notes.add('table')
      else if (/^<\/?[a-zA-Z][^>]*>/.test(t)) notes.add('html')
      text.push(t)
      i++
    }
    const asTable = text.every((t) => /^\|.*\|$/.test(t))
    if (asTable) {
      for (const t of text) out.push(para(t.replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, '   '), notes))
    } else out.push(para(text.join('\n'), notes))
  }
  return out
}

function listFrom(
  lines: string[],
  start: number,
  notes: Notes,
  level: number
): { node: Json; next: number } {
  const first = ITEM.exec(lines[start]!)!
  const ordered = /\d/.test(first[2]!)
  const baseIndent = first[1]!.replace(/\t/g, '    ').length
  const items: { body: string[]; checked: boolean | null }[] = []
  let i = start
  while (i < lines.length) {
    const m = ITEM.exec(lines[i]!)
    if (!m || m[1]!.replace(/\t/g, '    ').length !== baseIndent || /\d/.test(m[2]!) !== ordered) break
    const width = m[1]!.length + m[2]!.length + 1
    let first1 = m[3]!
    let checked: boolean | null = null
    const task = /^\[([ xX])\][ \t]+(.*)$/.exec(first1)
    if (task) {
      checked = task[1] !== ' '
      first1 = task[2]!
    }
    const body = [first1]
    i++
    while (i < lines.length) {
      const l = lines[i]!
      if (blank(l)) {
        // a blank line stays in the item only if the next non-blank line is indented under it
        let j = i
        while (j < lines.length && blank(lines[j]!)) j++
        if (j < lines.length && indentOf(lines[j]!) > baseIndent && !ITEM.test(lines[j]!.slice(0, 0))) {
          body.push('')
          i++
          continue
        }
        break
      }
      if (indentOf(l) <= baseIndent) break
      body.push(l.slice(Math.min(indentOf(l), width)))
      i++
    }
    items.push({ body, checked })
  }
  const useTasks = items[0]!.checked !== null
  const type = useTasks ? 'taskList' : ordered ? 'orderedList' : 'bulletList'
  if (level >= 10) notes.add('depth')
  const kids = items.map((it) => {
    const children =
      level >= 10 ? [para(it.body.join(' '), notes)] : blocksOf(it.body, notes, level + 1)
    const content = children.length ? children : [{ type: 'paragraph' }]
    return useTasks
      ? { type: 'taskItem', attrs: { checked: it.checked === true }, content }
      : { type: 'listItem', content }
  })
  const start1 = ordered ? Number(/\d+/.exec(first[2]!)![0]) : 1
  return {
    node: {
      type,
      ...(type === 'orderedList' && start1 > 1 ? { attrs: { start: start1 } } : {}),
      content: kids
    },
    next: i
  }
}

// ───────────────────────── entry points ─────────────────────────

function plainDoc(text: string): NoteDoc {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+$/g, ''))
    .filter((p) => p.trim() !== '')
  return {
    type: 'doc',
    content: paragraphs.length
      ? paragraphs.map((p) => {
          const content: Json[] = []
          p.split('\n').forEach((line, n) => {
            if (n > 0) content.push({ type: 'hardBreak' })
            if (line !== '') content.push({ type: 'text', text: line })
          })
          return content.length ? { type: 'paragraph', content } : { type: 'paragraph' }
        })
      : [{ type: 'paragraph' }]
  }
}

const cleanTitle = (t: string): string => t.replace(/\s+/g, ' ').trim().slice(0, 200)

/** `fileTitle` is the file name without its extension, used when the text names no title. */
export function parseMarkdown(raw: string, fileTitle: string): ParsedPage {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  const notes = new Notes()
  let lines = text.split('\n')
  let title = ''

  // A leading "# Title" line is the page title, not a heading in the body.
  const firstAt = lines.findIndex((l) => !blank(l))
  if (firstAt >= 0) {
    const h = /^ {0,3}#[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(lines[firstAt]!)
    if (h) {
      const content: Json[] = []
      inline(h[1]!, [], content, new Notes())
      title = cleanTitle(content.map((n) => (n['type'] === 'text' ? (n['text'] as string) : ' ')).join(''))
      lines = lines.slice(firstAt + 1)
    }
  }
  const blocks = blocksOf(lines, notes)
  let doc: NoteDoc = { type: 'doc', content: blocks.length ? blocks : [{ type: 'paragraph' }] }
  if (validateNoteDoc(doc) !== null) {
    const fallback = new Notes()
    fallback.add('plain')
    doc = plainDoc(lines.join('\n'))
    return { title: title || cleanTitle(fileTitle), doc, notes: fallback.list() }
  }
  return { title: title || cleanTitle(fileTitle), doc, notes: notes.list() }
}

export function parsePlainText(raw: string, fileTitle: string): ParsedPage {
  const text = raw.replace(/^\uFEFF/, '')
  return { title: cleanTitle(fileTitle), doc: plainDoc(text), notes: [] }
}
