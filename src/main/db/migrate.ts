import type { Database } from 'better-sqlite3'

export interface Migration {
  version: number
  name: string
  sql: string
}

const FILE_RE = /(\d{3})_([a-z0-9_]+)\.sql$/

/** Turn `{ './migrations/001_init.sql': '<sql>' }` into a validated, ordered list. */
export function parseMigrations(files: Record<string, string>): Migration[] {
  const list: Migration[] = Object.entries(files).map(([path, sql]) => {
    const m = FILE_RE.exec(path)
    if (!m) throw new Error(`Invalid migration file name: ${path} (expected NNN_name.sql)`)
    return { version: Number(m[1]), name: m[2] as string, sql }
  })
  list.sort((a, b) => a.version - b.version)
  list.forEach((mig, i) => {
    if (mig.version !== i + 1) {
      throw new Error(
        `Migrations must be contiguous from 001; found ${mig.version} at position ${i + 1}`
      )
    }
  })
  return list
}

/** Bundled at build time by Vite; also works under Vitest. */
export function loadMigrations(): Migration[] {
  const files = import.meta.glob('./migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true
  }) as Record<string, string>
  return parseMigrations(files)
}

export function getSchemaVersion(db: Database): number {
  return db.pragma('user_version', { simple: true }) as number
}

export interface MigrateHooks {
  /** Called once, before the first pending migration is applied (e.g. to back up the DB file). */
  beforeApply?: (from: number, to: number) => void
}

export function runMigrations(
  db: Database,
  migrations: Migration[],
  hooks: MigrateHooks = {}
): { from: number; to: number } {
  const from = getSchemaVersion(db)
  const latest = migrations.length

  if (from > latest) {
    throw new Error(
      `This database (schema v${from}) was created by a newer version of MUSE (supports v${latest}). Please update the app.`
    )
  }

  const pending = migrations.filter((m) => m.version > from)
  if (pending.length === 0) return { from, to: from }

  hooks.beforeApply?.(from, latest)

  for (const mig of pending) {
    const apply = db.transaction(() => {
      db.exec(mig.sql)
      db.pragma(`user_version = ${mig.version}`) // version is an integer we control
    })
    apply()
  }
  return { from, to: latest }
}
