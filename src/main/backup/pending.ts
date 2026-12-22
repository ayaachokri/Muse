import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, copyFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

/**
 * A restore cannot swap the database while it is open, so it happens in two steps:
 *   1. the person confirms → the backup is already unpacked and checked in `restore-staging/`,
 *      a safety backup of the current data is made, and a small note `pending-restore.json` is written
 *   2. at the next start, BEFORE the database is opened, `applyPendingRestore` puts it in place
 * The data being replaced is moved aside (never deleted) and put back if anything goes wrong.
 */

export const STAGING_ROOT = 'restore-staging'
export const PENDING_FILE = 'pending-restore.json'
const KEEP_REPLACED = 1

export function stagingPath(userData: string, token: string): string {
  return join(userData, STAGING_ROOT, token)
}

export function writePendingRestore(userData: string, token: string): void {
  const tmp = join(userData, `${PENDING_FILE}.tmp`)
  writeFileSync(tmp, JSON.stringify({ token, at: Date.now() }))
  renameSync(tmp, join(userData, PENDING_FILE))
}

export type RestoreOutcome =
  | { applied: false }
  | { applied: true }
  | { applied: false; failed: string }

function copyAssets(from: string, to: string): void {
  if (!existsSync(from)) return
  for (const sub of readdirSync(from, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue
    for (const f of readdirSync(join(from, sub.name))) {
      const dest = join(to, sub.name, f)
      if (existsSync(dest)) continue // content-addressed: same name = same picture
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(join(from, sub.name, f), dest)
    }
  }
}

/** Call once at start-up, before opening the database. Never throws. */
export function applyPendingRestore(
  userData: string,
  dbFileName: string,
  assetsDir: string,
  now: number = Date.now()
): RestoreOutcome {
  const marker = join(userData, PENDING_FILE)
  if (!existsSync(marker)) return { applied: false }

  const dbPath = join(userData, dbFileName)
  const aside = join(userData, 'backups', `replaced-by-restore-${now}`)
  let movedAside = false
  try {
    const note = JSON.parse(readFileSync(marker, 'utf8')) as { token?: unknown }
    const token = typeof note.token === 'string' ? note.token : ''
    if (!/^[a-f0-9]{32}$/.test(token)) throw new Error('Bad restore note.')
    const stage = resolve(stagingPath(userData, token))
    if (!stage.startsWith(resolve(userData, STAGING_ROOT) + sep)) throw new Error('Bad restore note.')
    const stagedDb = join(stage, 'muse.db')
    if (!existsSync(stagedDb)) throw new Error('The unpacked backup is missing.')

    copyAssets(join(stage, 'assets'), assetsDir) // additive, so safe to do first

    mkdirSync(aside, { recursive: true })
    for (const suffix of ['', '-wal', '-shm']) {
      if (existsSync(dbPath + suffix)) renameSync(dbPath + suffix, join(aside, dbFileName + suffix))
    }
    movedAside = true
    renameSync(stagedDb, dbPath)

    rmSync(marker, { force: true })
    rmSync(join(userData, STAGING_ROOT), { recursive: true, force: true })
    pruneReplaced(join(userData, 'backups'))
    return { applied: true }
  } catch (err) {
    if (movedAside) {
      try {
        rmSync(dbPath, { force: true })
        for (const suffix of ['', '-wal', '-shm']) {
          if (existsSync(join(aside, dbFileName + suffix))) {
            renameSync(join(aside, dbFileName + suffix), dbPath + suffix)
          }
        }
      } catch {
        /* the moved-aside copy stays in `aside` for manual recovery */
      }
    }
    rmSync(marker, { force: true })
    rmSync(join(userData, STAGING_ROOT), { recursive: true, force: true })
    return {
      applied: false,
      failed: `The restore could not be finished (${err instanceof Error ? err.message : 'unknown error'}). Your previous data was kept.`
    }
  }
}

function pruneReplaced(backupsDir: string): void {
  if (!existsSync(backupsDir)) return
  const old = readdirSync(backupsDir)
    .filter((n) => /^replaced-by-restore-\d+$/.test(n))
    .sort((a, b) => Number(b.split('-').pop()) - Number(a.split('-').pop()))
    .slice(KEEP_REPLACED)
  for (const n of old) rmSync(join(backupsDir, n), { recursive: true, force: true })
}

/** Unpacked backups that were never confirmed are not needed after a restart. */
export function clearStaleStaging(userData: string): void {
  if (existsSync(join(userData, PENDING_FILE))) return
  rmSync(join(userData, STAGING_ROOT), { recursive: true, force: true })
}
