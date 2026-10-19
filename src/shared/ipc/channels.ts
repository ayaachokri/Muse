/** The complete allow-list of IPC channels. Naming convention: `domain:action`. */
export const Channels = {
  appInfo: 'app:info',
  dbHealth: 'db:health',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  windowApplyTheme: 'window:applyTheme',
  notesList: 'notes:list',
  notesGet: 'notes:get',
  notesCreate: 'notes:create',
  notesSave: 'notes:save',
  notesDelete: 'notes:delete',
  notesSetFavorite: 'notes:setFavorite'
} as const

export type ChannelName = (typeof Channels)[keyof typeof Channels]
