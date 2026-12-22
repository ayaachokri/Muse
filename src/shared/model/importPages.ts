import { z } from 'zod'

export const IMPORT_LIMITS = { maxFiles: 200, maxFileBytes: 5 * 1024 * 1024 } as const
export const IMPORT_EXTENSIONS = ['md', 'markdown', 'txt', 'text'] as const

const Skipped = z.object({ name: z.string(), reason: z.string() })

export const ImportFilesResponseSchema = z.discriminatedUnion('canceled', [
  z.object({ canceled: z.literal(true) }),
  z.object({
    canceled: z.literal(false),
    /** The folder the new pages were put in (nothing is mixed into existing folders). */
    folderName: z.string().nullable(),
    imported: z.array(z.object({ id: z.uuid(), title: z.string(), notes: z.array(z.string()) })),
    skipped: z.array(Skipped)
  })
])
export type ImportFilesResponse = z.infer<typeof ImportFilesResponseSchema>

export const ImportBackupPagesResponseSchema = z.object({
  folderName: z.string().nullable(),
  pages: z.number().int().nonnegative(),
  pictures: z.number().int().nonnegative(),
  skipped: z.array(Skipped),
  notes: z.array(z.string())
})
export type ImportBackupPagesResponse = z.infer<typeof ImportBackupPagesResponseSchema>
