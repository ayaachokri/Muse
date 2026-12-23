import { app, BrowserWindow, dialog } from 'electron'
import { traceClose } from './trace'
import { join } from 'node:path'
import { APP_NAME } from '@shared/constants'
import { TITLE_BAR_COLORS, TITLE_BAR_HEIGHT } from '@shared/chrome'
import type { AppTheme } from '@shared/model/settings'
import { Events } from '@shared/ipc/channels'
import type { CloseDecision } from '@shared/model/windowClose'
import { CloseGuard } from './closeGuard'
import { logError } from './log'

/** Recolor the native window buttons of every window. Returns false if nothing could be applied. */
export function applyTitleBarTheme(theme: AppTheme): boolean {
  const colors = TITLE_BAR_COLORS[theme]
  let applied = false
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.setTitleBarOverlay({ ...colors, height: TITLE_BAR_HEIGHT })
      win.setBackgroundColor(colors.color)
      applied = true
    } catch {
      /* platform without overlay support: the window keeps working */
    }
  }
  return applied
}

const guards = new WeakMap<BrowserWindow, CloseGuard>()

/** Hold back closing a window that has unsaved changes (see closeGuard.ts for the rules). */
function attachCloseGuard(win: BrowserWindow): void {
  const guard = new CloseGuard({
    askPage: () => {
      if (!win.isDestroyed()) win.webContents.send(Events.windowCloseRequested)
    },
    closeWindow: () => {
      if (!win.isDestroyed()) win.close()
    },
    confirmCloseAnyway: () =>
      dialog.showMessageBoxSync(win, {
        type: 'warning',
        title: APP_NAME,
        message: `${APP_NAME} is not responding`,
        detail: 'The open page has changes that could not be saved. Close anyway?',
        buttons: ['Close without saving', 'Keep waiting'],
        defaultId: 1,
        cancelId: 1,
        noLink: true
      }) === 0,
    isPageGone: () => win.webContents.isDestroyed() || win.webContents.isCrashed(),
    schedule: (run, ms) => setTimeout(run, ms),
    cancel: (handle) => clearTimeout(handle as NodeJS.Timeout)
  })
  guards.set(win, guard)
  win.on('close', (event) => {
    if (!guard.shouldAllowClose()) event.preventDefault()
  })
  // A full page load (e.g. a dev reload) starts the page over: nothing is unsaved any more.
  win.webContents.on('did-finish-load', () => guard.setDirty(false))
}

/** The open page reports whether it has unsaved changes. */
export function setWindowDirty(dirty: boolean): void {
  for (const win of BrowserWindow.getAllWindows()) guards.get(win)?.setDirty(dirty)
}

/** The page's answer to a close request. */
export function respondToClose(decision: CloseDecision): void {
  for (const win of BrowserWindow.getAllWindows()) guards.get(win)?.respond(decision)
}

export function createMainWindow(theme: AppTheme): BrowserWindow {
  const colors = TITLE_BAR_COLORS[theme]
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false, // shown on 'ready-to-show' → no white flash
    autoHideMenuBar: true, // menu hidden until Alt is pressed
    title: APP_NAME,
    backgroundColor: colors.color,
    // Frameless look: the page draws the title bar; Windows draws only the three buttons on top.
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...colors, height: TITLE_BAR_HEIGHT },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged
    }
  })

  traceClose(win)
  win.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit' || win.isDestroyed()) return
    logError('window process gone', details.reason)
    const reload =
      dialog.showMessageBoxSync(win, {
        type: 'error',
        title: APP_NAME,
        message: 'This window stopped working',
        detail: 'Saved pages are safe. The last few seconds of typing may be missing.',
        buttons: ['Reload', 'Quit'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      }) === 0
    if (reload) win.webContents.reload()
    else app.quit()
  })
  attachCloseGuard(win)
  win.once('ready-to-show', () => win.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}
