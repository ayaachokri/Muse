import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  AUTO_BACKUP,
  BACKUP_EXTENSION,
  type BackupFile,
  type BackupSource,
  type BackupStatus,
  type BackupSummary
} from '@shared/model/backup'
import { IpcException } from '@shared/ipc/result'
import type { Db } from '../db/connection'
import type { ImportBackupPagesResponse } from '@shared/model/importPages'
import { importPagesFromBackup } from '../import/importBackup'
import { BackupError, createBackup, stageBackup } from './backup'
import { stagingPath, writePendingRestore } from './pending'

const AUTO_NAME = new RegExp(`^muse-auto-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.${BACKUP_EXTENSION}$`)
const SAFETY_NAME = new RegExp(
  `^safety-before-restore-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.${BACKUP_EXTENSION}$`
)
const KEEP_SAFETY = 5

const pad = (n: number): string => String(n).padStart(2, '0')
/** Local time stamp used in file names: 2026-12-22-141500. */
export function stamp(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

// Backup preferences live in the same settings table but are written only by main,
// so the page can never supply a folder path of its own.
const KEYS = {
  auto: 'backup.auto',
  folder: 'backup.folder',
  last: 'backup.lastAutoAt',
  error: 'backup.lastError'
} as const

function readSetting(db: Db, key: string): unknown {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as
    { value_json: string } | undefined
  if (!row) return null
  try {
    return JSON.parse(row.value_json)
  } catch {
    return null
  }
}
function writeSetting(db: Db, key: string, value: unknown): void {
  if (value === null) {
    db.prepare('DELETE FROM settings WHERE key = ?').run(key)
    return
  }
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), Date.now())
}

export interface BackupServiceOptions {
  db: Db
  userData: string
  assetsDir: string
  appVersion: string
}

export class BackupService {
  private readonly db: Db
  private readonly userData: string
  private readonly assetsDir: string
  private readonly appVersion: string
  private running: Promise<unknown> | null = null
  private readonly staged = new Map<string, BackupSummary>()

  constructor(o: BackupServiceOptions) {
    this.db = o.db
    this.userData = o.userData
    this.assetsDir = o.assetsDir
    this.appVersion = o.appVersion
  }

  get defaultFolder(): string {
    return join(this.userData, 'backups', 'daily')
  }
  private get safetyFolder(): string {
    return join(this.userData, 'backups')
  }
  folder(): string {
    const v = readSetting(this.db, KEYS.folder)
    return typeof v === 'string' && v !== '' ? v : this.defaultFolder
  }
  autoEnabled(): boolean {
    return readSetting(this.db, KEYS.auto) !== 'off'
  }

  setAuto(enabled: boolean): void {
    writeSetting(this.db, KEYS.auto, enabled ? 'on' : 'off')
  }
  setFolder(path: string | null): void {
    writeSetting(this.db, KEYS.folder, path)
    writeSetting(this.db, KEYS.error, null)
  }

  private listIn(dir: string, source: BackupSource, pattern: RegExp): BackupFile[] {
    if (!existsSync(dir)) return []
    const out: BackupFile[] = []
    for (const name of readdirSync(dir)) {
      if (!pattern.test(name)) continue
      try {
        const st = statSync(join(dir, name))
        if (st.isFile()) out.push({ source, name, createdAt: Math.round(st.mtimeMs), bytes: st.size })
      } catch {
        /* vanished while listing */
      }
    }
    return out
  }

  files(): BackupFile[] {
    return [
      ...this.listIn(this.folder(), 'auto', AUTO_NAME),
      ...this.listIn(this.safetyFolder, 'safety', SAFETY_NAME)
    ].sort((a, b) => b.createdAt - a.createdAt)
  }

  status(): BackupStatus {
    const last = readSetting(this.db, KEYS.last)
    const err = readSetting(this.db, KEYS.error)
    const folder = this.folder()
    return {
      autoEnabled: this.autoEnabled(),
      folder,
      isDefaultFolder: folder === this.defaultFolder,
      lastAutoAt: typeof last === 'number' ? last : null,
      lastError: typeof err === 'string' ? err : null,
      files: this.files()
    }
  }

  /** Serialise backups: two at once would only compete for the same disk. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const next = (this.running ?? Promise.resolve()).catch(() => undefined).then(job)
    this.running = next
    return next
  }

  createTo(dest: string, now: number = Date.now()): Promise<BackupSummary> {
    return this.exclusive(() => createBackup(this.db, this.assetsDir, dest, this.appVersion, now))
  }

  /** Make today's automatic backup if one is due. Failures are remembered, never thrown. */
  async runAutoIfDue(now: number = Date.now()): Promise<'ran' | 'skipped' | 'failed'> {
    if (!this.autoEnabled()) return 'skipped'
    const last = readSetting(this.db, KEYS.last)
    if (typeof last === 'number' && now - last < AUTO_BACKUP.everyMs && now >= last) return 'skipped'
    const folder = this.folder()
    try {
      mkdirSync(folder, { recursive: true })
      await this.createTo(join(folder, `muse-auto-${stamp(now)}.${BACKUP_EXTENSION}`), now)
      writeSetting(this.db, KEYS.last, now)
      writeSetting(this.db, KEYS.error, null)
      this.pruneAuto(folder)
      return 'ran'
    } catch (err) {
      const why = err instanceof Error && err.message ? err.message : 'unknown problem'
      writeSetting(this.db, KEYS.error, `The last automatic backup failed: ${why}`)
      return 'failed'
    }
  }

  /** Only files MUSE itself named are ever removed; anything else in the folder is left alone. */
  private pruneAuto(folder: string): void {
    // Newest first by the date in the name, which survives a file being copied or touched.
    const mine = this.listIn(folder, 'auto', AUTO_NAME).sort((a, b) => (a.name < b.name ? 1 : -1))
    for (const f of mine.slice(AUTO_BACKUP.keep)) rmSync(join(folder, f.name), { force: true })
  }

  /** A listed file, resolved from its name alone: the name must be one we would have made. */
  resolve(source: BackupSource, name: string): string {
    const ok = source === 'auto' ? AUTO_NAME.test(name) : SAFETY_NAME.test(name)
    const path = join(source === 'auto' ? this.folder() : this.safetyFolder, name)
    if (!ok || !existsSync(path)) throw new IpcException('NOT_FOUND', 'That backup is no longer there.')
    return path
  }

  /** Unpack and check a backup. The page gets only a token, never a path. */
  stage(file: string): { token: string; summary: BackupSummary } {
    const token = randomBytes(16).toString('hex')
    try {
      const { summary } = stageBackup(file, stagingPath(this.userData, token))
      this.staged.set(token, summary)
      return { token, summary }
    } catch (err) {
      if (err instanceof BackupError) throw new IpcException('VALIDATION', err.message)
      throw new IpcException('VALIDATION', 'MUSE could not read this backup.')
    }
  }

  /** Add a staged backup's pages to this notebook as new pages. The backup is then discarded. */
  importPages(token: string, now: number = Date.now()): ImportBackupPagesResponse {
    if (!this.staged.has(token)) {
      throw new IpcException('NOT_FOUND', 'This backup is no longer ready. Choose it again.')
    }
    const result = importPagesFromBackup(this.db, this.assetsDir, stagingPath(this.userData, token), now)
    this.discard(token)
    return result
  }

  discard(token: string): void {
    if (!/^[a-f0-9]{32}$/.test(token)) return
    this.staged.delete(token)
    rmSync(stagingPath(this.userData, token), { recursive: true, force: true })
  }

  /**
   * Last step before the app restarts: keep a safety backup of what is there now, then leave
   * the note that makes the next start put the chosen backup in place.
   */
  async prepareRestore(token: string, now: number = Date.now()): Promise<void> {
    if (!this.staged.has(token)) {
      throw new IpcException('NOT_FOUND', 'This backup is no longer ready. Choose it again.')
    }
    const safety = join(this.safetyFolder, `safety-before-restore-${stamp(now)}.${BACKUP_EXTENSION}`)
    try {
      await this.createTo(safety, now)
    } catch {
      throw new IpcException(
        'INTERNAL',
        'MUSE could not make a safety backup first, so nothing was changed.'
      )
    }
    const old = this.listIn(this.safetyFolder, 'safety', SAFETY_NAME).sort((a, b) =>
      a.name < b.name ? 1 : -1
    )
    for (const f of old.slice(KEEP_SAFETY)) rmSync(join(this.safetyFolder, f.name), { force: true })
    writePendingRestore(this.userData, token)
  }
}
