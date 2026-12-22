import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import { openDatabase, type Db } from './db/connection'
import { getSetting } from './db/settings'
import { registerIpc } from './ipc/register'
import { BackupService } from './backup/service'
import { applyPendingRestore, clearStaleStaging } from './backup/pending'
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
      const assetsDir = join(userData, 'assets')

      // A restore the person confirmed last time is put in place before anything opens the database.
      const restored = applyPendingRestore(userData, DB_FILE_NAME, assetsDir)
      clearStaleStaging(userData)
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

      registerAssetProtocol(db, assetsDir)
      const backups = new BackupService({ db, userData, assetsDir, appVersion: app.getVersion() })
      registerIpc(db, assetsDir, {
        backups,
        restartForRestore: () => {
          db?.close()
          db = null
          if (app.isPackaged) app.relaunch()
          app.exit(0)
        }
      })
      // One backup a day while MUSE is open (checked at start and then every hour).
      setTimeout(() => void backups.runAutoIfDue(), 5_000)
      setInterval(() => void backups.runAutoIfDue(), 60 * 60_000).unref()
      const saved = AppThemeSchema.safeParse(getSetting(db, 'app.theme'))
      mainWindow = createMainWindow(saved.success ? saved.data : DEFAULT_APP_THEME)
      mainWindow.on('closed', () => (mainWindow = null))
      if ('failed' in restored) dialog.showErrorBox('MUSE could not restore the backup', restored.failed)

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
