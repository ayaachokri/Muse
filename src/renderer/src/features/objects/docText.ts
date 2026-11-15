import type { NoteDoc } from '@shared/model/noteDoc'

type Node = { type?: string; text?: string; content?: Node[] }

const BLOCKS = new Set(['paragraph', 'heading', 'codeBlock', 'listItem', 'taskItem', 'blockquote'])

function collect(node: Node, out: string[], current: { text: string }): void {
  if (node.type === 'text') {
    current.text += node.text ?? ''
    return
  }
  if (node.type === 'hardBreak') {
    current.text += '\n'
    return
  }
  const isBlock = node.type !== undefined && BLOCKS.has(node.type)
  if (isBlock && current.text !== '') {
    out.push(current.text)
    current.text = ''
  }
  for (const child of node.content ?? []) collect(child, out, current)
  if (isBlock && current.text !== '') {
    out.push(current.text)
    current.text = ''
  }
}

/** The words of a note document as plain lines, one per paragraph-like block. Marks are dropped. */
export function docToLines(doc: NoteDoc): string[] {
  const out: string[] = []
  const current = { text: '' }
  collect(doc as Node, out, current)
  if (current.text !== '') out.push(current.text)
  return out
}
