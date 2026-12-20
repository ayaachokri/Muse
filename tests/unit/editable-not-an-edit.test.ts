// @vitest-environment jsdom
/// <reference lib="dom" />
import { Editor } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

/**
 * Switching the page's text between writable and read-only (Arrange mode) is a change of view,
 * not of content. TipTap announces an update when editability changes unless it is told not to,
 * and the editor treats an update as an unsaved edit. NoteEditor therefore always passes
 * `false`; this test pins down both halves so neither can quietly change.
 */
describe('changing the text between writable and read-only', () => {
  const make = () =>
    new Editor({
      element: document.createElement('div'),
      extensions: [StarterKit],
      content: '<p>x</p>'
    })

  it('announces an update by default, which would make the page look edited', () => {
    const editor = make()
    let updates = 0
    editor.on('update', () => updates++)
    editor.setEditable(false)
    expect(updates).toBe(1)
    editor.destroy()
  })

  it('announces nothing when told not to, which is how MUSE does it', () => {
    const editor = make()
    let updates = 0
    editor.on('update', () => updates++)
    editor.setEditable(false, false)
    editor.setEditable(true, false)
    expect(updates).toBe(0)
    expect(editor.isEditable).toBe(true)
    editor.destroy()
  })
})
