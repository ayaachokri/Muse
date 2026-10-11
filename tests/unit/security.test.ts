import { describe, expect, it } from 'vitest'
import { buildCsp } from '../../src/shared/csp'
import { isAllowedExternalUrl, isTrustedRendererUrl } from '../../src/shared/security'

describe('isAllowedExternalUrl', () => {
  it.each(['https://example.com', 'http://example.com/a?b=1', 'mailto:me@example.com'])(
    'allows %s',
    (u) => expect(isAllowedExternalUrl(u)).toBe(true)
  )
  it.each([
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ms-msdt:/id PCWDiagnostic',
    'vscode://something',
    'not a url',
    ''
  ])('blocks %s', (u) => expect(isAllowedExternalUrl(u)).toBe(false))
})

describe('isTrustedRendererUrl', () => {
  const prodIndexUrl =
    'file:///C:/Users/me/AppData/Local/Programs/MUSE/resources/app.asar/out/renderer/index.html'

  it('prod: accepts only the bundled index.html', () => {
    const t = { prodIndexUrl }
    expect(isTrustedRendererUrl(prodIndexUrl, t)).toBe(true)
    expect(isTrustedRendererUrl(prodIndexUrl + '#/notes?x=1', t)).toBe(true)
    expect(isTrustedRendererUrl('file:///C:/evil/index.html', t)).toBe(false)
    expect(isTrustedRendererUrl('https://example.com/', t)).toBe(false)
    expect(isTrustedRendererUrl(undefined, t)).toBe(false)
    expect(isTrustedRendererUrl('garbage', t)).toBe(false)
  })

  it('dev: accepts only the Vite dev-server origin', () => {
    const t = { prodIndexUrl, devServerUrl: 'http://localhost:5173/' }
    expect(isTrustedRendererUrl('http://localhost:5173/', t)).toBe(true)
    expect(isTrustedRendererUrl('http://localhost:5173/src/main.tsx', t)).toBe(true)
    expect(isTrustedRendererUrl('http://localhost:5174/', t)).toBe(false)
    expect(isTrustedRendererUrl('http://evil.com:5173/', t)).toBe(false)
    expect(isTrustedRendererUrl(prodIndexUrl, t)).toBe(false)
  })
})

describe('buildCsp', () => {
  const directive = (csp: string, name: string) =>
    csp.split('; ').find((d) => d.startsWith(name + ' ')) ?? ''

  it('production policy forbids inline/eval scripts and remote connections', () => {
    const csp = buildCsp({ dev: false })
    expect(directive(csp, 'script-src')).toBe("script-src 'self'")
    expect(csp).not.toContain('unsafe-eval')
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self'")
    expect(directive(csp, 'object-src')).toBe("object-src 'none'")
    expect(directive(csp, 'base-uri')).toBe("base-uri 'none'")
    expect(csp).not.toMatch(/https?:\/\//)
  })

  it('allows the asset scheme for images and fonts', () => {
    const csp = buildCsp({ dev: false })
    expect(directive(csp, 'img-src')).toContain('muse-asset:')
    expect(directive(csp, 'font-src')).toContain('muse-asset:')
  })

  it('dev relaxation is limited to inline scripts + localhost HMR', () => {
    const csp = buildCsp({ dev: true })
    expect(directive(csp, 'script-src')).toBe("script-src 'self' 'unsafe-inline'")
    expect(directive(csp, 'connect-src')).toContain('ws://localhost:*')
    expect(csp).not.toContain('unsafe-eval')
  })
})
