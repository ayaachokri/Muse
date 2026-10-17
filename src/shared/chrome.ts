import type { AppTheme } from './model/settings'

/**
 * Colors for the native window-control buttons (minimize / maximize / close) drawn over the page
 * in the custom title bar. `color` MUST equal --ui-bg of the same theme (tests/unit/titlebar.test.ts).
 */
export const TITLE_BAR_HEIGHT = 40

export const TITLE_BAR_COLORS: Record<AppTheme, { color: string; symbolColor: string }> = {
  paper: { color: '#f6f1e7', symbolColor: '#2b2622' },
  ink: { color: '#17141a', symbolColor: '#efe9e1' }
}
