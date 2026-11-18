import { useEffect, useRef, type KeyboardEvent, type ReactElement } from 'react'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import type { NoteDoc } from '@shared/model/noteDoc'
import { buildNoteObjectExtensions } from './noteExtensions'

interface Props {
  doc: NoteDoc
  /** Called after every change, so what is stored is always what is on screen. */
  onChange(doc: NoteDoc): void
  /** Editing is over: Esc was pressed (the keyboard stays with the note) or focus moved away. */
  onDone(reason: 'escape' | 'blur'): void
}

/**
 * The little editor inside a sticky note or text box. It is the page's own editor engine with a
 * smaller vocabulary (see noteExtensions.ts). It starts with the caret at the end of the text.
 */
export function ObjectTextEditor({ doc, onChange, onDone }: Props): ReactElement {
  const change = useRef(onChange)
  const done = useRef(onDone)
  useEffect(() => {
    change.current = onChange
    done.current = onDone
  })

  const editor = useEditor({
    extensions: buildNoteObjectExtensions(),
    content: doc as JSONContent,
    autofocus: 'end',
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note text' }
    },
    onUpdate: ({ editor: e }) => change.current(e.getJSON() as NoteDoc),
    onBlur: () => done.current('blur')
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      done.current('escape')
    }
  }

  return (
    <div data-note-editor onKeyDown={onKeyDown} style={{ height: '100%' }}>
      <EditorContent editor={editor} style={{ height: '100%' }} />
    </div>
  )
}
