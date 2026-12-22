import { z } from 'zod'

export const EXPORT_FORMATS = ['pdf', 'html', 'md', 'txt'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const EXPORT_LABELS: Record<ExportFormat, { name: string; ext: string; hint: string }> = {
  pdf: { name: 'PDF', ext: 'pdf', hint: 'To print or send. Pictures and notes included.' },
  html: { name: 'Web page (HTML)', ext: 'html', hint: 'One file; pictures are inside it.' },
  md: { name: 'Markdown', ext: 'md', hint: 'Plain text with simple formatting marks.' },
  txt: { name: 'Plain text', ext: 'txt', hint: 'Just the words.' }
}

export const ExportRequestSchema = z.strictObject({
  id: z.uuid(),
  format: z.enum(EXPORT_FORMATS)
})
export type ExportRequest = z.infer<typeof ExportRequestSchema>

export const ExportResponseSchema = z.discriminatedUnion('canceled', [
  z.object({ canceled: z.literal(true) }),
  z.object({
    canceled: z.literal(false),
    /** File name only, never a path. */
    name: z.string(),
    /** Things left out or not found, in plain words, to show next to "Exported". */
    notes: z.array(z.string())
  })
])
export type ExportResponse = z.infer<typeof ExportResponseSchema>
