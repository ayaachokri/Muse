import { z } from 'zod'

/**
 * Closing the window while a page has unsaved changes.
 *
 * The page tells the main process whether it has unsaved changes (`window:setDirty`). If the
 * person then closes the window, main holds the close back and asks the page to show its
 * prompt; the page answers with one of the decisions below (`window:closeResponse`).
 */
export const WindowSetDirtyRequestSchema = z.strictObject({ dirty: z.boolean() })
export type WindowSetDirtyRequest = z.infer<typeof WindowSetDirtyRequestSchema>

export const CloseDecisionSchema = z.enum([
  /** "I received your request and am showing the prompt": stops main's watchdog. */
  'showing',
  /** The person chose to close (after saving, or without saving). */
  'close',
  /** The person chose to keep editing. */
  'cancel'
])
export type CloseDecision = z.infer<typeof CloseDecisionSchema>

export const WindowCloseResponseRequestSchema = z.strictObject({ decision: CloseDecisionSchema })
export type WindowCloseResponseRequest = z.infer<typeof WindowCloseResponseRequestSchema>

export const WindowAckSchema = z.object({ acknowledged: z.literal(true) })
