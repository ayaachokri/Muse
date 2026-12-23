import { app } from 'electron'
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

const MAX_BYTES = 512 * 1024

/** A small local crash log (userData/logs/muse.log). Errors only, never page content. */
export function logError(where: string, err: unknown): void {
  console.error(where, err)
  try {
    const dir = join(app.getPath('userData'), 'logs')
    const file = join(dir, 'muse.log')
    mkdirSync(dir, { recursive: true })
    try {
      if (statSync(file).size > MAX_BYTES) renameSync(file, `${file}.old`)
    } catch {
      /* no log yet */
    }
    const what = err instanceof Error ? (err.stack ?? err.message) : String(err)
    appendFileSync(file, `${new Date().toISOString()} ${where}: ${what}\n`)
  } catch {
    /* logging must never cause a second failure */
  }
}
