import { app, session, shell, type WebContents } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isAllowedExternalUrl, isTrustedRendererUrl, type TrustedRenderer } from '@shared/security'

export function getTrustedRenderer(): TrustedRenderer {
  return {
    devServerUrl: app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL'],
    prodIndexUrl: pathToFileURL(join(__dirname, '../renderer/index.html')).href
  }
}

export const isTrustedSender = (url: string | undefined): boolean =>
  isTrustedRendererUrl(url, getTrustedRenderer())

/** Deny every permission request (camera, mic, geolocation, notifications, …). MUSE needs none. */
export function lockDownSession(): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
}

/** Applied to EVERY webContents ever created (windows, popups, webviews). */
export function hardenWebContents(contents: WebContents): void {
  // No popups. A valid external link may open in the user's browser instead.
  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // The window may never navigate away from our own renderer page.
  contents.on('will-navigate', (event, url) => {
    if (!isTrustedSender(url)) {
      event.preventDefault()
      if (isAllowedExternalUrl(url)) void shell.openExternal(url)
    }
  })

  // <webview> is never used.
  contents.on('will-attach-webview', (event) => event.preventDefault())
}
