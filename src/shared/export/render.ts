import { isAllowedExternalUrl } from '../security'
import type { SceneObject } from '../model/objects'

/**
 * Turns a page into text, Markdown or HTML. Pure: no Electron, no disk. The page is exported as a
 * clean copy (reading order, plain typography); the aesthetic and free placement are not kept.
 * Notes and text boxes follow the page text, in top-to-bottom order; pictures are listed too.
 */

export interface ExportPicture {
  name: string
  /** Present when the picture can be embedded (HTML / PDF). */
  dataUri?: string
}

export interface ExportInput {
  title: string
  content: unknown
  objects: readonly SceneObject[]
  /** Imported pictures by asset id; an id missing here is a picture MUSE could not find. */
  pictures: ReadonlyMap<string, ExportPicture>
  createdAt: number
  updatedAt: number
}

export interface Rendered {
  text: string
  /** What was left out or could not be found, in plain words. */
  notes: string[]
}

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const kids = (n: Json): Json[] =>
  (Array.isArray(n['content']) ? (n['content'] as unknown[]) : []).filter(isObj)
const attr = (n: Json, k: string): unknown => (isObj(n['attrs']) ? n['attrs'][k] : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const titleOf = (t: string): string => t.trim() || 'Untitled page'

// ───────────────────────── reading order and what is kept ─────────────────────────

interface Piece {
  object: SceneObject
  label: string
}

function ordered(objects: readonly SceneObject[]): SceneObject[] {
  return [...objects].sort((a, b) => a.y - b.y || a.x - b.x)
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

function decorationNote(objects: readonly SceneObject[]): string | null {
  const n = objects.filter(
    (o) => o.kind === 'shape' || (o.kind === 'sticker' && o.source.type === 'builtin')
  ).length
  return n > 0 ? `${plural(n, 'decoration', 'decorations')} (shapes and stickers) not included.` : null
}

function pieces(objects: readonly SceneObject[]): Piece[] {
  const out: Piece[] = []
  for (const o of ordered(objects)) {
    if (o.kind === 'sticky') out.push({ object: o, label: 'Sticky note' })
    else if (o.kind === 'textbox') out.push({ object: o, label: 'Text box' })
    else if (o.kind === 'image' && o.source.type === 'asset') out.push({ object: o, label: 'Picture' })
    else if (o.kind === 'sticker' && o.source.type === 'asset')
      out.push({ object: o, label: 'Picture' })
  }
  return out
}

// ───────────────────────── plain text & Markdown ─────────────────────────

type Flavor = 'md' | 'txt'

function mdEscape(s: string): string {
  return s.replace(/([\\`*_[\]<>])/g, '\\$1')
}
function mdLineStart(s: string): string {
  return s.replace(/^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/, '$1\\$2')
}
const mdUrl = (u: string): string =>
  u.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/</g, '%3C').replace(/>/g, '%3E')

/** Keep spaces outside the marker: "** bold**" is not bold in Markdown. */
function wrapMd(text: string, marker: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)
  if (!m || m[2] === '') return text
  return `${m[1]}${marker}${m[2]}${marker}${m[3]}`
}

function inline(node: Json, flavor: Flavor): string {
  let out = ''
  for (const c of kids(node)) {
    if (c['type'] === 'hardBreak') {
      out += flavor === 'md' ? '  \n' : '\n'
      continue
    }
    if (c['type'] !== 'text') continue
    const raw = str(c['text'])
    if (flavor === 'txt') {
      out += raw
      continue
    }
    let t = mdEscape(raw)
    const marks = (Array.isArray(c['marks']) ? c['marks'] : []).filter(isObj)
    const has = (type: string): Json | undefined => marks.find((m) => m['type'] === type)
    if (has('italic')) t = wrapMd(t, '*')
    if (has('bold')) t = wrapMd(t, '**')
    const link = has('link')
    const href = link && isObj(link['attrs']) ? str(link['attrs']['href']) : ''
    if (href && isAllowedExternalUrl(href)) t = `[${t}](${mdUrl(href)})`
    out += t
  }
  return out
}

function blocks(nodes: Json[], flavor: Flavor, indent: string): string[] {
  const lines: string[] = []
  const gap = () => {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
  }
  for (const n of nodes) {
    const type = n['type']
    if (type === 'paragraph') {
      gap()
      const text = inline(n, flavor)
      for (const l of text.split('\n')) lines.push(indent + (flavor === 'md' ? mdLineStart(l) : l))
    } else if (type === 'heading') {
      gap()
      const level = Number(attr(n, 'level')) || 1
      const text = inline(n, flavor).replace(/\n/g, ' ')
      lines.push(indent + (flavor === 'md' ? `${'#'.repeat(level)} ${text}` : text))
    } else if (type === 'codeBlock') {
      gap()
      const code = kids(n).map((c) => str(c['text'])).join('')
      if (flavor === 'md') {
        const fence = '`'.repeat(Math.max(3, longestRun(code, '`') + 1))
        lines.push(`${indent}${fence}${str(attr(n, 'language'))}`)
        for (const l of code.split('\n')) lines.push(indent + l)
        lines.push(`${indent}${fence}`)
      } else for (const l of code.split('\n')) lines.push(`${indent}    ${l}`)
    } else if (type === 'bulletList' || type === 'orderedList' || type === 'taskList') {
      gap()
      let num = Number(attr(n, 'start')) || 1
      for (const item of kids(n)) {
        const marker =
          type === 'bulletList'
            ? '- '
            : type === 'orderedList'
              ? `${num++}. `
              : `- [${attr(item, 'checked') === true ? 'x' : ' '}] `
        const pad = ' '.repeat(marker.length)
        const inner = blocks(kids(item), flavor, '')
        inner.forEach((l, i) => {
          if (i === 0) lines.push(indent + marker + l)
          else lines.push(l === '' ? '' : indent + pad + l)
        })
        if (inner.length === 0) lines.push(indent + marker.trimEnd())
      }
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

function longestRun(s: string, ch: string): number {
  let best = 0
  let cur = 0
  for (const c of s) {
    cur = c === ch ? cur + 1 : 0
    if (cur > best) best = cur
  }
  return best
}

function renderText(input: ExportInput, flavor: Flavor): Rendered {
  const notes: string[] = []
  const out: string[] = []
  out.push(flavor === 'md' ? `# ${mdEscape(titleOf(input.title))}` : titleOf(input.title))
  const body = blocks(kids(input.content as Json), flavor, '')
  if (body.length > 0) out.push('', ...body)

  const extra = pieces(input.objects)
  let missing = 0
  let omitted = 0
  const sections: string[] = []
  for (const p of extra) {
    const o = p.object
    if (o.kind === 'sticky' || o.kind === 'textbox') {
      const text = blocks(kids(o.text as unknown as Json), flavor, '')
      if (text.length === 0) continue
      const name = o.name ? ` “${o.name}”` : ''
      sections.push(flavor === 'md' ? `**${p.label}${mdEscape(name)}**` : `${p.label}${name}:`)
      sections.push('', ...text, '')
    } else if (o.kind === 'image' || o.kind === 'sticker') {
      const pic = o.source.type === 'asset' ? input.pictures.get(o.source.id) : undefined
      if (!pic) {
        missing++
        continue
      }
      omitted++
      const label = `[Picture: ${pic.name}]`
      sections.push(flavor === 'md' ? mdEscape(label) : label, '')
    }
  }
  while (sections.length > 0 && sections[sections.length - 1] === '') sections.pop()
  if (sections.length > 0) {
    out.push('', flavor === 'md' ? '---' : '-----', '', ...sections)
  }
  if (omitted > 0) {
    notes.push(
      `${plural(omitted, 'picture', 'pictures')} listed by name only: this format cannot hold pictures.`
    )
  }
  if (missing > 0) notes.push(`${plural(missing, 'picture', 'pictures')} could not be found.`)
  const deco = decorationNote(input.objects)
  if (deco) notes.push(deco)
  return { text: out.join('\n') + '\n', notes }
}

export const renderPlainText = (input: ExportInput): Rendered => renderText(input, 'txt')
export const renderMarkdown = (input: ExportInput): Rendered => renderText(input, 'md')

// ───────────────────────── HTML (also the source of the PDF) ─────────────────────────

export const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

function htmlInline(node: Json): string {
  let out = ''
  for (const c of kids(node)) {
    if (c['type'] === 'hardBreak') {
      out += '<br>'
      continue
    }
    if (c['type'] !== 'text') continue
    let t = escapeHtml(str(c['text']))
    const marks = (Array.isArray(c['marks']) ? c['marks'] : []).filter(isObj)
    const has = (type: string): Json | undefined => marks.find((m) => m['type'] === type)
    if (has('italic')) t = `<em>${t}</em>`
    if (has('bold')) t = `<strong>${t}</strong>`
    const link = has('link')
    const href = link && isObj(link['attrs']) ? str(link['attrs']['href']) : ''
    if (href && isAllowedExternalUrl(href)) {
      t = `<a href="${escapeHtml(href)}" rel="noopener noreferrer nofollow">${t}</a>`
    }
    out += t
  }
  return out
}

function htmlBlocks(nodes: Json[]): string {
  let out = ''
  for (const n of nodes) {
    const type = n['type']
    if (type === 'paragraph') {
      const inner = htmlInline(n)
      out += `<p>${inner === '' ? '&nbsp;' : inner}</p>\n`
    } else if (type === 'heading') {
      const level = Math.min(3, Math.max(1, Number(attr(n, 'level')) || 1)) + 1 // page title is h1
      out += `<h${level}>${htmlInline(n)}</h${level}>\n`
    } else if (type === 'codeBlock') {
      out += `<pre><code>${escapeHtml(kids(n).map((c) => str(c['text'])).join(''))}</code></pre>\n`
    } else if (type === 'bulletList') {
      out += `<ul>\n${kids(n).map((i) => `<li>${htmlBlocks(kids(i))}</li>\n`).join('')}</ul>\n`
    } else if (type === 'orderedList') {
      const start = Number(attr(n, 'start')) || 1
      out += `<ol${start !== 1 ? ` start="${start}"` : ''}>\n${kids(n).map((i) => `<li>${htmlBlocks(kids(i))}</li>\n`).join('')}</ol>\n`
    } else if (type === 'taskList') {
      out += `<ul class="tasks">\n${kids(n)
        .map((i) => {
          const done = attr(i, 'checked') === true
          return `<li><span class="box" aria-hidden="true">${done ? '&#9745;' : '&#9744;'}</span><span class="sr">${done ? 'Done: ' : 'To do: '}</span><div>${htmlBlocks(kids(i))}</div></li>\n`
        })
        .join('')}</ul>\n`
    }
  }
  return out
}

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const STYLE = `
:root{color-scheme:light;--ink:#1d1b18;--muted:#6b665e;--rule:#d9d3c7;--paper:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:12pt/1.6 Georgia,'Times New Roman',serif}
main{max-width:42rem;margin:0 auto;padding:2.5rem 1.5rem}
h1{font-size:2rem;line-height:1.2;margin:0 0 .25rem}
h2{font-size:1.5rem;margin:1.6em 0 .4em}h3{font-size:1.25rem;margin:1.4em 0 .4em}h4{font-size:1.1rem;margin:1.2em 0 .4em}
.meta{color:var(--muted);font-size:.9rem;margin:0 0 1.5rem}
p{margin:0 0 .8em}ul,ol{margin:0 0 .8em;padding-left:1.6em}li>p:last-child{margin-bottom:.2em}
a{color:#0b4f9c;overflow-wrap:anywhere}
pre{background:#f4f1ea;border:1px solid var(--rule);border-radius:4px;padding:.7em .9em;overflow-x:auto;white-space:pre-wrap;word-wrap:break-word;font:10pt/1.5 Consolas,'Courier New',monospace}
ul.tasks{list-style:none;padding-left:.2em}ul.tasks li{display:flex;gap:.5em}ul.tasks .box{flex:none}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.onpage{margin-top:2rem;border-top:1px solid var(--rule);padding-top:1rem}
.onpage h2{font-size:1rem;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 .8rem}
.card{border:1px solid var(--rule);border-radius:6px;padding:.7rem .9rem;margin:0 0 1rem;break-inside:avoid;background:#fbfaf6}
.card .label{font-size:.8rem;color:var(--muted);margin:0 0 .3rem}
figure{margin:0 0 1rem;break-inside:avoid}figure img{max-width:100%;height:auto;display:block}
figcaption{color:var(--muted);font-size:.85rem;margin-top:.3rem}
@page{margin:18mm}
@media print{main{padding:0;max-width:none}a{color:inherit}}
`

function renderHtmlBody(input: ExportInput): { html: string; notes: string[] } {
  const notes: string[] = []
  let html = htmlBlocks(kids(input.content as Json))
  let cards = ''
  let missing = 0
  for (const p of pieces(input.objects)) {
    const o = p.object
    if (o.kind === 'sticky' || o.kind === 'textbox') {
      const inner = htmlBlocks(kids(o.text as unknown as Json))
      if (inner === '') continue
      const name = o.name ? ` — ${escapeHtml(o.name)}` : ''
      cards += `<div class="card"><p class="label">${p.label}${name}</p>${inner}</div>\n`
    } else if (o.kind === 'image' || o.kind === 'sticker') {
      const pic = o.source.type === 'asset' ? input.pictures.get(o.source.id) : undefined
      if (!pic?.dataUri) {
        missing++
        continue
      }
      cards += `<figure><img src="${pic.dataUri}" alt="${escapeHtml(pic.name)}"><figcaption>${escapeHtml(pic.name)}</figcaption></figure>\n`
    }
  }
  if (cards !== '') html += `<section class="onpage" aria-label="Also on this page"><h2>Also on this page</h2>\n${cards}</section>\n`
  if (missing > 0) notes.push(`${plural(missing, 'picture', 'pictures')} could not be found.`)
  const deco = decorationNote(input.objects)
  if (deco) notes.push(deco)
  return { html, notes }
}

export function renderHtml(input: ExportInput): Rendered {
  const { html, notes } = renderHtmlBody(input)
  const title = escapeHtml(titleOf(input.title))
  const meta = `Created ${DATE.format(new Date(input.createdAt))} · Last edited ${DATE.format(new Date(input.updatedAt))}`
  const doc = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p class="meta">${escapeHtml(meta)}</p>
${html}</main>
</body>
</html>
`
  return { text: doc, notes }
}
