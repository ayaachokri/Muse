import type { AppInfo, DbHealth } from './contract'
import type { AppTheme, SettingKey, SettingRead, SettingWrite } from '../model/settings'
import type { IpcResult } from './result'

/** The only surface the renderer can use to reach the outside world: `window.muse`. */
export interface MuseApi {
  app: {
    info(): Promise<IpcResult<AppInfo>>
  }
  db: {
    health(): Promise<IpcResult<DbHealth>>
  }
  window: {
    /** Recolors the native window buttons to match the app theme. */
    applyTheme(theme: AppTheme): Promise<IpcResult<{ applied: boolean }>>
  }
  settings: {
    get(key: SettingKey): Promise<IpcResult<SettingRead>>
    set(write: SettingWrite): Promise<IpcResult<SettingRead>>
  }
}
