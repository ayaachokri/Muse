import { z } from 'zod'

const Millis = z.number().int().nonnegative()
const Count = z.number().int().nonnegative()

export const RECOVERY_REASONS = ['interval', 'manual', 'pre-restore', 'theme-apply', 'pre-delete'] as const

export const RecoveryPageSchema = z.object({
  noteId: z.uuid(),
  title: z.string(),
  copies: Count,
  latestAt: Millis
})
export type RecoveryPage = z.infer<typeof RecoveryPageSchema>
export const RecoveryPagesResponseSchema = z.object({ pages: z.array(RecoveryPageSchema) })

export const RecoveryCopySchema = z.object({
  id: z.uuid(),
  createdAt: Millis,
  reason: z.enum(RECOVERY_REASONS),
  title: z.string(),
  excerpt: z.string(),
  wordCount: Count,
  objectCount: Count,
  /** The saved objects could not all be read back as they were (they are repaired on restore). */
  damaged: z.boolean()
})
export type RecoveryCopy = z.infer<typeof RecoveryCopySchema>

export const RecoveryListRequestSchema = z.strictObject({ noteId: z.uuid() })
export const RecoveryListResponseSchema = z.object({
  title: z.string(),
  copies: z.array(RecoveryCopySchema)
})
export type RecoveryListResponse = z.infer<typeof RecoveryListResponseSchema>

export const RecoveryRestoreRequestSchema = z.strictObject({
  noteId: z.uuid(),
  copyId: z.uuid()
})
export const RecoveryRestoreResponseSchema = z.object({ id: z.uuid(), revision: z.number().int().positive() })
