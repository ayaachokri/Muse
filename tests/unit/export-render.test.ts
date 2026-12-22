import { describe, expect, it } from 'vitest'
import {
  escapeHtml,
  renderHtml,
  renderMarkdown,
  renderPlainText,
  type ExportInput
} from '../../src/shared/export/render'
import { safeFileName } from '../../src/shared/export/fileName'
import type { SceneObject } from '../../src/shared/model/objects'

const t = (text: string, marks: unknown[] = []) => ({ type: 'text', text, ...(marks.length ? { marks } : {}) })
const p = (...c: unknown[]) => ({ type: 'paragraph', content: c })
const doc = (...c: unknown[]) => ({ type: 'doc', content: c })
const HASH = 'a'.repeat(64)
const base = { layer: 'above', x: 0, y: 0, w: 100, h: 100, rotation: 0, locked: false, opacity: 1, style: {} }
const obj = (o: Record<string, unknown>) => ({ id: 'id', ...base, ...o }) as unknown as SceneObject

function input(over: Partial<ExportInput> = {}): ExportInput {
  return {
    title: 'My page',
    content: doc(p(t('Hello'))),
    objects: [],
    pictures: new Map(),
    createdAt: new Date(2026, 0, 5, 12).getTime(),
    updatedAt: new Date(2026, 11, 22, 12).getTime(),
    ...over
  }
}

const rich = doc(
  { type: 'heading', attrs: { level: 2 }, content: [t('Plan')] },
  p(t('bold', [{ type: 'bold' }]), t(' and '), t('slanted', [{ type: 'italic' }]), t(' with '), t('a link', [{ type: 'link', attrs: { href: 'https://example.com/a b(1)' } }])),
  { type: 'bulletList', content: [{ type: 'listItem', content: [p(t('one')), { type: 'orderedList', content: [{ type: 'listItem', content: [p(t('nested'))] }] }] }, { type: 'listItem', content: [p(t('two'))] }] },
  { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [p(t('done'))] }, { type: 'taskItem', attrs: { checked: false }, content: [p(t('todo'))] }] },
  { type: 'codeBlock', attrs: { language: 'js' }, content: [t('const a = `x`\nif (a) {}')] }
)

describe('Markdown', () => {
  it('renders structure and marks', () => {
    const { text } = renderMarkdown(input({ title: 'Plan', content: rich }))
    expect(text).toBe(
      [
        '# Plan',
        '',
        '## Plan',
        '',
        '**bold** and *slanted* with [a link](https://example.com/a%20b%281%29)',
        '',
        '- one',
        '',
        '  1. nested',
        '- two',
        '',
        '- [x] done',
        '- [ ] todo',
        '',
        '```js',
        'const a = `x`',
        'if (a) {}',
        '```',
        ''
      ].join('\n')
    )
  })

  it('escapes characters that would change meaning, and keeps spaces outside markers', () => {
    const { text } = renderMarkdown(
      input({
        title: '# Not *a* heading',
        content: doc(p(t('# hash'), { type: 'hardBreak' }, t('1. num')), p(t(' padded ', [{ type: 'bold' }]), t('a_b *c* <tag> [x]')))
      })
    )
    expect(text).toContain('# # Not \\*a\\* heading')
    expect(text).toContain('\\# hash  \n\\1. num')
    expect(text).toContain(' **padded** a\\_b \\*c\\* \\<tag\\> \\[x\\]')
  })

  it('never writes a link with a disallowed address', () => {
    const { text } = renderMarkdown(
      input({ content: doc(p(t('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]))) })
    )
    expect(text).not.toContain('javascript')
    expect(text).toContain('x')
  })

  it('lists notes, text boxes and pictures after the text, top to bottom, and says what is left out', () => {
    const out = renderMarkdown(
      input({
        objects: [
          obj({ kind: 'textbox', y: 300, text: doc(p(t('lower'))) }),
          obj({ kind: 'sticky', y: 10, name: 'Idea', text: doc(p(t('upper'))) }),
          obj({ kind: 'image', y: 150, source: { type: 'asset', id: HASH }, fit: 'cover', frame: 'none' }),
          obj({ kind: 'image', y: 160, source: { type: 'asset', id: 'b'.repeat(64) }, fit: 'cover', frame: 'none' }),
          obj({ kind: 'shape', shape: 'star' }),
          obj({ kind: 'sticker', source: { type: 'builtin', id: 'heart' }, flipX: false })
        ],
        pictures: new Map([[HASH, { name: 'cat.png' }]])
      })
    )
    const order = ['**Sticky note “Idea”**', 'upper', '\\[Picture: cat.png\\]', '**Text box**', 'lower'].map((s) => out.text.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(out.notes).toEqual([
      '1 picture listed by name only: this format cannot hold pictures.',
      '1 picture could not be found.',
      '2 decorations (shapes and stickers) not included.'
    ])
  })
})

describe('plain text', () => {
  it('has no markup', () => {
    const { text } = renderPlainText(input({ title: 'Plan', content: rich }))
    expect(text).toContain('bold and slanted with a link')
    expect(text).toContain('- [x] done')
    expect(text).not.toMatch(/\*\*|\]\(|^#/m)
    expect(text.endsWith('\n')).toBe(true)
  })
  it('handles an empty page and a blank title', () => {
    expect(renderPlainText(input({ title: '  ', content: doc(p()) })).text).toBe('Untitled page\n')
  })
})

describe('HTML', () => {
  it('is a complete page that cannot run scripts or reach the network', () => {
    const { text } = renderHtml(input({ content: rich }))
    expect(text).toMatch(/^<!doctype html>/)
    expect(text).toContain("default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    expect(text).not.toMatch(/<script/i)
    expect(text).toContain('<h1>My page</h1>')
    expect(text).toContain('<h3>Plan</h3>') // page headings sit below the title
    expect(text).toContain('<strong>bold</strong>')
    expect(text).toContain('<a href="https://example.com/a b(1)" rel="noopener noreferrer nofollow">')
    expect(text).toContain('Created 5 January 2026')
  })

  it('escapes everything the person wrote', () => {
    const evil = '<img src=x onerror=alert(1)> & "q" \'s\''
    const { text } = renderHtml(
      input({
        title: evil,
        content: doc(p(t(evil, [{ type: 'link', attrs: { href: 'https://x.test/?a="><script>' } }]))),
        objects: [obj({ kind: 'sticky', name: evil, text: doc(p(t(evil))) })]
      })
    )
    expect(text).not.toMatch(/<img src=x|<script/i)
    expect(text).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot; &#39;s&#39;')
    expect(text).toContain('href="https://x.test/?a=&quot;&gt;&lt;script&gt;"')
  })

  it('embeds pictures it has and reports the ones it lacks', () => {
    const { text, notes } = renderHtml(
      input({
        objects: [
          obj({ kind: 'image', y: 1, source: { type: 'asset', id: HASH }, fit: 'cover', frame: 'none' }),
          obj({ kind: 'image', y: 2, source: { type: 'asset', id: 'b'.repeat(64) }, fit: 'cover', frame: 'none' })
        ],
        pictures: new Map([[HASH, { name: 'a "cat".png', dataUri: 'data:image/png;base64,AAAA' }]])
      })
    )
    expect(text).toContain('<img src="data:image/png;base64,AAAA" alt="a &quot;cat&quot;.png">')
    expect(notes).toEqual(['1 picture could not be found.'])
  })

  it('escapeHtml covers the five characters', () => {
    expect(escapeHtml(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;')
  })
})

describe('file names', () => {
  it('makes Windows-safe names', () => {
    expect(safeFileName('Plan: A/B?')).toBe('Plan A B')
    expect(safeFileName('  ...hidden. ')).toBe('hidden')
    expect(safeFileName('')).toBe('Untitled page')
    expect(safeFileName('???')).toBe('Untitled page')
    expect(safeFileName('con')).toBe('con_')
    expect(safeFileName('x'.repeat(200))).toHaveLength(80)
    expect(safeFileName('a\u0000b\nc')).toBe('a b c')
  })
})
