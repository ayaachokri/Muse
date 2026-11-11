import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import { openDatabase, type Db } from './db/connection'
import { getSetting } from './db/settings'
import { registerIpc } from './ipc/register'
import { registerAssetProtocol, registerAssetScheme } from './protocol'
import { hardenWebContents, lockDownSession } from './security'
import { AppThemeSchema, DEFAULT_APP_THEME } from '@shared/model/settings'
import { createMainWindow } from './window'

registerAssetScheme() // must happen before app 'ready'

let db: Db | null = null
let mainWindow: BrowserWindow | null = null

// Two processes must never open the same SQLite file.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

  app
    .whenReady()
    .then(() => {
      lockDownSession()

      const userData = app.getPath('userData')
      try {
        db = openDatabase(join(userData, DB_FILE_NAME), { backupDir: join(userData, 'backups') })
      } catch (err) {
        dialog.showErrorBox(
          'MUSE could not open its database',
          `${err instanceof Error ? err.message : String(err)}\n\nYour data has not been modified.`
        )
        app.quit()
        return
      }

      const assetsDir = join(userData, 'assets')
      registerAssetProtocol(db, assetsDir)
      registerIpc(db, assetsDir)
      const saved = AppThemeSchema.safeParse(getSetting(db, 'app.theme'))
      mainWindow = createMainWindow(saved.success ? saved.data : DEFAULT_APP_THEME)
      mainWindow.on('closed', () => (mainWindow = null))

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0)
          mainWindow = createMainWindow(DEFAULT_APP_THEME)
      })
    })
    .catch((err) => {
      console.error('Fatal startup error', err)
      app.quit()
    })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    db?.close()
    db = null
  })
}
