// @vitest-environment jsdom
/// <reference lib="dom" />
import { Editor, type JSONContent } from '@tiptap/react'
import { afterEach, describe, expect, it } from 'vitest'
import { buildExtensions } from '../../src/renderer/src/features/editor/extensions'
import { EMPTY_NOTE_DOC, validateNoteDoc } from '../../src/shared/model/noteDoc'

/**
 * The contract between the editor (renderer) and the save validator (main):
 * whatever the editor can produce must be accepted, and whatever Phase 3 does not support
 * must never reach the document.
 */

let editor: Editor | null = null
const make = (content: string | JSONContent = '') => {
  editor?.destroy()
  editor = new Editor({
    element: document.createElement('div'),
    extensions: buildExtensions(),
    content
  })
  return editor
}
afterEach(() => {
  editor?.destroy()
  editor = null
})

const json = (e: Editor) => e.getJSON()
const text = (e: Editor) => JSON.stringify(e.getJSON())

const EVERYTHING = `
  <h1>Heading one</h1><h2>Heading two</h2><h3>Heading three</h3>
  <p>Plain, <strong>bold</strong>, <em>italic</em>, <strong><em>both</em></strong>,
     <a href="https://example.com/path?q=1">a link</a>, <a href="mailto:me@example.com">mail</a>.<br>Next line.</p>
  <ul><li><p>apple</p><ol><li><p>one</p></li><li><p>two</p></li></ol></li><li><p>pear</p></li></ul>
  <ol><li><p>first</p></li></ol>
  <ul data-type="taskList">
    <li data-type="taskItem" data-checked="true"><p>done</p></li>
    <li data-type="taskItem" data-checked="false"><p>todo</p>
      <ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>nested</p></li></ul></li>
  </ul>
  <pre><code class="language-ts">const a = 1\nconst b = 2</code></pre>
  <pre><code>no language</code></pre>
`

describe('everything the editor offers is accepted by the save validator', () => {
  it('accepts a document using every Phase 3 feature', () => {
    const e = make(EVERYTHING)
    expect(validateNoteDoc(json(e))).toBeNull()
    const s = text(e)
    for (const type of [
      'heading',
      'bulletList',
      'orderedList',
      'listItem',
      'taskList',
      'taskItem',
      'codeBlock',
      'hardBreak',
      'bold',
      'italic',
      'link'
    ]) {
      expect(s).toContain(`"type":"${type}"`)
    }
  })

  it('keeps heading levels 1, 2 and 3', () => {
    const e = make(EVERYTHING)
    const levels = (json(e).content ?? [])
      .filter((n) => n.type === 'heading')
      .map((n) => n.attrs?.['level'])
    expect(levels).toEqual([1, 2, 3])
  })

  it('accepts the empty editor and the empty-document constant', () => {
    expect(validateNoteDoc(json(make('')))).toBeNull()
    expect(validateNoteDoc(EMPTY_NOTE_DOC)).toBeNull()
    expect(validateNoteDoc(json(make(EMPTY_NOTE_DOC as JSONContent)))).toBeNull()
  })

  it('produces valid documents from every toolbar command', () => {
    const e = make('<p>some text to format</p>')
    const steps: Array<(e: Editor) => unknown> = [
      (x) => x.chain().selectAll().toggleBold().run(),
      (x) => x.chain().selectAll().toggleItalic().run(),
      (x) => x.chain().selectAll().toggleHeading({ level: 1 }).run(),
      (x) => x.chain().selectAll().toggleHeading({ level: 2 }).run(),
      (x) => x.chain().selectAll().toggleHeading({ level: 3 }).run(),
      (x) => x.chain().selectAll().toggleBulletList().run(),
      (x) => x.chain().selectAll().toggleOrderedList().run(),
      (x) => x.chain().selectAll().toggleTaskList().run(),
      (x) => x.chain().selectAll().toggleCodeBlock().run(),
      (x) => x.chain().selectAll().setLink({ href: 'https://example.com' }).run(),
      (x) => x.chain().selectAll().unsetLink().run(),
      (x) => x.chain().selectAll().setHardBreak().run(),
      (x) => x.chain().undo().run(),
      (x) => x.chain().redo().run()
    ]
    for (const [i, step] of steps.entries()) {
      step(e)
      expect(validateNoteDoc(json(e)), `after step ${i}`).toBeNull()
    }
  })

  it('round-trips: the JSON the editor emits can be loaded again and stays valid', () => {
    const first = json(make(EVERYTHING))
    const second = json(make(first))
    expect(validateNoteDoc(second)).toBeNull()
    expect(second).toEqual(first)
  })
})

describe('anything beyond Phase 3 never reaches the document', () => {
  it('drops quotes, rules, strike, underline, inline code, h4–h6 formatting and images', () => {
    const e = make(`
      <blockquote><p>quoted</p></blockquote><hr>
      <p><s>struck</s> <u>underlined</u> <code>inline</code> <mark>marked</mark> <img src="x.png" alt="x"></p>
      <h4>four</h4><h6>six</h6>
      <table><tbody><tr><td>cell</td></tr></tbody></table>`)
    const s = text(e)
    for (const type of [
      'blockquote',
      'horizontalRule',
      'strike',
      'underline',
      'code',
      'highlight',
      'image',
      'table'
    ]) {
      expect(s, type).not.toContain(`"type":"${type}"`)
    }
    // no formatting marks at all survive on that paragraph
    expect(s).not.toContain('"marks"')
    expect(validateNoteDoc(json(e))).toBeNull()
    // the words survive even though their formatting does not
    expect(e.getText()).toContain('quoted')
    expect(e.getText()).toContain('cell')
  })

  it('cannot toggle features that are switched off', () => {
    const e = make('<p>text</p>')
    expect(e.can().toggleBlockquote?.()).toBeFalsy()
    expect(e.can().toggleStrike?.()).toBeFalsy()
    expect(e.can().toggleUnderline?.()).toBeFalsy()
    expect(e.can().setHorizontalRule?.()).toBeFalsy()
  })
})

describe('links', () => {
  const links = (e: Editor): string[] => {
    const out: string[] = []
    const walk = (n: JSONContent) => {
      for (const m of n.marks ?? []) if (m.type === 'link') out.push(String(m.attrs?.['href']))
      n.content?.forEach(walk)
    }
    walk(json(e))
    return out
  }

  it('keeps http, https and mailto', () => {
    const e = make(
      '<p><a href="http://a.com">a</a><a href="https://b.com">b</a><a href="mailto:c@d.com">c</a></p>'
    )
    expect(links(e)).toEqual(['http://a.com', 'https://b.com', 'mailto:c@d.com'])
    expect(validateNoteDoc(json(e))).toBeNull()
  })

  it('drops dangerous or unsupported schemes pasted in as HTML', () => {
    const e = make(`<p>
      <a href="javascript:alert(1)">js</a>
      <a href="data:text/html,x">data</a>
      <a href="file:///C:/secret.txt">file</a>
      <a href="tel:+123">tel</a>
      <a href="ftp://host/x">ftp</a>
      <a href="muse-asset://abc">asset</a>
    </p>`)
    expect(links(e)).toEqual([])
    expect(validateNoteDoc(json(e))).toBeNull()
  })

  it('refuses to apply an unsafe address through the toolbar command', () => {
    const e = make('<p>click</p>')
    e.chain().selectAll().setLink({ href: 'javascript:alert(1)' }).run()
    expect(links(e)).toEqual([])
  })

  it('applies a safe address through the toolbar command', () => {
    const e = make('<p>click</p>')
    e.chain().selectAll().setLink({ href: 'https://example.com' }).run()
    expect(links(e)).toHaveLength(1)
    expect(validateNoteDoc(json(e))).toBeNull()
  })
})
