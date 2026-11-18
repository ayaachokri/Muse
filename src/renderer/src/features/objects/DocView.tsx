import type { ReactElement, ReactNode } from 'react'
import type { NoteDoc } from '@shared/model/noteDoc'

interface N {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: { type: string }[]
  content?: N[]
}

/** Draw a mark's wrapper around already-drawn text. Only formatting the schema allows is drawn. */
function withMarks(node: N, inner: ReactNode): ReactNode {
  let out = inner
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') out = <strong>{out}</strong>
    else if (mark.type === 'italic') out = <em>{out}</em>
  }
  return out
}

function render(node: N, key: number): ReactNode {
  const kids = (): ReactNode[] => (node.content ?? []).map((c, i) => render(c, i))
  switch (node.type) {
    case 'text':
      return <span key={key}>{withMarks(node, node.text ?? '')}</span>
    case 'hardBreak':
      return <br key={key} />
    case 'paragraph':
      return <p key={key}>{kids()}</p>
    case 'bulletList':
      return <ul key={key}>{kids()}</ul>
    case 'orderedList':
      return <ol key={key}>{kids()}</ol>
    case 'listItem':
      return <li key={key}>{kids()}</li>
    case 'taskList':
      return (
        <ul key={key} data-type="taskList">
          {kids()}
        </ul>
      )
    case 'taskItem':
      // The same markup the editor draws, so a note looks the same read and edited.
      return (
        <li key={key} data-type="taskItem" data-checked={node.attrs?.['checked'] === true}>
          <label>
            <input type="checkbox" checked={node.attrs?.['checked'] === true} disabled readOnly />
            <span />
          </label>
          <div>{kids()}</div>
        </li>
      )
    // Anything else a document could hold (headings, code, quotes) is shown as plain paragraphs of its words.
    case 'heading':
    case 'codeBlock':
    case 'blockquote':
      return <p key={key}>{kids()}</p>
    default:
      return <span key={key}>{kids()}</span>
  }
}

/**
 * A note document drawn read-only, with its bold, italic and lists. React escapes every string, so
 * a note's words can never become markup.
 */
export function DocView({ doc }: { doc: NoteDoc }): ReactElement {
  return <>{((doc as N).content ?? []).map((c, i) => render(c, i))}</>
}
