import { z } from 'zod'

export const BACKUP_EXTENSION = 'musebackup'
export const BACKUP_FORMAT = 'muse-backup'
export const BACKUP_FORMAT_VERSION = 1
/** Automatic backups: one a day, the newest this many are kept. */
export const AUTO_BACKUP = { everyMs: 24 * 60 * 60_000, keep: 7 } as const

const Millis = z.number().int().nonnegative()
const Count = z.number().int().nonnegative()

/** The first thing read from a backup. Anything else in the file is checked against it. */
export const BackupManifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int().positive(),
  createdAt: Millis,
  appVersion: z.string().max(40),
  schemaVersion: z.number().int().nonnegative(),
  pageCount: Count,
  trashCount: Count,
  pictureCount: Count
})
export type BackupManifest = z.infer<typeof BackupManifestSchema>

export const BackupSummarySchema = z.object({
  createdAt: Millis,
  appVersion: z.string(),
  pageCount: Count,
  trashCount: Count,
  pictureCount: Count,
  bytes: Count
})
export type BackupSummary = z.infer<typeof BackupSummarySchema>

export const BackupSourceSchema = z.enum(['auto', 'safety'])
export type BackupSource = z.infer<typeof BackupSourceSchema>

export const BackupFileSchema = z.object({
  source: BackupSourceSchema,
  name: z.string(),
  createdAt: Millis,
  bytes: Count
})
export type BackupFile = z.infer<typeof BackupFileSchema>

export const BackupStatusSchema = z.object({
  autoEnabled: z.boolean(),
  folder: z.string(),
  isDefaultFolder: z.boolean(),
  lastAutoAt: Millis.nullable(),
  lastError: z.string().nullable(),
  files: z.array(BackupFileSchema)
})
export type BackupStatus = z.infer<typeof BackupStatusSchema>

export const BackupCreateResponseSchema = z.discriminatedUnion('canceled', [
  z.object({ canceled: z.literal(true) }),
  z.object({ canceled: z.literal(false), path: z.string(), summary: BackupSummarySchema })
])
export type BackupCreateResponse = z.infer<typeof BackupCreateResponseSchema>

export const BackupInspectRequestSchema = z.strictObject({
  /** `dialog` = MUSE opens the file picker itself. Otherwise one file from the lists. */
  from: z.union([
    z.literal('dialog'),
    z.strictObject({ source: BackupSourceSchema, name: z.string().min(1).max(200) })
  ])
})
export type BackupInspectRequest = z.infer<typeof BackupInspectRequestSchema>

export const BackupInspectResponseSchema = z.discriminatedUnion('canceled', [
  z.object({ canceled: z.literal(true) }),
  z.object({ canceled: z.literal(false), token: z.string(), summary: BackupSummarySchema })
])
export type BackupInspectResponse = z.infer<typeof BackupInspectResponseSchema>

export const BackupTokenRequestSchema = z.strictObject({ token: z.string().min(8).max(100) })
export const BackupSetAutoRequestSchema = z.strictObject({ enabled: z.boolean() })
export const BackupChooseFolderRequestSchema = z.strictObject({ useDefault: z.boolean() })
export const BackupRestoreResponseSchema = z.object({ restarting: z.literal(true) })
export const BackupAckSchema = z.object({ done: z.literal(true) })
