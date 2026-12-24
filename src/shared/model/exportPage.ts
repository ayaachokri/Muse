import { z } from 'zod'

export const EXPORT_FORMATS = ['styled', 'pdf', 'html', 'md', 'txt'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const EXPORT_LABELS: Record<ExportFormat, { name: string; ext: string; hint: string }> = {
  styled: {
    name: 'PDF, as it looks',
    ext: 'pdf',
    hint: 'Your colours, fonts and layout, on one long page.'
  },
  pdf: { name: 'PDF, plain', ext: 'pdf', hint: 'To print on paper. Text first, then pictures.' },
  html: { name: 'Web page (HTML)', ext: 'html', hint: 'One file; pictures are inside it.' },
  md: { name: 'Markdown', ext: 'md', hint: 'Plain text with simple formatting marks.' },
  txt: { name: 'Plain text', ext: 'txt', hint: 'Just the words.' }
}

export const ExportRequestSchema = z.strictObject({
  id: z.uuid(),
  format: z.enum(EXPORT_FORMATS),
  /** Size of the on-screen copy in CSS pixels; needed for `styled` only. */
  size: z
    .strictObject({
      width: z.number().int().min(100).max(10_000),
      height: z.number().int().min(100).max(500_000)
    })
    .optional()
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
