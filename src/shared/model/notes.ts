import { z } from 'zod'
import { validateNoteDoc, type NoteDoc } from './noteDoc'
import { NoteLayoutInputSchema, NoteLayoutOutputSchema } from './noteLayout'
import { ObjectsInputSchema, ObjectsOutputSchema } from './objects'
import { NoteStyleInputSchema, NoteStyleOutputSchema } from './noteStyle'

/** Limits from docs/DATA_MODEL.md §11 (enforced in the main process). */
export const NOTE_TITLE_MAX = 300
export const NOTE_CONTENT_MAX_BYTES = 10 * 1024 * 1024

/** Starting look of a new note: no aesthetic chosen (MUSE's plain paper). See noteStyle.ts. */
export { DEFAULT_NOTE_STYLE } from './noteStyle'
/** Page geometry defaults (docs/DATA_MODEL.md §3). See noteLayout.ts. */
export { DEFAULT_NOTE_LAYOUT } from './noteLayout'

const NoteIdSchema = z.uuid()

const NoteTitleSchema = z
  .string()
  .max(NOTE_TITLE_MAX, `Titles can be at most ${NOTE_TITLE_MAX} characters.`)
  .refine((t) => !/[\r\n]/.test(t), 'A title must be a single line.')

/** Strict: what the renderer is allowed to send. */
const NoteDocInputSchema = z.custom<NoteDoc>().superRefine((value, ctx) => {
  const problem = validateNoteDoc(value)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})

/** Lenient: what main sends back. Stored documents are never rejected on the way out. */
const NoteDocOutputSchema = z.looseObject({
  type: z.literal('doc'),
  content: z.array(z.unknown()).optional()
})

const Millis = z.number().int().nonnegative()

export const NoteSummarySchema = z.object({
  id: NoteIdSchema,
  title: z.string(),
  excerpt: z.string(),
  wordCount: z.number().int().nonnegative(),
  isFavorite: z.boolean(),
  isPinned: z.boolean(),
  isArchived: z.boolean(),
  folderId: z.uuid().nullable(),
  tags: z.array(z.string()),
  /** Which aesthetic the page uses ('muse.plain@1' = none) and how many properties were changed. */
  themeId: z.string(),
  tweakCount: z.number().int().nonnegative(),
  createdAt: Millis,
  updatedAt: Millis
})
export type NoteSummary = z.infer<typeof NoteSummarySchema>

export const NoteSchema = NoteSummarySchema.extend({
  content: NoteDocOutputSchema,
  /** The page's appearance, kept apart from its content. */
  style: NoteStyleOutputSchema,
  /** The page's geometry (its width, for now). */
  layout: NoteLayoutOutputSchema,
  /** Sticky notes, stickers, images, text boxes and shapes on the page, in stacking order. */
  objects: ObjectsOutputSchema,
  /** Bumped on every save; the editor sends it back so a stale save is detected, not silently applied. */
  revision: z.number().int().positive()
})
export type Note = z.infer<typeof NoteSchema>

// ───────────────────────── requests & responses ─────────────────────────

export const NOTE_SORTS = ['updated', 'created', 'title'] as const
export type NoteSort = (typeof NOTE_SORTS)[number]

export const NotesListRequestSchema = z.strictObject({
  favoritesOnly: z.boolean().optional(),
  /** Left out = every folder; null = pages in no folder. */
  folderId: z.uuid().nullable().optional(),
  tagId: z.uuid().optional(),
  /** true = only archived pages; left out = only pages that are not archived. */
  archived: z.boolean().optional(),
  sort: z.enum(NOTE_SORTS).optional()
})
export type NotesListRequest = z.infer<typeof NotesListRequestSchema>
export const NotesListResponseSchema = z.object({ notes: z.array(NoteSummarySchema) })
export type NotesListResponse = z.infer<typeof NotesListResponseSchema>

export const NoteGetRequestSchema = z.strictObject({ id: NoteIdSchema })
export type NoteGetRequest = z.infer<typeof NoteGetRequestSchema>

export const NoteCreateRequestSchema = z.strictObject({
  title: NoteTitleSchema.optional(),
  /** Start the page in an aesthetic (e.g. from the gallery). Left out = plain paper. */
  style: NoteStyleInputSchema.optional()
})
export type NoteCreateRequest = z.infer<typeof NoteCreateRequestSchema>

export const NoteSaveRequestSchema = z.strictObject({
  id: NoteIdSchema,
  expectedRevision: z.number().int().positive(),
  title: NoteTitleSchema,
  content: NoteDocInputSchema,
  /** Left out = appearance unchanged. When present it replaces the stored style. */
  style: NoteStyleInputSchema.optional(),
  /** Left out = unchanged. */
  layout: NoteLayoutInputSchema.optional(),
  /** Left out = unchanged. When present it replaces every object on the page. */
  objects: ObjectsInputSchema.optional()
})
export type NoteSaveRequest = z.infer<typeof NoteSaveRequestSchema>

export const NoteSaveResultSchema = z.object({
  id: NoteIdSchema,
  revision: z.number().int().positive(),
  updatedAt: Millis,
  /** The title as stored (trimmed), so the editor can show exactly what was saved. */
  title: z.string(),
  excerpt: z.string(),
  wordCount: z.number().int().nonnegative()
})
export type NoteSaveResult = z.infer<typeof NoteSaveResultSchema>

export const NoteDeleteRequestSchema = z.strictObject({ id: NoteIdSchema })
export type NoteDeleteRequest = z.infer<typeof NoteDeleteRequestSchema>
export const NoteDeleteResponseSchema = z.object({ id: NoteIdSchema })
export type NoteDeleteResponse = z.infer<typeof NoteDeleteResponseSchema>

export const NoteSetFavoriteRequestSchema = z.strictObject({
  id: NoteIdSchema,
  value: z.boolean()
})
export type NoteSetFavoriteRequest = z.infer<typeof NoteSetFavoriteRequestSchema>
export const NoteSetFavoriteResponseSchema = z.object({ id: NoteIdSchema, isFavorite: z.boolean() })
export type NoteSetFavoriteResponse = z.infer<typeof NoteSetFavoriteResponseSchema>
