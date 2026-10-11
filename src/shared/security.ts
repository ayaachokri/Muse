/**
 * Pure security predicates (no Electron imports) so they can be unit-tested.
 * The Electron wiring lives in src/main/security.ts.
 */

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** Only these URL schemes may ever be handed to the OS (shell.openExternal). */
export function isAllowedExternalUrl(raw: string): boolean {
  try {
    return ALLOWED_EXTERNAL_PROTOCOLS.has(new URL(raw).protocol)
  } catch {
    return false
  }
}

export interface TrustedRenderer {
  /** Set only while running the Vite dev server, e.g. http://localhost:5173/ */
  devServerUrl?: string | undefined
  /** file:// URL of the built renderer entry, e.g. file:///C:/…/out/renderer/index.html */
  prodIndexUrl: string
}

function normalizePath(pathname: string): string {
  return decodeURIComponent(pathname).toLowerCase()
}

/** Is `url` the app's own renderer page? Used for IPC sender validation and navigation lock. */
export function isTrustedRendererUrl(url: string | undefined, trusted: TrustedRenderer): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    if (trusted.devServerUrl) {
      return u.origin === new URL(trusted.devServerUrl).origin
    }
    const prod = new URL(trusted.prodIndexUrl)
    return u.protocol === 'file:' && normalizePath(u.pathname) === normalizePath(prod.pathname)
  } catch {
    return false
  }
}
