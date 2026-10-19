import { isAllowedExternalUrl } from '@shared/security'

export type LinkParse = { ok: true; href: string } | { ok: false; message: string }

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i
const LOOKS_LIKE_EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/

/**
 * Turns what a person typed in the link box into an address MUSE may store.
 * "example.com" → https://example.com, "me@site.org" → mailto:me@site.org.
 * Only http, https and mailto are accepted (the same rule the main process applies on save).
 */
export function parseLinkInput(raw: string): LinkParse {
  const text = raw.trim()
  if (text === '') return { ok: false, message: 'Type or paste an address.' }
  if (/\s/.test(text)) return { ok: false, message: 'An address cannot contain spaces.' }

  let href = text
  if (!HAS_SCHEME.test(text)) {
    href = LOOKS_LIKE_EMAIL.test(text) ? `mailto:${text}` : `https://${text}`
  }
  if (!isAllowedExternalUrl(href)) {
    return {
      ok: false,
      message: 'Only web (http, https) and email (mailto) addresses are allowed.'
    }
  }
  if (href.length > 2048) return { ok: false, message: 'That address is too long.' }
  return { ok: true, href }
}
