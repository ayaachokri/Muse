import { contextBridge, ipcRenderer } from 'electron'
import { Channels } from '../shared/ipc/channels'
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
    applyTheme: (theme) => ipcRenderer.invoke(Channels.windowApplyTheme, { theme })
  },
  settings: {
    get: (key) => ipcRenderer.invoke(Channels.settingsGet, { key }),
    set: (write) => ipcRenderer.invoke(Channels.settingsSet, write)
  }
}

contextBridge.exposeInMainWorld('muse', api)
