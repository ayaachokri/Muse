import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  applyPendingRestore,
  stagingPath,
  writePendingRestore,
  PENDING_FILE
} from '../../src/main/backup/pending'
import { createBackup } from '../../src/main/backup/backup'
import { isDamagedDatabaseError, restoreOverDamaged } from '../../src/main/backup/rescue'
import { openDatabase } from '../../src/main/db/connection'

const token = 'a'.repeat(32)
const read = (p: string): string => readFileSync(p, 'utf8')

/** A restore note written, and the old database already moved aside by an earlier attempt. */
function interrupted(swapped: boolean): { root: string; kept: string } {
  const root = mkdtempSync(join(tmpdir(), 'muse-restore-'))
  mkdirSync(stagingPath(root, token), { recursive: true })
  writePendingRestore(root, token)
  const { at } = JSON.parse(read(join(root, PENDING_FILE))) as { at: number }
  const aside = join(root, 'backups', `replaced-by-restore-${at}`)
  mkdirSync(aside, { recursive: true })
  writeFileSync(join(aside, 'muse.db'), 'ORIGINAL')
  writeFileSync(join(swapped ? root : stagingPath(root, token), 'muse.db'), 'RESTORED')
  return { root, kept: join(aside, 'muse.db') }
}

describe('an interrupted restore', () => {
  it.each([false, true])('finishes and keeps the original (already swapped: %s)', (swapped) => {
    const { root, kept } = interrupted(swapped)
    const out = applyPendingRestore(root, 'muse.db', join(root, 'assets'), Date.now() + 5000)
    expect(out).toEqual({ applied: true })
    expect(read(join(root, 'muse.db'))).toBe('RESTORED')
    expect(read(kept)).toBe('ORIGINAL')
    expect(existsSync(join(root, PENDING_FILE))).toBe(false)
  })
})

describe('a damaged database', () => {
  it('is recognised, replaced from a backup, and kept', async () => {
    const root = mkdtempSync(join(tmpdir(), 'muse-rescue-'))
    const file = join(root, 'muse.db')
    const assets = join(root, 'assets')
    const backup = join(root, 'good.musebackup')
    const db = openDatabase(file)
    await createBackup(db, assets, backup, '0.1.0')
    db.close()
    writeFileSync(file, 'this is not a database'.repeat(200))

    let failure: unknown
    try {
      openDatabase(file)
    } catch (err) {
      failure = err
    }
    expect(isDamagedDatabaseError(failure)).toBe(true)

    restoreOverDamaged(root, 'muse.db', assets, backup)
    openDatabase(file).close()
    const kept = readdirSync(join(root, 'backups')).find((n) => n.startsWith('damaged-'))
    expect(read(join(root, 'backups', kept!, 'muse.db'))).toContain('not a database')
  })

  it('does not treat a newer-version database as damage', () => {
    expect(isDamagedDatabaseError(new Error('created by a newer version of MUSE'))).toBe(false)
  })
})
