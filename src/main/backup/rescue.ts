/**
 * The way back when the database itself cannot be opened. No Electron imports, so it is testable.
 * The damaged files are moved to backups/damaged-<time>/ and never deleted.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { BACKUP_EXTENSION } from '@shared/model/backup'
import { stageBackup } from './backup'
import { applyPendingRestore, stagingPath, writePendingRestore } from './pending'

/** True only for damage. A newer-version or permission error must not lead to a restore. */
export function isDamagedDatabaseError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const code = (err as { code?: unknown }).code
  if (typeof code === 'string' && /^SQLITE_(CORRUPT|NOTADB)/.test(code)) return true
  return err.message.startsWith('Database integrity check failed')
}

/** MUSE's own backups in its own folders, newest first. */
export function ownBackups(userData: string): string[] {
  const found: { path: string; at: number }[] = []
  for (const dir of [join(userData, 'backups'), join(userData, 'backups', 'daily')]) {
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(`.${BACKUP_EXTENSION}`)) continue
      const path = join(dir, name)
      found.push({ path, at: statSync(path).mtimeMs })
    }
  }
  return found.sort((a, b) => b.at - a.at).map((f) => f.path)
}

/** Check the backup, then swap it in. Throws (changing nothing) if it cannot be used. */
export function restoreOverDamaged(
  userData: string,
  dbFileName: string,
  assetsDir: string,
  backupFile: string
): void {
  const token = randomBytes(16).toString('hex')
  stageBackup(backupFile, stagingPath(userData, token))
  writePendingRestore(userData, token, 'damaged')
  const outcome = applyPendingRestore(userData, dbFileName, assetsDir)
  if (!outcome.applied) {
    throw new Error('failed' in outcome ? outcome.failed : 'The backup was not applied.')
  }
}
