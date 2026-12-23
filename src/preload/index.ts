import { contextBridge, ipcRenderer } from 'electron'
import { Channels, Events } from '../shared/ipc/channels'
import type { MuseApi } from '../shared/ipc/api'

/**
 * The ONLY bridge between the sandboxed renderer and the main process.
 * Each method is a fixed wrapper around one allow-listed channel; there is no generic
 * `invoke(channel)` and `ipcRenderer` itself is never exposed.
 */
const api: MuseApi = {
  app: {
    info: () => ipcRenderer.invoke(Channels.appInfo)
  },
  db: {
    health: () => ipcRenderer.invoke(Channels.dbHealth)
  },
  window: {
    applyTheme: (theme) => ipcRenderer.invoke(Channels.windowApplyTheme, { theme }),
    setDirty: (req) => ipcRenderer.invoke(Channels.windowSetDirty, req),
    closeResponse: (req) => ipcRenderer.invoke(Channels.windowCloseResponse, req),
    onCloseRequested: (listener) => {
      // The event object is never handed to the page: it can only learn that a close was asked for.
      const handler = (): void => listener()
      ipcRenderer.on(Events.windowCloseRequested, handler)
      return () => {
        ipcRenderer.removeListener(Events.windowCloseRequested, handler)
      }
    }
  },
  settings: {
    get: (key) => ipcRenderer.invoke(Channels.settingsGet, { key }),
    set: (write) => ipcRenderer.invoke(Channels.settingsSet, write)
  },
  notes: {
    list: (req) => ipcRenderer.invoke(Channels.notesList, req),
    get: (req) => ipcRenderer.invoke(Channels.notesGet, req),
    create: (req) => ipcRenderer.invoke(Channels.notesCreate, req),
    save: (req) => ipcRenderer.invoke(Channels.notesSave, req),
    delete: (req) => ipcRenderer.invoke(Channels.notesDelete, req),
    setFavorite: (req) => ipcRenderer.invoke(Channels.notesSetFavorite, req),
    organize: (req) => ipcRenderer.invoke(Channels.notesOrganize, req),
    search: (req) => ipcRenderer.invoke(Channels.notesSearch, req)
  },
  library: {
    get: () => ipcRenderer.invoke(Channels.libraryGet),
    createFolder: (req) => ipcRenderer.invoke(Channels.folderCreate, req),
    updateFolder: (req) => ipcRenderer.invoke(Channels.folderUpdate, req),
    deleteFolder: (req) => ipcRenderer.invoke(Channels.folderDelete, req)
  },
  trash: {
    list: () => ipcRenderer.invoke(Channels.trashList),
    restore: (req) => ipcRenderer.invoke(Channels.trashRestore, req),
    purge: (req) => ipcRenderer.invoke(Channels.trashPurge, req)
  },
  importFiles: () => ipcRenderer.invoke(Channels.notesImportFiles),
  exportPage: (req) => ipcRenderer.invoke(Channels.notesExport, req),
  recovery: {
    pages: () => ipcRenderer.invoke(Channels.recoveryPages),
    list: (req) => ipcRenderer.invoke(Channels.recoveryList, req),
    restore: (req) => ipcRenderer.invoke(Channels.recoveryRestore, req)
  },
  backup: {
    status: () => ipcRenderer.invoke(Channels.backupStatus),
    create: () => ipcRenderer.invoke(Channels.backupCreate),
    setAuto: (req) => ipcRenderer.invoke(Channels.backupSetAuto, req),
    chooseFolder: (req) => ipcRenderer.invoke(Channels.backupChooseFolder, req),
    inspect: (req) => ipcRenderer.invoke(Channels.backupInspect, req),
    restore: (req) => ipcRenderer.invoke(Channels.backupRestore, req),
    importPages: (req) => ipcRenderer.invoke(Channels.backupImportPages, req),
    discard: (req) => ipcRenderer.invoke(Channels.backupDiscard, req)
  },
  themes: {
    list: () => ipcRenderer.invoke(Channels.themesList),
    create: (req) => ipcRenderer.invoke(Channels.themesCreate, req),
    delete: (req) => ipcRenderer.invoke(Channels.themesDelete, req),
    setFavorite: (req) => ipcRenderer.invoke(Channels.themesSetFavorite, req)
  },
  assets: {
    importFromDialog: () => ipcRenderer.invoke(Channels.assetsImportFromDialog),
    importBytes: (req) => ipcRenderer.invoke(Channels.assetsImportBytes, req),
    getInfo: (req) => ipcRenderer.invoke(Channels.assetsGetInfo, req),
    cleanUp: () => ipcRenderer.invoke(Channels.assetsCleanUp)
  }
}

contextBridge.exposeInMainWorld('muse', api)
