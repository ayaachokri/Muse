import { IpcException } from '@shared/ipc/result'
import { findUnusedAssets, removeAssets } from '../assets/cleanup'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { Channels } from '@shared/ipc/channels'
import type { Channel } from '@shared/ipc/contract'
import { getAssetInfo, importBytesResponse, importFiles } from '../assets/import'
import type { Db } from '../db/connection'
import { getDbHealth } from '../db/health'
import { createNote, deleteNote, getNote, listNotes, saveNote, setNoteFavorite } from '../db/notes'
import { createFolder, deleteFolder, getLibrary, organizeNote, updateFolder } from '../db/library'
import { searchNotes } from '../db/search'
import { getSetting, setSetting } from '../db/settings'
import { listRecoveryCopies, listRecoveryPages, restoreRecoveryCopy } from '../db/recovery'
import { EXPORT_LABELS } from '@shared/model/exportPage'
import { safeFileName } from '@shared/export/fileName'
import { fileLabel, loadExportInput, renderForFormat, writeFileAtomic } from '../export/export'
import { htmlToPdf, windowToPdf } from '../export/pdf'
import { renderHtml } from '@shared/export/render'
import { importTextFiles } from '../import/importFiles'
import { IMPORT_EXTENSIONS } from '@shared/model/importPages'
import type { BackupService } from '../backup/service'
import { stamp } from '../backup/service'
import { BACKUP_EXTENSION } from '@shared/model/backup'
import { listTrash, purgeNotes, restoreNote } from '../db/trash'
import { createTheme, deleteTheme, listThemes, setThemeFavorite } from '../db/themes'
import { isTrustedSender } from '../security'
import { applyTitleBarTheme, respondToClose, setWindowDirty } from '../window'
import { dispatch, type Handler } from './dispatch'

function handle<C extends Channel>(channel: C, handler: Handler<C>): void {
  ipcMain.handle(channel, (event, raw: unknown) =>
    dispatch(
      channel,
      {
        senderUrl: event.senderFrame?.url,
        isTrusted: isTrustedSender,
        onError: (ch, err) => console.error(`[ipc:${ch}]`, err)
      },
      raw,
      handler
    )
  )
}

export interface RegisterOptions {
  backups: BackupService
  /** Close the database and leave, restarting when the app is installed. Used after a restore. */
  restartForRestore: () => void
}

export function registerIpc(db: Db, assetsDir: string, opts: RegisterOptions): void {
  const { backups } = opts
  const parent = (): BrowserWindow | null => BrowserWindow.getFocusedWindow()
  const openDialog = (options: Electron.OpenDialogOptions) => {
    const win = parent()
    return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
  }
  const saveDialog = (options: Electron.SaveDialogOptions) => {
    const win = parent()
    return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)
  }
  const backupFilter = [{ name: 'MUSE backup', extensions: [BACKUP_EXTENSION] }]

  handle(Channels.appInfo, () => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron ?? 'unknown',
    chrome: process.versions.chrome ?? 'unknown',
    node: process.versions.node,
    platform: process.platform,
    packaged: app.isPackaged
  }))

  handle(Channels.dbHealth, () => getDbHealth(db))

  handle(Channels.settingsGet, ({ key }) => ({ key, value: getSetting(db, key) }))

  handle(Channels.windowApplyTheme, ({ theme }) => ({ applied: applyTitleBarTheme(theme) }))

  handle(Channels.windowSetDirty, ({ dirty }) => {
    setWindowDirty(dirty)
    return { acknowledged: true as const }
  })

  handle(Channels.windowCloseResponse, ({ decision }) => {
    respondToClose(decision)
    return { acknowledged: true as const }
  })

  handle(Channels.settingsSet, (write) => {
    setSetting(db, write.key, write.value)
    return { key: write.key, value: write.value }
  })

  handle(Channels.notesList, (req) => ({ notes: listNotes(db, req) }))
  handle(Channels.notesGet, ({ id }) => getNote(db, id))
  handle(Channels.notesCreate, ({ title, style }) => createNote(db, title, undefined, style))
  handle(Channels.notesSave, (req) => saveNote(db, req))
  handle(Channels.notesDelete, ({ id }) => deleteNote(db, id))
  handle(Channels.notesSetFavorite, ({ id, value }) => setNoteFavorite(db, id, value))

  handle(Channels.notesOrganize, (req) => organizeNote(db, req))
  handle(Channels.libraryGet, () => getLibrary(db))
  handle(Channels.folderCreate, (req) => createFolder(db, req))
  handle(Channels.folderUpdate, (req) => updateFolder(db, req))
  handle(Channels.folderDelete, ({ id }) => deleteFolder(db, id))
  handle(Channels.notesSearch, (req) => searchNotes(db, req))
  handle(Channels.trashList, () => ({ notes: listTrash(db) }))
  handle(Channels.trashRestore, ({ id }) => restoreNote(db, id))
  handle(Channels.trashPurge, ({ ids }) => purgeNotes(db, ids))

  handle(Channels.notesImportFiles, async () => {
    const picked = await openDialog({
      title: 'Import text or Markdown files',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Text and Markdown', extensions: [...IMPORT_EXTENSIONS] }]
    })
    if (picked.canceled || picked.filePaths.length === 0) return { canceled: true as const }
    return importTextFiles(db, picked.filePaths)
  })
  handle(Channels.backupImportPages, ({ token }) => backups.importPages(token))
  handle(Channels.notesExport, async ({ id, format, size }) => {
    const note = getNote(db, id) // also proves the page exists before any dialog opens
    const label = EXPORT_LABELS[format]
    const picked = await saveDialog({
      title: `Export as ${label.name}`,
      defaultPath: `${safeFileName(note.title)}.${label.ext}`,
      filters: [{ name: label.name, extensions: [label.ext] }]
    })
    if (picked.canceled || !picked.filePath) return { canceled: true as const }
    // The person may type another extension; the format they chose decides the contents.
    let notes: string[]
    if (format === 'styled') {
      const win = parent() ?? BrowserWindow.getAllWindows()[0]
      if (!win || !size) {
        throw new IpcException('VALIDATION', 'The page could not be prepared. Try again.')
      }
      const out = await windowToPdf(win, size)
      writeFileAtomic(picked.filePath, out.pdf)
      notes = out.split ? ['This page is very long, so it continues onto a second sheet.'] : []
    } else if (format === 'pdf') {
      const html = renderHtml(loadExportInput(db, assetsDir, id, true))
      writeFileAtomic(picked.filePath, await htmlToPdf(html.text))
      notes = html.notes
    } else {
      const out = renderForFormat(db, assetsDir, id, format)
      writeFileAtomic(picked.filePath, out.text)
      notes = out.notes
    }
    return { canceled: false as const, name: fileLabel(picked.filePath), notes }
  })
  handle(Channels.recoveryPages, () => ({ pages: listRecoveryPages(db) }))
  handle(Channels.recoveryList, ({ noteId }) => listRecoveryCopies(db, noteId))
  handle(Channels.recoveryRestore, ({ noteId, copyId }) => restoreRecoveryCopy(db, noteId, copyId))

  handle(Channels.backupStatus, () => backups.status())
  handle(Channels.backupCreate, async () => {
    const picked = await saveDialog({
      title: 'Back up MUSE',
      defaultPath: `muse-backup-${stamp(Date.now()).slice(0, 10)}.${BACKUP_EXTENSION}`,
      filters: backupFilter
    })
    if (picked.canceled || !picked.filePath) return { canceled: true as const }
    const summary = await backups.createTo(picked.filePath)
    return { canceled: false as const, path: picked.filePath, summary }
  })
  handle(Channels.backupSetAuto, ({ enabled }) => {
    backups.setAuto(enabled)
    if (enabled) void backups.runAutoIfDue()
    return backups.status()
  })
  handle(Channels.backupChooseFolder, async ({ useDefault }) => {
    if (useDefault) {
      backups.setFolder(null)
    } else {
      const picked = await openDialog({
        title: 'Folder for automatic backups',
        properties: ['openDirectory', 'createDirectory']
      })
      if (!picked.canceled && picked.filePaths[0]) backups.setFolder(picked.filePaths[0])
    }
    return backups.status()
  })
  handle(Channels.backupInspect, async ({ from }) => {
    let file: string
    if (from === 'dialog') {
      const picked = await openDialog({
        title: 'Choose a MUSE backup',
        properties: ['openFile'],
        filters: backupFilter
      })
      if (picked.canceled || !picked.filePaths[0]) return { canceled: true as const }
      file = picked.filePaths[0]
    } else {
      file = backups.resolve(from.source, from.name)
    }
    return { canceled: false as const, ...backups.stage(file) }
  })
  handle(Channels.backupRestore, async ({ token }) => {
    await backups.prepareRestore(token)
    // Answer first, then restart: the page must hear that it worked.
    setTimeout(() => opts.restartForRestore(), 400)
    return { restarting: true as const }
  })
  handle(Channels.backupDiscard, ({ token }) => {
    backups.discard(token)
    return { done: true as const }
  })

  handle(Channels.themesList, () => listThemes(db))
  handle(Channels.themesCreate, (req) => createTheme(db, req))
  handle(Channels.themesDelete, ({ id }) => deleteTheme(db, id))
  handle(Channels.themesSetFavorite, ({ themeId, value }) => setThemeFavorite(db, themeId, value))

  handle(Channels.assetsImportBytes, ({ name, bytes }) =>
    importBytesResponse(db, assetsDir, name, bytes)
  )
  handle(Channels.assetsCleanUp, async () => {
    const unused = findUnusedAssets(db)
    const count = unused.length
    const bytes = unused.reduce((sum, a) => sum + a.byteSize, 0)
    if (count === 0) return { outcome: 'none' as const, count, bytes }
    const options = {
      type: 'warning' as const,
      title: 'MUSE',
      message: `Remove ${count} unused picture${count === 1 ? '' : 's'}?`,
      detail: `This frees ${(bytes / 1024 / 1024).toFixed(1)} MB. No page, Trash item, recovery copy or saved look uses them. Older backups still contain them.`,
      buttons: ['Keep them', 'Remove'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    }
    const win = parent()
    const answer = win
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options)
    if (answer.response !== 1) return { outcome: 'cancelled' as const, count, bytes }
    removeAssets(db, assetsDir, findUnusedAssets(db)) // looked up again: the dialog was open
    return { outcome: 'removed' as const, count, bytes }
  })
  handle(Channels.assetsGetInfo, ({ id }) => getAssetInfo(db, assetsDir, id))
  handle(Channels.assetsImportFromDialog, async () => {
    const options = {
      title: 'Add pictures',
      properties: ['openFile' as const, 'multiSelections' as const],
      filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]
    }
    const win = BrowserWindow.getFocusedWindow()
    const picked = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) {
      return { imported: [], rejected: [], canceled: true }
    }
    return importFiles(db, assetsDir, picked.filePaths)
  })
}
