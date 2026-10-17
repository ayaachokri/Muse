/** The complete allow-list of IPC channels. Naming convention: `domain:action`. */
export const Channels = {
  appInfo: 'app:info',
  dbHealth: 'db:health',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  windowApplyTheme: 'window:applyTheme'
} as const

export type ChannelName = (typeof Channels)[keyof typeof Channels]
