import { describe, expect, it } from 'vitest'
import {
  EMPTY_NOTE_DOC,
  NOTE_DOC_LIMITS,
  countWords,
  summarizeNoteDoc,
  validateNoteDoc,
  type NoteDoc
} from '../../src/shared/model/noteDoc'

const p = (text: string, marks?: unknown[]) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, ...(marks ? { marks } : {}) }]
})
const doc = (...content: unknown[]): NoteDoc => ({ type: 'doc', content })

describe('validateNoteDoc — accepts everything the Phase 3 editor can produce', () => {
  it('accepts the empty document', () => {
    expect(validateNoteDoc(EMPTY_NOTE_DOC)).toBeNull()
    expect(validateNoteDoc({ type: 'doc' })).toBeNull()
  })

  it('accepts headings 1–3, paragraphs with bold / italic / link marks, and hard breaks', () => {
    const d = doc(
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Sub' }] },
      p('bold and italic', [{ type: 'bold' }, { type: 'italic' }]),
      p('a link', [
        {
          type: 'link',
          attrs: { href: 'https://example.com', target: '_blank', rel: 'noopener', class: null }
        }
      ]),
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'one' },
          { type: 'hardBreak' },
          { type: 'text', text: 'two' }
        ]
      }
    )
    expect(validateNoteDoc(d)).toBeNull()
  })

  it('accepts bullet, numbered and check lists, including nesting', () => {
    const d = doc(
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              p('a'),
              {
                type: 'orderedList',
                attrs: { start: 1, type: null },
                content: [{ type: 'listItem', content: [p('b')] }]
              }
            ]
          }
        ]
      },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: [p('done')] },
          { type: 'taskItem', attrs: { checked: false }, content: [p('todo')] }
        ]
      }
    )
    expect(validateNoteDoc(d)).toBeNull()
  })

  it('accepts code blocks with and without a language', () => {
    const d = doc(
      {
        type: 'codeBlock',
        attrs: { language: 'ts' },
        content: [{ type: 'text', text: 'let a = 1' }]
      },
      { type: 'codeBlock', attrs: { language: null } }
    )
    expect(validateNoteDoc(d)).toBeNull()
  })

  it('mark mailto and http links are fine', () => {
    for (const href of ['mailto:a@b.co', 'http://example.com/x?y=1']) {
      expect(validateNoteDoc(doc(p('x', [{ type: 'link', attrs: { href } }])))).toBeNull()
    }
  })
})

describe('validateNoteDoc — rejects anything else', () => {
  const bad = (value: unknown) => expect(validateNoteDoc(value)).not.toBeNull()

  it('rejects non-documents', () => {
    bad(null)
    bad('doc')
    bad([])
    bad({ type: 'paragraph' })
    bad({ type: 'doc', content: 'x' })
  })

  it('rejects unknown nodes and nodes in the wrong place', () => {
    bad(doc({ type: 'table' }))
    bad(doc({ type: 'image' }))
    bad(doc({ type: 'blockquote', content: [] }))
    bad(doc({ type: 'listItem', content: [p('x')] })) // list item outside a list
    bad(doc({ type: 'bulletList', content: [p('x')] })) // paragraph directly in a list
    bad(doc({ type: 'text', text: 'loose' })) // text outside a block
    bad(doc({ type: 'codeBlock', content: [{ type: 'hardBreak' }] }))
    bad(doc({ type: 'constructor' }))
    bad(doc({ type: 'toString' }))
  })

  it('rejects unsupported marks (they arrive with later phases)', () => {
    bad(doc(p('x', [{ type: 'underline' }])))
    bad(doc(p('x', [{ type: 'code' }])))
    bad(doc(p('x', [{ type: 'highlight', attrs: { color: 'red' } }])))
    bad(doc(p('x', ['bold'])))
  })

  it('rejects dangerous or missing link addresses', () => {
    for (const href of [
      'javascript:alert(1)',
      'file:///C:/secret.txt',
      'data:text/html,x',
      'muse-asset://abc',
      '',
      'not a url'
    ]) {
      bad(doc(p('x', [{ type: 'link', attrs: { href } }])))
    }
    bad(doc(p('x', [{ type: 'link' }])))
    bad(
      doc(
        p('x', [
          {
            type: 'link',
            attrs: { href: 'https://e.com/' + 'a'.repeat(NOTE_DOC_LIMITS.maxLinkLength) }
          }
        ])
      )
    )
  })

  it('rejects bad attributes', () => {
    bad(doc({ type: 'heading', attrs: { level: 4 }, content: [] }))
    bad(doc({ type: 'heading', content: [] }))
    bad(doc({ type: 'heading', attrs: { level: '1' }, content: [] }))
    bad(
      doc({
        type: 'taskList',
        content: [{ type: 'taskItem', attrs: { checked: 'yes' }, content: [p('x')] }]
      })
    )
    bad(doc({ type: 'orderedList', attrs: { start: 0 }, content: [] }))
    bad(doc({ type: 'codeBlock', attrs: { language: 5 } }))
    bad(doc({ type: 'paragraph', attrs: { nested: { a: 1 } } }))
  })

  it('rejects documents that are nested or large enough to be abusive', () => {
    let deep: unknown = p('x')
    for (let i = 0; i < NOTE_DOC_LIMITS.maxDepth + 2; i++) {
      deep = { type: 'bulletList', content: [{ type: 'listItem', content: [deep] }] }
    }
    bad(doc(deep))
    bad({
      type: 'doc',
      content: Array.from({ length: NOTE_DOC_LIMITS.maxNodes + 1 }, () => ({ type: 'paragraph' }))
    })
  })

  it('never throws, whatever it is given', () => {
    for (const v of [
      undefined,
      1,
      true,
      Symbol.iterator.toString(),
      { type: 'doc', content: [null, 1, 'x', []] }
    ]) {
      expect(() => validateNoteDoc(v)).not.toThrow()
    }
  })
})

describe('summarizeNoteDoc', () => {
  it('extracts plain text line by line, across headings, lists and code', () => {
    const d = doc(
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Plan' }] },
      p('first line'),
      { type: 'paragraph' },
      { type: 'bulletList', content: [{ type: 'listItem', content: [p('apples')] }] },
      { type: 'codeBlock', content: [{ type: 'text', text: 'x = 1' }] }
    )
    const s = summarizeNoteDoc(d)
    expect(s.plainText).toBe('Plan\nfirst line\napples\nx = 1')
    expect(s.wordCount).toBe(6) // Plan, first, line, apples, x, 1 ("=" is punctuation)
  })

  it('turns hard breaks into newlines', () => {
    const s = summarizeNoteDoc(
      doc({
        type: 'paragraph',
        content: [{ type: 'text', text: 'a' }, { type: 'hardBreak' }, { type: 'text', text: 'b' }]
      })
    )
    expect(s.plainText).toBe('a\nb')
  })

  it('makes a whitespace-collapsed excerpt of at most 160 characters', () => {
    const long = 'word '.repeat(100)
    const s = summarizeNoteDoc(doc(p(long)))
    expect(s.excerpt.length).toBe(160)
    expect(s.excerpt.startsWith('word word')).toBe(true)
    expect(summarizeNoteDoc(doc(p('  hello \n  world  '))).excerpt).toBe('hello world')
  })

  it('does not split an emoji in half when cutting the excerpt', () => {
    const s = summarizeNoteDoc(doc(p('😀'.repeat(200))))
    expect(Array.from(s.excerpt)).toHaveLength(160)
    expect(s.excerpt).not.toMatch(/[\uD800-\uDBFF]$/)
  })

  it('handles the empty document', () => {
    expect(summarizeNoteDoc(EMPTY_NOTE_DOC)).toEqual({ plainText: '', excerpt: '', wordCount: 0 })
  })
})

describe('countWords', () => {
  it('counts Latin words', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('   ')).toBe(0)
    expect(countWords('one two  three')).toBe(3)
    expect(countWords("don't stop")).toBe(2)
  })

  it('counts Japanese and Chinese text as non-empty (they have no spaces)', () => {
    expect(countWords('今日はいい天気ですね')).toBeGreaterThan(0)
    expect(countWords('我喜欢写笔记')).toBeGreaterThan(0)
  })

  it('ignores punctuation', () => {
    expect(countWords('!!! ... ---')).toBe(0)
  })
})
