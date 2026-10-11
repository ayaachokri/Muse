/** The complete allow-list of IPC channels. Naming convention: `domain:action`. */
export const Channels = {
  appInfo: 'app:info',
  dbHealth: 'db:health'
} as const

export type ChannelName = (typeof Channels)[keyof typeof Channels]
