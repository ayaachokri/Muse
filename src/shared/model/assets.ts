import { z } from 'zod'
import { ASSET_ID_PATTERN } from './objects'

/**
 * Imported pictures. Files live outside the database, named by their SHA-256 hash
 * (`userData/assets/ab/ab12….png`); the `assets` table holds a row per file. Importing the same
 * picture twice stores it once. MUSE keeps the original file untouched: it never recompresses or
 * resizes what someone brings in.
 */

export const IMAGE_LIMITS = {
  /** docs/PRODUCT_SPEC.md: imported images ≤ 25 MB each. */
  maxBytes: 25 * 1024 * 1024,
  /** Largest width or height, and largest width × height. Guards against decompression bombs. */
  maxDimension: 16_384,
  maxPixels: 100_000_000,
  /** Files accepted from one picker selection. */
  maxFilesPerPick: 20,
  maxNameLength: 200
} as const

export const IMAGE_FORMATS_LABEL = 'PNG, JPEG, GIF or WebP'

export const AssetInfoSchema = z.object({
  id: z.string().regex(ASSET_ID_PATTERN),
  mime: z.string(),
  /** Pixels. Null only for rows that were stored without a size. */
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  byteSize: z.number().int().nonnegative(),
  /** The file's name when it was imported (no folders), if it had one. */
  name: z.string().nullable(),
  /** True when the library knows the picture but its file is no longer on disk. */
  missing: z.boolean()
})
export type AssetInfo = z.infer<typeof AssetInfoSchema>

/** One file that was not imported, and why, in words that can be shown as they are. */
export const AssetRejectionSchema = z.object({ name: z.string(), reason: z.string() })
export type AssetRejection = z.infer<typeof AssetRejectionSchema>

export const AssetsImportResponseSchema = z.object({
  imported: z.array(AssetInfoSchema),
  rejected: z.array(AssetRejectionSchema),
  /** The person closed the picker without choosing anything. */
  canceled: z.boolean()
})
export type AssetsImportResponse = z.infer<typeof AssetsImportResponseSchema>

/** Dropped or pasted pictures arrive as bytes: the page never sends a file path. */
export const AssetsImportBytesRequestSchema = z.strictObject({
  name: z.string().max(1000),
  bytes: z
    .instanceof(Uint8Array)
    .refine((b) => b.byteLength <= IMAGE_LIMITS.maxBytes, 'That picture is larger than 25 MB.')
})
export type AssetsImportBytesRequest = z.infer<typeof AssetsImportBytesRequestSchema>

export const AssetsGetInfoRequestSchema = z.strictObject({ id: z.string().regex(ASSET_ID_PATTERN) })
export type AssetsGetInfoRequest = z.infer<typeof AssetsGetInfoRequestSchema>
