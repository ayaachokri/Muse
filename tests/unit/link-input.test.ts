import { describe, expect, it } from 'vitest'
import { parseLinkInput } from '../../src/renderer/src/features/editor/linkInput'

describe('parseLinkInput', () => {
  it('adds https:// to bare addresses', () => {
    expect(parseLinkInput('example.com')).toEqual({ ok: true, href: 'https://example.com' })
    expect(parseLinkInput('  www.example.com/a?b=1  ')).toEqual({
      ok: true,
      href: 'https://www.example.com/a?b=1'
    })
  })

  it('keeps http and https as typed', () => {
    expect(parseLinkInput('http://example.com')).toEqual({ ok: true, href: 'http://example.com' })
    expect(parseLinkInput('https://example.com/x')).toEqual({
      ok: true,
      href: 'https://example.com/x'
    })
  })

  it('turns email addresses into mailto links', () => {
    expect(parseLinkInput('me@example.com')).toEqual({ ok: true, href: 'mailto:me@example.com' })
    expect(parseLinkInput('mailto:me@example.com')).toEqual({
      ok: true,
      href: 'mailto:me@example.com'
    })
  })

  it('rejects empty input and addresses with spaces', () => {
    expect(parseLinkInput('')).toMatchObject({ ok: false })
    expect(parseLinkInput('   ')).toMatchObject({ ok: false })
    expect(parseLinkInput('my site.com')).toMatchObject({ ok: false })
  })

  it('rejects every scheme other than http, https and mailto', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,x',
      'file:///C:/secret.txt',
      'ftp://host/x',
      'tel:+123',
      'muse-asset://abc',
      'vbscript:x'
    ]) {
      expect(parseLinkInput(bad), bad).toMatchObject({ ok: false })
    }
  })

  it('rejects absurdly long addresses', () => {
    expect(parseLinkInput('https://e.com/' + 'a'.repeat(2100))).toMatchObject({ ok: false })
  })
})
