import { z } from 'zod'
import { VIEW_PAGES_KEY, ViewPagesTextSchema } from './viewState'

/** App-chrome themes. Independent from page aesthetics. */
export const AppThemeSchema = z.enum(['paper', 'ink'])
export type AppTheme = z.infer<typeof AppThemeSchema>
export const DEFAULT_APP_THEME: AppTheme = 'paper'

/** Allow-list of persisted settings. Add a key here AND in SettingWriteSchema to introduce a new one. */
export const SettingKeySchema = z.enum(['app.theme', VIEW_PAGES_KEY])
export type SettingKey = z.infer<typeof SettingKeySchema>

/** Validates both the key and its value shape in one place. */
export const SettingWriteSchema = z.discriminatedUnion('key', [
  z.strictObject({ key: z.literal('app.theme'), value: AppThemeSchema }),
  z.strictObject({ key: z.literal(VIEW_PAGES_KEY), value: ViewPagesTextSchema })
])
export type SettingWrite = z.infer<typeof SettingWriteSchema>

export const SettingReadSchema = z.object({ key: SettingKeySchema, value: z.string().nullable() })
export type SettingRead = z.infer<typeof SettingReadSchema>
