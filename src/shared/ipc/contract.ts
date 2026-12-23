import { z } from 'zod'
import { Channels } from './channels'
import {
  AppThemeSchema,
  SettingKeySchema,
  SettingReadSchema,
  SettingWriteSchema
} from '../model/settings'
import {
  AssetInfoSchema,
  AssetsGetInfoRequestSchema,
  AssetsImportBytesRequestSchema,
  AssetsImportResponseSchema
} from '../model/assets'
import {
  NoteCreateRequestSchema,
  NoteDeleteRequestSchema,
  NoteDeleteResponseSchema,
  NoteGetRequestSchema,
  NoteSaveRequestSchema,
  NoteSaveResultSchema,
  NoteSchema,
  NoteSetFavoriteRequestSchema,
  NoteSetFavoriteResponseSchema,
  NotesListRequestSchema,
  NotesListResponseSchema
} from '../model/notes'
import {
  TrashListResponseSchema,
  TrashPurgeRequestSchema,
  TrashPurgeResponseSchema,
  TrashRestoreRequestSchema,
  TrashRestoreResponseSchema
} from '../model/trash'
import {
  FolderCreateRequestSchema,
  FolderDeleteRequestSchema,
  FolderIdSchema,
  FolderUpdateRequestSchema,
  LibrarySchema,
  NoteOrganizeRequestSchema
} from '../model/library'
import { SearchRequestSchema, SearchResponseSchema } from '../model/search'
import {
  BackupAckSchema,
  BackupChooseFolderRequestSchema,
  BackupCreateResponseSchema,
  BackupInspectRequestSchema,
  BackupInspectResponseSchema,
  BackupRestoreResponseSchema,
  BackupSetAutoRequestSchema,
  BackupStatusSchema,
  BackupTokenRequestSchema
} from '../model/backup'
import { ExportRequestSchema, ExportResponseSchema } from '../model/exportPage'
import { ImportBackupPagesResponseSchema, ImportFilesResponseSchema } from '../model/importPages'
import {
  RecoveryListRequestSchema,
  RecoveryListResponseSchema,
  RecoveryPagesResponseSchema,
  RecoveryRestoreRequestSchema,
  RecoveryRestoreResponseSchema
} from '../model/recovery'
import {
  ThemeCreateRequestSchema,
  ThemeDeleteRequestSchema,
  ThemeDeleteResponseSchema,
  ThemeSetFavoriteRequestSchema,
  ThemeSetFavoriteResponseSchema,
  ThemesListResponseSchema,
  UserThemeSchema
} from '../model/userTheme'
import {
  WindowAckSchema,
  WindowCloseResponseRequestSchema,
  WindowSetDirtyRequestSchema
} from '../model/windowClose'

export const AppInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  electron: z.string(),
  chrome: z.string(),
  node: z.string(),
  platform: z.string(),
  packaged: z.boolean()
})
export type AppInfo = z.infer<typeof AppInfoSchema>

export const DbHealthSchema = z.object({
  schemaVersion: z.number().int().nonnegative(),
  journalMode: z.string(),
  foreignKeys: z.boolean(),
  sqliteVersion: z.string(),
  tables: z.number().int().nonnegative(),
  searchIndexOk: z.boolean(),
  noteCount: z.number().int().nonnegative()
})
export type DbHealth = z.infer<typeof DbHealthSchema>

/**
 * Single source of truth for every channel: request schema + response schema.
 * Main validates requests AND responses against this; preload and renderer only use the types.
 */
export const contract = {
  [Channels.appInfo]: { req: z.undefined(), res: AppInfoSchema },
  [Channels.dbHealth]: { req: z.undefined(), res: DbHealthSchema },
  [Channels.settingsGet]: {
    req: z.strictObject({ key: SettingKeySchema }),
    res: SettingReadSchema
  },
  [Channels.settingsSet]: { req: SettingWriteSchema, res: SettingReadSchema },
  [Channels.windowApplyTheme]: {
    req: z.strictObject({ theme: AppThemeSchema }),
    res: z.object({ applied: z.boolean() })
  },
  [Channels.windowSetDirty]: { req: WindowSetDirtyRequestSchema, res: WindowAckSchema },
  [Channels.windowCloseResponse]: { req: WindowCloseResponseRequestSchema, res: WindowAckSchema },
  [Channels.notesList]: { req: NotesListRequestSchema, res: NotesListResponseSchema },
  [Channels.notesGet]: { req: NoteGetRequestSchema, res: NoteSchema },
  [Channels.notesCreate]: { req: NoteCreateRequestSchema, res: NoteSchema },
  [Channels.notesSave]: { req: NoteSaveRequestSchema, res: NoteSaveResultSchema },
  [Channels.notesDelete]: { req: NoteDeleteRequestSchema, res: NoteDeleteResponseSchema },
  [Channels.notesSetFavorite]: {
    req: NoteSetFavoriteRequestSchema,
    res: NoteSetFavoriteResponseSchema
  },
  [Channels.notesOrganize]: { req: NoteOrganizeRequestSchema, res: FolderIdSchema },
  [Channels.libraryGet]: { req: z.undefined(), res: LibrarySchema },
  [Channels.folderCreate]: { req: FolderCreateRequestSchema, res: FolderIdSchema },
  [Channels.folderUpdate]: { req: FolderUpdateRequestSchema, res: FolderIdSchema },
  [Channels.folderDelete]: { req: FolderDeleteRequestSchema, res: FolderIdSchema },
  [Channels.notesSearch]: { req: SearchRequestSchema, res: SearchResponseSchema },
  [Channels.trashList]: { req: z.undefined(), res: TrashListResponseSchema },
  [Channels.trashRestore]: { req: TrashRestoreRequestSchema, res: TrashRestoreResponseSchema },
  [Channels.trashPurge]: { req: TrashPurgeRequestSchema, res: TrashPurgeResponseSchema },
  [Channels.notesImportFiles]: { req: z.undefined(), res: ImportFilesResponseSchema },
  [Channels.backupImportPages]: {
    req: BackupTokenRequestSchema,
    res: ImportBackupPagesResponseSchema
  },
  [Channels.notesExport]: { req: ExportRequestSchema, res: ExportResponseSchema },
  [Channels.recoveryPages]: { req: z.undefined(), res: RecoveryPagesResponseSchema },
  [Channels.recoveryList]: { req: RecoveryListRequestSchema, res: RecoveryListResponseSchema },
  [Channels.recoveryRestore]: {
    req: RecoveryRestoreRequestSchema,
    res: RecoveryRestoreResponseSchema
  },
  [Channels.backupStatus]: { req: z.undefined(), res: BackupStatusSchema },
  [Channels.backupCreate]: { req: z.undefined(), res: BackupCreateResponseSchema },
  [Channels.backupSetAuto]: { req: BackupSetAutoRequestSchema, res: BackupStatusSchema },
  [Channels.backupChooseFolder]: {
    req: BackupChooseFolderRequestSchema,
    res: BackupStatusSchema
  },
  [Channels.backupInspect]: { req: BackupInspectRequestSchema, res: BackupInspectResponseSchema },
  [Channels.backupRestore]: { req: BackupTokenRequestSchema, res: BackupRestoreResponseSchema },
  [Channels.backupDiscard]: { req: BackupTokenRequestSchema, res: BackupAckSchema },
  [Channels.themesList]: { req: z.undefined(), res: ThemesListResponseSchema },
  [Channels.themesCreate]: { req: ThemeCreateRequestSchema, res: UserThemeSchema },
  [Channels.themesDelete]: { req: ThemeDeleteRequestSchema, res: ThemeDeleteResponseSchema },
  [Channels.themesSetFavorite]: {
    req: ThemeSetFavoriteRequestSchema,
    res: ThemeSetFavoriteResponseSchema
  },
  [Channels.assetsImportBytes]: {
    req: AssetsImportBytesRequestSchema,
    res: AssetsImportResponseSchema
  },
  [Channels.assetsImportFromDialog]: { req: z.undefined(), res: AssetsImportResponseSchema },
  [Channels.assetsGetInfo]: { req: AssetsGetInfoRequestSchema, res: AssetInfoSchema },
  [Channels.assetsCleanUp]: {
    req: z.undefined(),
    res: z.object({
      outcome: z.enum(['none', 'cancelled', 'removed']),
      count: z.number().int().nonnegative(),
      bytes: z.number().nonnegative()
    })
  }
} as const

export type Channel = keyof typeof contract
export type Req<C extends Channel> = z.infer<(typeof contract)[C]['req']>
export type Res<C extends Channel> = z.infer<(typeof contract)[C]['res']>
