/// <reference types="vite/client" />
import type { MuseApi } from '@shared/ipc/api'

declare global {
  interface Window {
    muse: MuseApi
  }
}
