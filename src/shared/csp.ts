import { ASSET_SCHEME } from './constants'

/**
 * Content-Security-Policy for the renderer.
 *
 * Delivered via a <meta> tag (file:// pages do not get response headers), so
 * `frame-ancestors` (header-only) is intentionally absent.
 *
 * Production is strict: no inline scripts, no eval, no remote anything.
 * `dev` only relaxes what Vite's dev server needs (inline React-refresh preamble, HMR websocket).
 */
export function buildCsp({ dev }: { dev: boolean }): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': dev ? ["'self'", "'unsafe-inline'"] : ["'self'"],
    // Inline styles are required by TipTap / transform handles. Scripts stay locked down.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", `${ASSET_SCHEME}:`, 'data:', 'blob:'],
    'font-src': ["'self'", `${ASSET_SCHEME}:`, 'data:'],
    'connect-src': dev ? ["'self'", 'ws://localhost:*', 'http://localhost:*'] : ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"]
  }
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ')
}
