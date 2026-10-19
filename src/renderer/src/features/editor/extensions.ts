import { TaskItem, TaskList } from '@tiptap/extension-list'
import type { Extensions } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { isAllowedExternalUrl } from '@shared/security'

/**
 * The editor's schema. It is deliberately the same list as the main process accepts on save
 * (src/shared/model/noteDoc.ts): paragraphs, headings 1–3, bullet / numbered / check lists,
 * code blocks, line breaks, and bold / italic / link marks. Everything else StarterKit would
 * add (quotes, rules, strike, underline, inline code) is switched off, so the editor cannot
 * produce a document the database would refuse. tests/unit/editor-schema.test.ts guards this.
 */
export function buildExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      blockquote: false,
      horizontalRule: false,
      code: false,
      strike: false,
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: 'https',
        // One rule for every way a link can arrive (typed, pasted, toolbar): http, https, mailto.
        isAllowedUri: (url) => isAllowedExternalUrl(url),
        HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' }
      },
      undoRedo: { depth: 100 }
    }),
    TaskList,
    TaskItem.configure({ nested: true })
  ]
}
