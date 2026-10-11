import type { AppInfo, DbHealth } from './contract'
import type { IpcResult } from './result'

/** The only surface the renderer can use to reach the outside world: `window.muse`. */
export interface MuseApi {
  app: {
    info(): Promise<IpcResult<AppInfo>>
  }
  db: {
    health(): Promise<IpcResult<DbHealth>>
  }
}
