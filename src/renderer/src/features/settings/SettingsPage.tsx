import { useCallback, useState } from 'react'
import { Button, Badge, Card, PageHeader, Segmented } from '../../design-system'
import { useAppTheme } from '../../app/ThemeProvider'
import { useIpc, type Loaded } from '../../lib/useIpc'
import styles from './SettingsPage.module.css'

type Row = [string, string, ('good' | 'bad')?]

/** Live proof that the renderer is sandboxed: none of these Node globals may exist here. */
function isolationRow(): Row {
  const w = window as unknown as Record<string, unknown>
  const leaks = ['require', 'process', 'Buffer', 'module'].filter(
    (k) => typeof w[k] !== 'undefined'
  )
  return leaks.length === 0
    ? ['Node access in renderer', '✓ none (sandboxed)', 'good']
    : ['Node access in renderer', `✗ exposed: ${leaks.join(', ')}`, 'bad']
}

function Rows<T>({ loaded, rows }: { loaded: Loaded<T>; rows: (data: T) => Row[] }) {
  if (loaded.state === 'loading') return <p className={styles.muted}>Checking…</p>
  if (!loaded.result.ok) {
    return (
      <p className={styles.bad} role="alert">
        {loaded.result.error.code}: {loaded.result.error.message}
      </p>
    )
  }
  return (
    <dl className={styles.rows}>
      {rows(loaded.result.data).map(([key, value, tone]) => (
        <div className={styles.row} key={key}>
          <dt className={styles.key}>{key}</dt>
          <dd className={`${styles.val} ${tone ? styles[tone] : ''}`} style={{ margin: 0 }}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function SettingsPage() {
  const [nonce, setNonce] = useState(0)
  const infoCall = useCallback(() => window.muse.app.info(), [])
  const healthCall = useCallback(() => window.muse.db.health(), [])
  const info = useIpc(infoCall, nonce)
  const health = useIpc(healthCall, nonce)
  const { theme, setTheme, saveError } = useAppTheme()
  const [cleaned, setCleaned] = useState('')
  const cleanUp = async (): Promise<void> => {
    const result = await window.muse.assets.cleanUp()
    if (!result.ok) return setCleaned(result.error.message)
    const { outcome, count } = result.data
    setCleaned(
      outcome === 'none'
        ? 'There are no unused pictures to remove.'
        : outcome === 'removed'
          ? `Removed ${count} unused picture${count === 1 ? '' : 's'}.`
          : 'Nothing was removed.'
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Choose how MUSE looks, and check that everything underneath it is healthy."
        actions={
          <Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>
            Re-run checks
          </Button>
        }
      />

      <Card as="section" className={styles.section} aria-labelledby="appearance">
        <div className={styles.sectionHead}>
          <h2 id="appearance">Appearance</h2>
          <Badge tone="success">Saved on this PC</Badge>
        </div>
        <div className={styles.row}>
          <div>
            <p className={styles.val} style={{ textAlign: 'left' }}>
              App theme
            </p>
            <p className={styles.key}>
              Paper is light; Ink is dark. This changes MUSE itself, not your pages.
            </p>
          </div>
          <Segmented
            label="App theme"
            value={theme}
            options={[
              { value: 'paper', label: 'Paper' },
              { value: 'ink', label: 'Ink' }
            ]}
            onChange={setTheme}
          />
        </div>
        {saveError && (
          <p className={styles.bad} role="alert">
            {saveError}
          </p>
        )}
      </Card>

      <Card as="section" className={styles.section} aria-labelledby="diag-app">
        <div className={styles.sectionHead}>
          <h2 id="diag-app">About this build</h2>
          <Badge tone="accent">Live</Badge>
        </div>
        <Rows
          loaded={info}
          rows={(d) => [
            ['App', `${d.name} ${d.version}${d.packaged ? '' : ' (development)'}`],
            ['Electron', d.electron],
            ['Chromium', d.chrome],
            ['Node', d.node],
            ['Platform', d.platform],
            isolationRow()
          ]}
        />
      </Card>

      <Card as="section" className={styles.section} aria-labelledby="diag-db">
        <div className={styles.sectionHead}>
          <h2 id="diag-db">Database</h2>
          <Badge tone="accent">Live</Badge>
        </div>
        <Rows
          loaded={health}
          rows={(d) => [
            [
              'Status',
              d.schemaVersion >= 1 ? `OK — schema v${d.schemaVersion}` : 'Not migrated',
              d.schemaVersion >= 1 ? 'good' : 'bad'
            ],
            ['SQLite', d.sqliteVersion],
            ['Journal mode', d.journalMode],
            ['Foreign keys', d.foreignKeys ? 'on' : 'OFF'],
            ['Tables', String(d.tables)],
            [
              'Search index (FTS5 trigram)',
              d.searchIndexOk ? 'OK' : 'MISSING',
              d.searchIndexOk ? 'good' : 'bad'
            ],
            ['Notes stored', String(d.noteCount)]
          ]}
        />
      </Card>

      <Card as="section" className={styles.section} aria-labelledby="storage">
        <div className={styles.sectionHead}>
          <h2 id="storage">Storage</h2>
        </div>
        <div className={styles.row}>
          <p className={styles.key}>
            Pictures you no longer use stay on this PC until you remove them.
          </p>
          <Button variant="secondary" onClick={() => void cleanUp()}>
            Clean up unused pictures
          </Button>
        </div>
        <p className={styles.muted} role="status">
          {cleaned}
        </p>
      </Card>
    </>
  )
}
