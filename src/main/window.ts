import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { APP_NAME } from '@shared/constants'
import { TITLE_BAR_COLORS, TITLE_BAR_HEIGHT } from '@shared/chrome'
import type { AppTheme } from '@shared/model/settings'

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

  win.once('ready-to-show', () => win.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}
