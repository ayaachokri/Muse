import { z } from 'zod'

export const LIBRARY_LIMITS = { nameMax: 80, tagsPerNote: 20 } as const

const Name = z.string().trim().min(1, 'Give it a name.').max(LIBRARY_LIMITS.nameMax)

export const FolderSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  name: z.string()
})
export type Folder = z.infer<typeof FolderSchema>

export const LibrarySchema = z.object({
  folders: z.array(FolderSchema),
  tags: z.array(z.object({ id: z.uuid(), name: z.string() }))
})
export type Library = z.infer<typeof LibrarySchema>

export const FolderCreateRequestSchema = z.strictObject({
  name: Name,
  parentId: z.uuid().nullable()
})
export type FolderCreateRequest = z.infer<typeof FolderCreateRequestSchema>
export const FolderUpdateRequestSchema = z.strictObject({
  id: z.uuid(),
  name: Name,
  parentId: z.uuid().nullable()
})
export type FolderUpdateRequest = z.infer<typeof FolderUpdateRequestSchema>
export const FolderDeleteRequestSchema = z.strictObject({ id: z.uuid() })
export const FolderIdSchema = z.object({ id: z.uuid() })

/** Only the fields that are sent are changed. */
export const NoteOrganizeRequestSchema = z.strictObject({
  id: z.uuid(),
  folderId: z.uuid().nullable().optional(),
  tags: z.array(Name).max(LIBRARY_LIMITS.tagsPerNote).optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional()
})
export type NoteOrganizeRequest = z.infer<typeof NoteOrganizeRequestSchema>

/** Folders in reading order, each with how deep it sits. */
export function folderTree(folders: readonly Folder[]): { folder: Folder; depth: number }[] {
  const out: { folder: Folder; depth: number }[] = []
  const walk = (parentId: string | null, depth: number): void => {
    for (const folder of folders.filter((f) => f.parentId === parentId)) {
      out.push({ folder, depth })
      walk(folder.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}
