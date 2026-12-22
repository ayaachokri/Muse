import { useCallback, useEffect, useState } from 'react'
import type { BackupFile, BackupStatus, BackupSummary } from '@shared/model/backup'
import type { IpcResult } from '@shared/ipc/result'
import { Badge, Button, Card, Dialog, PageHeader, Segmented } from '../../design-system'
import { formatBytes, formatWhen, plural } from './format'
import styles from './BackupsPage.module.css'

const BRIDGE_DOWN = 'Could not reach MUSE’s storage.'

interface Pending {
  token: string
  summary: BackupSummary
}

/** Back up, set up automatic backups, and restore. Nothing here ever shows or sends a file path. */
export function BackupsPage() {
  const [status, setStatus] = useState<BackupStatus | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [closing, setClosing] = useState(false)

  const fail = (result: IpcResult<unknown> | null) =>
    setError(result && !result.ok ? result.error.message : BRIDGE_DOWN)

  const refresh = useCallback(async () => {
    const result = await window.muse.backup.status().catch(() => null)
    if (result?.ok) setStatus(result.data)
    else fail(result)
  }, [])
  useEffect(() => {
    // Loaded once on arrival: setState happens after the awaited call, not during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
  }, [refresh])

  /** Run one action with the buttons disabled, so two cannot overlap. */
  const act = async (job: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await job()
    } finally {
      setBusy(false)
    }
  }

  const backUp = () =>
    act(async () => {
      const result = await window.muse.backup.create().catch(() => null)
      if (!result?.ok) return fail(result)
      if (!result.data.canceled) {
        const s = result.data.summary
        setMessage(
          `Backed up ${plural(s.pageCount, 'page')} and ${plural(s.pictureCount, 'picture')} (${formatBytes(s.bytes)}).`
        )
      }
      await refresh()
    })

  const setAuto = (enabled: boolean) =>
    act(async () => {
      const result = await window.muse.backup.setAuto({ enabled }).catch(() => null)
      if (result?.ok) setStatus(result.data)
      else fail(result)
    })

  const folder = (useDefault: boolean) =>
    act(async () => {
      const result = await window.muse.backup.chooseFolder({ useDefault }).catch(() => null)
      if (result?.ok) setStatus(result.data)
      else fail(result)
    })

  const inspect = (file: BackupFile | 'dialog') =>
    act(async () => {
      const from = file === 'dialog' ? 'dialog' : { source: file.source, name: file.name }
      const result = await window.muse.backup.inspect({ from }).catch(() => null)
      if (!result?.ok) return fail(result)
      if (!result.data.canceled) setPending({ token: result.data.token, summary: result.data.summary })
    })

  const cancelRestore = () => {
    if (busy || !pending) return
    void window.muse.backup.discard({ token: pending.token }).catch(() => null)
    setPending(null)
  }

  const addPages = () =>
    act(async () => {
      if (!pending) return
      const result = await window.muse.backup.importPages({ token: pending.token }).catch(() => null)
      setPending(null)
      if (!result?.ok) return fail(result)
      const r = result.data
      const skipped = r.skipped.length > 0 ? ` ${plural(r.skipped.length, 'page')} could not be read.` : ''
      setMessage(
        r.pages === 0
          ? `That backup has no pages to add.${skipped}`
          : `Added ${plural(r.pages, 'page')} and ${plural(r.pictures, 'picture')} in the folder “${r.folderName}”. Nothing you had was changed.${skipped} ${r.notes.join(' ')}`.trim()
      )
    })

  const restore = () =>
    act(async () => {
      if (!pending) return
      const result = await window.muse.backup.restore({ token: pending.token }).catch(() => null)
      if (result?.ok) {
        setPending(null)
        setClosing(true)
      } else {
        fail(result)
        void window.muse.backup.discard({ token: pending.token }).catch(() => null)
        setPending(null)
      }
    })

  const off = busy || closing

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Backups"
        description="Keep a copy of everything — pages, folders, tags, looks and pictures — in one file."
      />
      <p role="status" className={styles.message}>
        {closing
          ? 'MUSE is closing to finish the restore. Open it again in a moment.'
          : message}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      <Card as="section" className={styles.section} aria-labelledby="backup-now">
        <div className={styles.head}>
          <h2 id="backup-now">Back up now</h2>
        </div>
        <p className={styles.text}>
          Save one file anywhere you like: a USB stick, a cloud folder, another disk. You can use it
          on this PC or a new one.
        </p>
        <Button variant="primary" disabled={off} onClick={() => void backUp()}>
          Back up to a file…
        </Button>
      </Card>

      <Card as="section" className={styles.section} aria-labelledby="auto-backup">
        <div className={styles.head}>
          <h2 id="auto-backup">Automatic backups</h2>
          {status && (
            <Segmented
              label="Automatic backups"
              value={status.autoEnabled ? 'on' : 'off'}
              options={[
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' }
              ]}
              onChange={(v) => void setAuto(v === 'on')}
            />
          )}
        </div>
        <p className={styles.text}>
          While MUSE is open it makes one backup a day and keeps the newest 7. Older automatic
          backups are removed; other files in the folder are never touched.
        </p>
        {status && (
          <>
            <div className={styles.line}>
              <p className={styles.folder} title={status.folder}>
                {status.folder}
              </p>
              {status.isDefaultFolder && <Badge tone="accent">MUSE’s own folder</Badge>}
              <Button size="sm" disabled={off} onClick={() => void folder(false)}>
                Change folder…
              </Button>
              {!status.isDefaultFolder && (
                <Button size="sm" variant="ghost" disabled={off} onClick={() => void folder(true)}>
                  Use MUSE’s folder
                </Button>
              )}
            </div>
            <p className={styles.rowMeta}>
              {status.lastAutoAt
                ? `Last automatic backup: ${formatWhen(status.lastAutoAt)}.`
                : status.autoEnabled
                  ? 'No automatic backup yet.'
                  : 'Automatic backups are off.'}
            </p>
            {status.lastError && (
              <p role="alert" className={styles.error}>
                {status.lastError}
              </p>
            )}
            {status.isDefaultFolder && (
              <p className={styles.rowMeta}>
                MUSE’s own folder is on this PC’s drive. For safety against a broken disk, choose a
                folder on another drive or in a synced cloud folder.
              </p>
            )}
          </>
        )}
      </Card>

      <Card as="section" className={styles.section} aria-labelledby="restore">
        <div className={styles.head}>
          <h2 id="restore">Restore</h2>
        </div>
        <p className={styles.text}>
          Restoring replaces everything in MUSE with the backup. MUSE first saves a safety backup
          of what you have now, so you can go back.
        </p>
        <Button disabled={off} onClick={() => void inspect('dialog')}>
          Restore from a file…
        </Button>
        {status && status.files.length > 0 && (
          <ul className={styles.list} aria-label="Backups MUSE has made">
            {status.files.map((f) => (
              <li key={`${f.source}/${f.name}`} className={styles.row}>
                <div className={styles.rowText}>
                  <p className={styles.rowName}>{formatWhen(f.createdAt)}</p>
                  <p className={styles.rowMeta}>
                    {f.source === 'auto' ? 'Automatic backup' : 'Safety backup, made before a restore'}{' '}
                    · {formatBytes(f.bytes)}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={off}
                  aria-label={`Restore the backup from ${formatWhen(f.createdAt)}`}
                  onClick={() => void inspect(f)}
                >
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pending && (
        <Dialog
          tag="Choose what to do"
          tone="danger"
          title="Restore this backup?"
          onClose={cancelRestore}
          actions={
            <>
              <Button data-autofocus="" disabled={busy} onClick={cancelRestore}>
                Keep what I have
              </Button>
              <Button disabled={busy} onClick={() => void addPages()}>
                Add its pages as copies
              </Button>
              <Button
                variant="primary"
                className={styles.danger}
                disabled={busy}
                onClick={() => void restore()}
              >
                Replace everything
              </Button>
            </>
          }
        >
          <p>
            Made on {formatWhen(pending.summary.createdAt)}, it holds:
          </p>
          <ul className={styles.facts}>
            <li>{plural(pending.summary.pageCount, 'page')}</li>
            <li>{plural(pending.summary.trashCount, 'page')} in the Trash</li>
            <li>{plural(pending.summary.pictureCount, 'picture')}</li>
          </ul>
          <p>
            <strong>Add its pages as copies</strong> puts them in a new folder and changes nothing
            you have. <strong>Replace everything</strong> swaps all your data for this backup:
            anything written after that date is replaced. MUSE saves a safety backup first, then
            closes to finish. Open it again afterwards.
          </p>
        </Dialog>
      )}
    </>
  )
}
