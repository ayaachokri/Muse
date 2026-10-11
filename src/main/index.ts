import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import { openDatabase, type Db } from './db/connection'
import { registerIpc } from './ipc/register'
import { registerAssetProtocol, registerAssetScheme } from './protocol'
import { hardenWebContents, lockDownSession } from './security'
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

      registerAssetProtocol(db, join(userData, 'assets'))
      registerIpc(db)
      mainWindow = createMainWindow()
      mainWindow.on('closed', () => (mainWindow = null))

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) mainWindow = createMainWindow()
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
