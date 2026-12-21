import { z } from 'zod'

export const TrashedNoteSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  excerpt: z.string(),
  deletedAt: z.number().int().nonnegative()
})
export type TrashedNote = z.infer<typeof TrashedNoteSchema>

export const TrashListResponseSchema = z.object({ notes: z.array(TrashedNoteSchema) })
export type TrashListResponse = z.infer<typeof TrashListResponseSchema>

export const TrashRestoreRequestSchema = z.strictObject({ id: z.uuid() })
export const TrashRestoreResponseSchema = z.object({ id: z.uuid() })

export const TRASH_PURGE_MAX = 10_000
export const TrashPurgeRequestSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(TRASH_PURGE_MAX)
})
export const TrashPurgeResponseSchema = z.object({ removed: z.number().int().nonnegative() })
