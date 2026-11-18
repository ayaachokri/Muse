// @vitest-environment jsdom
/// <reference lib="dom" />
import { randomUUID } from 'node:crypto'
import { Editor, type JSONContent } from '@tiptap/react'
import { afterEach, describe, expect, it } from 'vitest'
import { buildNoteObjectExtensions } from '../../src/renderer/src/features/objects/noteExtensions'
import {
  emptyObjects,
  newObject,
  select,
  selectionTraits,
  setOpacitySelected,
  setStyleSelected,
  setTextOf,
  sharedStyle
} from '../../src/renderer/src/features/objects/objectsState'
import { INK_COLOURS, PAPER_COLOURS } from '../../src/renderer/src/features/objects/palette'
import { FONT_CHOICES } from '../../src/shared/model/tokenCatalog'
import { validateNoteDoc } from '../../src/shared/model/noteDoc'
import { validateObjects, type SceneObject } from '../../src/shared/model/objects'

let editor: Editor | null = null
const make = (content: string | JSONContent = '') => {
  editor?.destroy()
  editor = new Editor({
    element: document.createElement('div'),
    extensions: buildNoteObjectExtensions(),
    content
  })
  return editor
}
afterEach(() => {
  editor?.destroy()
  editor = null
})

describe('the sticky-note editor can only make documents that can be saved', () => {
  it('accepts bold, italic and all three kinds of list', () => {
    const e = make(`<p>Hello <strong>bold</strong> and <em>italic</em></p>
      <ul><li><p>one</p></li></ul><ol><li><p>two</p></li></ol>
      <ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li></ul>`)
    expect(validateNoteDoc(e.getJSON())).toBeNull()
    const text = JSON.stringify(e.getJSON())
    expect(text).toContain('bold')
    expect(text).toContain('bulletList')
    expect(text).toContain('orderedList')
    expect(text).toContain('taskList')
  })

  it('has no headings, code, links, quotes or other formatting to produce', () => {
    const e = make(
      `<h1>Big</h1><pre><code>code</code></pre><blockquote><p>q</p></blockquote><hr>
       <p><a href="https://example.com">link</a> <s>gone</s> <u>under</u> <code>mono</code></p>`
    )
    const types = new Set<string>()
    const walk = (n: JSONContent): void => {
      if (n.type) types.add(n.type)
      for (const m of n.marks ?? []) types.add(`mark:${m.type}`)
      for (const c of n.content ?? []) walk(c)
    }
    walk(e.getJSON())
    for (const banned of [
      'heading',
      'codeBlock',
      'blockquote',
      'horizontalRule',
      'mark:link',
      'mark:strike',
      'mark:underline',
      'mark:code'
    ])
      expect(types.has(banned), banned).toBe(false)
    expect(validateNoteDoc(e.getJSON())).toBeNull()
  })

  it('typing, toggling bold and starting a list all stay valid', () => {
    const e = make('<p>start</p>')
    e.commands.focus('end')
    e.commands.insertContent(' more')
    e.commands.selectAll()
    e.commands.toggleBold()
    e.commands.toggleItalic()
    e.commands.toggleBulletList()
    expect(validateNoteDoc(e.getJSON())).toBeNull()
    expect(JSON.stringify(e.getJSON())).toContain('bulletList')
  })

  it('markdown shortcuts work for lists', () => {
    const e = make('<p></p>')
    e.commands.insertContent('- item')
    expect(validateNoteDoc(e.getJSON())).toBeNull()
  })
})

const sticky = () => newObject({ kind: 'sticky' }, randomUUID(), { x: 100, y: 100 })
const shape = () => newObject({ kind: 'shape', shape: 'star' }, randomUUID(), { x: 300, y: 100 })
const para = (text: string): JSONContent => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
})
const picked = (...os: SceneObject[]) => {
  let s = emptyObjects(os)
  os.forEach((o, i) => {
    s = select(s, o.id, i === 0 ? 'replace' : 'toggle')
  })
  return s
}

describe('setTextOf', () => {
  it('replaces the text of a note and reports no change for the same text', () => {
    const a = sticky()
    const s = emptyObjects([a])
    const out = setTextOf(s, a.id, para('buy milk') as never)
    expect((out.objects[0] as { text: unknown }).text).toEqual(para('buy milk'))
    expect(setTextOf(out, a.id, para('buy milk') as never)).toBe(out)
  })
  it('ignores a locked note, a shape, an unknown id, and a document that could not be saved', () => {
    const a = { ...sticky(), locked: true }
    const b = shape()
    const c = sticky()
    const s = emptyObjects([a, b, c])
    expect(setTextOf(s, a.id, para('x') as never)).toBe(s)
    expect(setTextOf(s, b.id, para('x') as never)).toBe(s)
    expect(setTextOf(s, 'nope', para('x') as never)).toBe(s)
    const bad = { type: 'doc', content: [{ type: 'heading', attrs: { level: 9 } }] }
    expect(setTextOf(s, c.id, bad as never)).toBe(s)
  })
  it('keeps the page valid', () => {
    const a = sticky()
    const out = setTextOf(emptyObjects([a]), a.id, para('hello') as never)
    expect(validateObjects(out.objects as SceneObject[])).toBeNull()
  })
})

describe('setStyleSelected and setOpacitySelected', () => {
  it('sets, changes and removes settings on the selection only', () => {
    const a = sticky()
    const b = sticky()
    const s = select(emptyObjects([a, b]), a.id, 'replace')
    const painted = setStyleSelected(s, { fill: PAPER_COLOURS[2]!.hex, shadow: 'hard' })
    expect(painted.objects[0]?.style).toEqual({ fill: '#b8ecd0', shadow: 'hard' })
    expect(painted.objects[1]).toBe(b)
    const cleared = setStyleSelected(painted, { fill: null })
    expect(cleared.objects[0]?.style).toEqual({ shadow: 'hard' })
    expect(setStyleSelected(cleared, { fill: null })).toBe(cleared)
  })
  it('ignores a setting that could not be saved, but still applies the good ones', () => {
    const a = sticky()
    const s = picked(a)
    const out = setStyleSelected(s, {
      fill: 'red' as never,
      fontSize: 500,
      font: 'Comic Sans' as never,
      strokeWidth: 3,
      textAlign: 'center'
    })
    expect(out.objects[0]?.style).toEqual({ strokeWidth: 3, textAlign: 'center' })
    expect(validateObjects(out.objects as SceneObject[])).toBeNull()
  })
  it('accepts every bundled font and every palette colour', () => {
    const a = sticky()
    let s = picked(a)
    for (const f of FONT_CHOICES) s = setStyleSelected(s, { font: f.stack })
    expect(s.objects[0]?.style.font).toBe(FONT_CHOICES.at(-1)?.stack)
    for (const c of [...PAPER_COLOURS, ...INK_COLOURS]) {
      s = setStyleSelected(s, { fill: c.hex, textColor: c.hex })
      expect(s.objects[0]?.style.fill).toBe(c.hex)
    }
    expect(validateObjects(s.objects as SceneObject[])).toBeNull()
  })
  it('leaves locked objects alone', () => {
    const a = { ...sticky(), locked: true }
    const s = picked(a)
    expect(setStyleSelected(s, { fill: '#ffffff' })).toBe(s)
    expect(setOpacitySelected(s, 0.5)).toBe(s)
  })
  it('sets opacity, rounded and kept between 0 and 1', () => {
    const a = sticky()
    const s = picked(a)
    expect(setOpacitySelected(s, 0.456).objects[0]?.opacity).toBe(0.46)
    expect(setOpacitySelected(s, 5).objects[0]?.opacity).toBe(1)
    expect(setOpacitySelected(s, -1).objects[0]?.opacity).toBe(0)
    expect(setOpacitySelected(s, Number.NaN)).toBe(s)
  })
})

describe('sharedStyle and selectionTraits', () => {
  it('reports what is shared and marks what differs', () => {
    const a = { ...sticky(), style: { fill: '#ffe680', shadow: 'soft' as const }, opacity: 0.8 }
    const b = { ...sticky(), style: { fill: '#ffe680', shadow: 'hard' as const }, opacity: 0.8 }
    expect(sharedStyle([a, b])).toEqual({ fill: '#ffe680', shadow: 'mixed', opacity: 0.8 })
    expect(sharedStyle([a, { ...b, opacity: 1 }]).opacity).toBe('mixed')
  })
  it('knows which controls make sense for a selection', () => {
    expect(selectionTraits([sticky(), shape()])).toEqual({ count: 2, hasText: true, hasFill: true })
    expect(selectionTraits([shape()])).toMatchObject({ hasText: false, hasFill: true })
    expect(selectionTraits([])).toMatchObject({ count: 0, hasText: false })
  })
})
