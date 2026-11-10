import { z } from 'zod'

/**
 * A page's geometry, stored in `notes.layout_json` (docs/DATA_MODEL.md). Phase 4 lets the person
 * choose the page's width; the rest is kept as it is for later phases.
 */
export interface NoteLayout {
  width: number
  minHeight: number
  showGrid: boolean
}

export const DEFAULT_NOTE_LAYOUT: NoteLayout = { width: 820, minHeight: 1100, showGrid: false }

/** The widths a page may have, in pixels. */
export const PAGE_WIDTH = { min: 560, max: 1000, step: 20 } as const

export const isValidPageWidth = (w: unknown): w is number =>
  typeof w === 'number' && Number.isInteger(w) && w >= PAGE_WIDTH.min && w <= PAGE_WIDTH.max

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Read what is stored, keeping every valid part and repairing the rest. Never throws. */
export function parseStoredLayout(json: string): { layout: NoteLayout; repaired: boolean } {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { layout: { ...DEFAULT_NOTE_LAYOUT }, repaired: true }
  }
  if (!isObject(raw)) return { layout: { ...DEFAULT_NOTE_LAYOUT }, repaired: true }
  let repaired = false
  const layout = { ...DEFAULT_NOTE_LAYOUT }
  if (isValidPageWidth(raw['width'])) layout.width = raw['width']
  else repaired = true
  if (typeof raw['minHeight'] === 'number' && Number.isFinite(raw['minHeight']))
    layout.minHeight = raw['minHeight']
  else repaired = true
  if (typeof raw['showGrid'] === 'boolean') layout.showGrid = raw['showGrid']
  else repaired = true
  return { layout, repaired }
}

/** What the renderer may send: just the width (the one setting a person can change now). */
export const NoteLayoutInputSchema = z.strictObject({
  width: z.number().int().min(PAGE_WIDTH.min).max(PAGE_WIDTH.max)
})

export const NoteLayoutOutputSchema = z.object({
  width: z.number().int(),
  minHeight: z.number(),
  showGrid: z.boolean()
})
