import type { Db } from './connection'
import type { SettingKey } from '@shared/model/settings'

/** Reads one persisted setting (stored as JSON text). Returns null when unset or unreadable. */
export function getSetting(db: Db, key: SettingKey): string | null {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as
    { value_json: string } | undefined
  if (!row) return null
  try {
    const parsed: unknown = JSON.parse(row.value_json)
    return typeof parsed === 'string' ? parsed : null
  } catch {
    return null
  }
}

export function setSetting(db: Db, key: SettingKey, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), Date.now())
}
