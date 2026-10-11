import { join } from 'node:path'
import { ASSET_SCHEME } from '@shared/constants'

export const ASSET_ID_RE = /^[a-f0-9]{64}$/ // sha256 hex
export const ASSET_EXT_RE = /^[a-z0-9]{1,8}$/

/** `muse-asset://<sha256>` → the hash, or null for anything else. Paths/queries are never trusted. */
export function parseAssetUrl(raw: string): string | null {
  try {
    const u = new URL(raw)
    if (u.protocol !== `${ASSET_SCHEME}:`) return null
    const id = u.hostname.toLowerCase()
    return ASSET_ID_RE.test(id) ? id : null
  } catch {
    return null
  }
}

/** Content-addressed layout: <assetsDir>/<first 2 hex chars>/<hash>.<ext>. Built only from validated parts. */
export function assetFilePath(assetsDir: string, id: string, ext: string): string {
  if (!ASSET_ID_RE.test(id)) throw new Error('Invalid asset id')
  if (!ASSET_EXT_RE.test(ext)) throw new Error('Invalid asset extension')
  return join(assetsDir, id.slice(0, 2), `${id}.${ext}`)
}
