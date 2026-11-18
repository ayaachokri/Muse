import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DocView } from '../../src/renderer/src/features/objects/DocView'
import type { NoteDoc } from '../../src/shared/model/noteDoc'

const html = (doc: unknown) => renderToStaticMarkup(createElement(DocView, { doc: doc as NoteDoc }))
const t = (text: string, marks?: string[]) => ({
  type: 'text',
  text,
  ...(marks ? { marks: marks.map((type) => ({ type })) } : {})
})
const p = (...content: unknown[]) => ({ type: 'paragraph', content })

describe('DocView', () => {
  it('draws paragraphs with bold and italic', () => {
    const out = html({
      type: 'doc',
      content: [p(t('plain '), t('bold', ['bold']), t(' and '), t('both', ['bold', 'italic']))]
    })
    expect(out).toContain('<p>')
    expect(out).toContain('<strong>bold</strong>')
    expect(out).toMatch(/<em><strong>both<\/strong><\/em>|<strong><em>both<\/em><\/strong>/)
  })
  it('draws bullet, numbered and check lists', () => {
    const li = (...c: unknown[]) => ({ type: 'listItem', content: [p(...c)] })
    const out = html({
      type: 'doc',
      content: [
        { type: 'bulletList', content: [li(t('one'))] },
        { type: 'orderedList', content: [li(t('two'))] },
        {
          type: 'taskList',
          content: [{ type: 'taskItem', attrs: { checked: true }, content: [p(t('done'))] }]
        }
      ]
    })
    expect(out).toContain('<ul><li><p><span>one</span></p></li></ul>')
    expect(out).toContain('<ol><li><p><span>two</span></p></li></ol>')
    expect(out).toContain('data-type="taskItem"')
    expect(out).toContain('data-checked="true"')
    expect(out).toMatch(/<input[^>]*type="checkbox"[^>]*disabled/)
  })
  it('can never turn a note’s words into markup', () => {
    const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>'
    const out = html({ type: 'doc', content: [p(t(evil), t(evil, ['bold']))] })
    expect(out).not.toContain('<script')
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;script&gt;')
  })
  it('shows a heading, code or quote that should not be there as plain words, and ignores marks it does not draw', () => {
    const out = html({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [t('Big')] },
        p(t('link', ['link']))
      ]
    })
    expect(out).toContain('<p><span>Big</span></p>')
    expect(out).not.toContain('<h1')
    expect(out).not.toContain('<a ')
  })
  it('shows nothing, and does not fail, for an empty or odd document', () => {
    expect(html({ type: 'doc' })).toBe('')
    expect(html({ type: 'doc', content: [{ type: 'mystery', content: [t('x')] }] })).toContain('x')
  })
})
