import { describe, expect, it } from 'vitest'
import { parseMarkdown, parsePlainText } from '../../src/shared/import/markdown'
import { renderMarkdown, renderPlainText } from '../../src/shared/export/render'
import { summarizeNoteDoc, validateNoteDoc } from '../../src/shared/model/noteDoc'

const t = (text: string, marks?: unknown[]) => ({ type: 'text', text, ...(marks ? { marks } : {}) })
const p = (...c: unknown[]) => ({ type: 'paragraph', content: c })
const doc = (...c: unknown[]) => ({ type: 'doc', content: c })

describe('Markdown import', () => {
  it('reads a title, headings, paragraphs and marks', () => {
    const r = parseMarkdown('# My Plan\n\n## Part **one**\n\nSome *slanted* and **bold** and ***both*** text.\n', 'file')
    expect(r.title).toBe('My Plan')
    expect(r.doc).toEqual(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [t('Part '), t('one', [{ type: 'bold' }])] },
        p(
          t('Some '),
          t('slanted', [{ type: 'italic' }]),
          t(' and '),
          t('bold', [{ type: 'bold' }]),
          t(' and '),
          t('both', [{ type: 'italic' }, { type: 'bold' }]),
          t(' text.')
        )
      )
    )
    expect(validateNoteDoc(r.doc)).toBeNull()
  })

  it('uses the file name when there is no title, and keeps later headings in the body', () => {
    const r = parseMarkdown('Intro\n\n# Second\n', 'notes from monday')
    expect(r.title).toBe('notes from monday')
    expect(JSON.stringify(r.doc)).toContain('"level":1')
  })

  it('reads lists, nesting, numbering and tasks', () => {
    const r = parseMarkdown('- a\n  1. x\n  2. y\n- b\n\n3. three\n4. four\n\n- [x] done\n- [ ] todo\n', 'f')
    const types = (r.doc.content as { type: string }[]).map((n) => n.type)
    expect(types).toEqual(['bulletList', 'orderedList', 'taskList'])
    const bullets = r.doc.content![0] as { content: { content: { type: string }[] }[] }
    expect(bullets.content[0]!.content.map((n) => n.type)).toEqual(['paragraph', 'orderedList'])
    expect((r.doc.content![1] as { attrs: { start: number } }).attrs.start).toBe(3)
    expect(JSON.stringify(r.doc.content![2])).toContain('"checked":true')
    expect(validateNoteDoc(r.doc)).toBeNull()
  })

  it('reads code fences and keeps their text exactly', () => {
    const r = parseMarkdown('```js\nconst a = 1\n\n  if (a) {}\n```\n\nafter', 'f')
    expect(r.doc.content![0]).toEqual({
      type: 'codeBlock',
      attrs: { language: 'js' },
      content: [t('const a = 1\n\n  if (a) {}')]
    })
  })

  it('keeps only web and email links, and says so', () => {
    const r = parseMarkdown('[ok](https://example.com/x) and [bad](javascript:alert(1)) and [mail](mailto:a@b.co) and [file](C:\\x)', 'f')
    const s = JSON.stringify(r.doc)
    expect(s).toContain('"href":"https://example.com/x"')
    expect(s).toContain('mailto:a@b.co')
    expect(s).not.toContain('javascript')
    expect(r.notes.join(' ')).toMatch(/2 links kept as text/)
  })

  it('turns what MUSE cannot hold into text, and says so', () => {
    const r = parseMarkdown('> quoted\n\n---\n\n![cat](http://x/y.png)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n<div>hi</div>', 'f')
    const text = summarizeNoteDoc(r.doc).plainText
    expect(text).toContain('quoted')
    expect(text).toContain('[Image: cat]')
    expect(text).toContain('1   2')
    expect(r.notes.join(' ')).toMatch(/quote/)
    expect(r.notes.join(' ')).toMatch(/image/)
    expect(r.notes.join(' ')).toMatch(/rule/)
    expect(validateNoteDoc(r.doc)).toBeNull()
  })

  it('does not read snake_case or stray stars as emphasis', () => {
    const r = parseMarkdown('use my_var_name and 2 * 3 * 4 here', 'f')
    expect(r.doc).toEqual(doc(p(t('use my_var_name and 2 * 3 * 4 here'))))
  })

  it('handles escapes, hard breaks and an empty file', () => {
    expect(parseMarkdown('a \\*b\\* c  \nnext\\\nlast', 'f').doc).toEqual(
      doc(p(t('a *b* c'), { type: 'hardBreak' }, t('next'), { type: 'hardBreak' }, t('last')))
    )
    expect(parseMarkdown('', 'empty')).toMatchObject({ title: 'empty', doc: doc({ type: 'paragraph' }) })
    expect(parseMarkdown('   \n\n', 'e').doc).toEqual(doc({ type: 'paragraph' }))
  })

  it('never yields an invalid page, however strange the input', () => {
    const deep = Array.from({ length: 60 }, (_, i) => ' '.repeat(i * 2) + '- item').join('\n')
    const weird = ['<script>x</script>', '\u0000\u0001', '#'.repeat(20), '- ', '1.', '```', '[[[[[', '****', '__', '> > > x', '- [x]', '*'.repeat(500)]
    for (const input of [deep, ...weird, weird.join('\n')]) {
      const r = parseMarkdown(input, 'f')
      expect(validateNoteDoc(r.doc), input.slice(0, 30)).toBeNull()
    }
  })

  it('round-trips what MUSE exports', () => {
    const page = doc(
      { type: 'heading', attrs: { level: 2 }, content: [t('Plan')] },
      p(t('bold', [{ type: 'bold' }]), t(' and '), t('slanted', [{ type: 'italic' }]), t(' with '), t('a link', [{ type: 'link', attrs: { href: 'https://example.com/a' } }]), t(' & *stars* # [x]')),
      { type: 'bulletList', content: [{ type: 'listItem', content: [p(t('one')), { type: 'orderedList', content: [{ type: 'listItem', content: [p(t('nested'))] }] }] }, { type: 'listItem', content: [p(t('two'))] }] },
      { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [p(t('done'))] }, { type: 'taskItem', attrs: { checked: false }, content: [p(t('todo'))] }] },
      { type: 'codeBlock', attrs: { language: 'js' }, content: [t('const a = `x`\nif (a) {}')] }
    )
    const md = renderMarkdown({ title: 'Round trip', content: page, objects: [], pictures: new Map(), createdAt: 1, updatedAt: 1 }).text
    const back = parseMarkdown(md, 'x')
    expect(back.title).toBe('Round trip')
    expect(back.doc).toEqual(page)
    expect(back.notes).toEqual([])
  })
})

describe('plain text import', () => {
  it('makes one paragraph per blank-line block, keeping line breaks, and does not read markup', () => {
    const r = parsePlainText('\uFEFFfirst line\nsecond *line*\n\n\nnext **block**\n', 'My file')
    expect(r.title).toBe('My file')
    expect(r.doc).toEqual(doc(p(t('first line'), { type: 'hardBreak' }, t('second *line*')), p(t('next **block**'))))
  })
  it('round-trips MUSE plain text export of simple pages', () => {
    const page = doc(p(t('Hello there')), p(t('Second')))
    const txt = renderPlainText({ title: 'T', content: page, objects: [], pictures: new Map(), createdAt: 1, updatedAt: 1 }).text
    expect(parsePlainText(txt, 'f').doc.content).toHaveLength(3) // title line, then two paragraphs
  })
})
