import { TaskItem, TaskList } from '@tiptap/extension-list'
import type { Extensions } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'

/**
 * What a sticky note or text box can hold: paragraphs, bold and italic, and bullet, numbered and
 * check lists. It is a strict subset of the page's own schema (features/editor/extensions.ts), so
 * whatever is typed here is always a document the database accepts. No headings, code or links:
 * a note stuck on a page is a few lines, not a second document.
 * tests/unit/object-text.test.ts guards this.
 */
export function buildNoteObjectExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: false,
      codeBlock: false,
      blockquote: false,
      horizontalRule: false,
      code: false,
      strike: false,
      underline: false,
      link: false,
      // No hidden empty line after a list: the caret starts at the end of what is written.
      trailingNode: false,
      undoRedo: { depth: 100 }
    }),
    TaskList,
    TaskItem.configure({ nested: false })
  ]
}
