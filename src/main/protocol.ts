import { net, protocol } from 'electron'
import { pathToFileURL } from 'node:url'
import { ASSET_SCHEME } from '@shared/constants'
import type { Db } from './db/connection'
import { assetFilePath, parseAssetUrl } from './assets/paths'

/** MUST run before `app.whenReady()`. */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

/**
 * `muse-asset://<sha256>` → file in userData/assets.
 * The URL carries ONLY a hash; the path is derived from the database row, so there is no
 * way to express a path traversal. Unknown hash → 404.
 */
export function registerAssetProtocol(db: Db, assetsDir: string): void {
  const find = db.prepare('SELECT ext FROM assets WHERE id = ?')
  protocol.handle(ASSET_SCHEME, async (request) => {
    const id = parseAssetUrl(request.url)
    if (!id) return new Response('Bad request', { status: 400 })
    const row = find.get(id) as { ext: string } | undefined
    if (!row) return new Response('Not found', { status: 404 })
    try {
      const file = assetFilePath(assetsDir, id, row.ext)
      return await net.fetch(pathToFileURL(file).toString())
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}
