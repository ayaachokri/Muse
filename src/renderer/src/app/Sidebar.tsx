import { NavLink } from 'react-router'
import { useIpc } from '../lib/useIpc'
import { MAIN_NAV, SETTINGS_NAV, type NavItem } from './navigation'
import { useAppTheme } from './ThemeProvider'
import styles from './Sidebar.module.css'

const infoCall = () => window.muse.app.info()

function Tab({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => `${styles.tab} ${isActive ? styles.open : ''}`}
    >
      <span className={styles.num} aria-hidden="true">
        {item.index}
      </span>
      {item.label}
    </NavLink>
  )
}

/** Half-filled circle: paper ↔ ink. Drawn for MUSE, not borrowed from an icon set. */
function ThemeGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 1.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor" />
    </svg>
  )
}

export function Sidebar() {
  const info = useIpc(infoCall)
  const { theme, setTheme } = useAppTheme()
  const version = info.state === 'done' && info.result.ok ? `v${info.result.data.version}` : ''
  const next = theme === 'paper' ? 'ink' : 'paper'

  return (
    <aside className={styles.cover} aria-label="Primary">
      <div className={styles.stitch} aria-hidden="true" />

      <div className={styles.brand}>
        <div className={styles.plate}>
          <span className={styles.edition} aria-hidden="true">
            NOTEBOOK No. 001
          </span>
          <NavLink to="/" className={styles.wordmark} aria-label="MUSE home">
            MUSE
          </NavLink>
        </div>
        <p className={styles.tagline}>a notebook with a personality</p>
      </div>

      <nav className={styles.nav} aria-label="Sections">
        {MAIN_NAV.map((group) => (
          <div key={group.heading} className={styles.group}>
            <p className={styles.heading}>{group.heading}</p>
            {group.items.map((item) => (
              <Tab key={item.to} item={item} />
            ))}
          </div>
        ))}
      </nav>

      <div className={styles.footer}>
        <Tab item={SETTINGS_NAV} />
        <div className={styles.meta}>
          <span className={styles.version}>{version}</span>
          <span className={styles.draft}>PREVIEW</span>
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setTheme(next)}
            aria-label={`Switch to ${next === 'ink' ? 'dark (Ink)' : 'light (Paper)'} theme`}
            title={`Switch to ${next === 'ink' ? 'Ink (dark)' : 'Paper (light)'}`}
          >
            <ThemeGlyph />
          </button>
        </div>
      </div>
    </aside>
  )
}
