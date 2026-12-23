/** The complete allow-list of IPC channels. Naming convention: `domain:action`. */
export const Channels = {
  appInfo: 'app:info',
  dbHealth: 'db:health',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  windowApplyTheme: 'window:applyTheme',
  windowSetDirty: 'window:setDirty',
  windowCloseResponse: 'window:closeResponse',
  notesList: 'notes:list',
  notesGet: 'notes:get',
  notesCreate: 'notes:create',
  notesSave: 'notes:save',
  notesDelete: 'notes:delete',
  notesSetFavorite: 'notes:setFavorite',
  notesOrganize: 'notes:organize',
  libraryGet: 'library:get',
  folderCreate: 'library:createFolder',
  folderUpdate: 'library:updateFolder',
  folderDelete: 'library:deleteFolder',
  notesSearch: 'notes:search',
  trashList: 'trash:list',
  trashRestore: 'trash:restore',
  trashPurge: 'trash:purge',
  notesImportFiles: 'notes:importFiles',
  backupImportPages: 'backup:importPages',
  notesExport: 'notes:export',
  recoveryPages: 'recovery:pages',
  recoveryList: 'recovery:list',
  recoveryRestore: 'recovery:restore',
  backupStatus: 'backup:status',
  backupCreate: 'backup:create',
  backupSetAuto: 'backup:setAuto',
  backupChooseFolder: 'backup:chooseFolder',
  backupInspect: 'backup:inspect',
  backupRestore: 'backup:restore',
  backupDiscard: 'backup:discard',
  themesList: 'themes:list',
  themesCreate: 'themes:create',
  themesDelete: 'themes:delete',
  themesSetFavorite: 'themes:setFavorite',
  assetsImportBytes: 'assets:importBytes',
  assetsImportFromDialog: 'assets:importFromDialog',
  assetsGetInfo: 'assets:getInfo',
  assetsCleanUp: 'assets:cleanUp'
} as const

export type ChannelName = (typeof Channels)[keyof typeof Channels]

/**
 * Messages the main process pushes to the page (not request/response, so not in the contract).
 * The page can only listen to these through `window.muse`; it can never send on them.
 */
export const Events = {
  /** The window is being closed while the page has unsaved changes: show the prompt. */
  windowCloseRequested: 'window:closeRequested'
} as const
