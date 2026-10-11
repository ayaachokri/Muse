import { NavLink } from 'react-router'
import { Badge } from '../design-system'
import { useIpc } from '../lib/useIpc'
import { MAIN_NAV, SETTINGS_NAV, type NavItem } from './navigation'
import styles from './Sidebar.module.css'

const infoCall = () => window.muse.app.info()

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}
    >
      <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
      {item.label}
    </NavLink>
  )
}

export function Sidebar() {
  const info = useIpc(infoCall)
  const version = info.state === 'done' && info.result.ok ? `v${info.result.data.version}` : ''

  return (
    <aside className={styles.sidebar} aria-label="Primary">
      <div className={styles.holes} aria-hidden="true" />

      <div className={styles.brand}>
        <NavLink to="/" className={styles.logo} aria-label="MUSE home">
          <span className={styles.spark} aria-hidden="true">
            ✦
          </span>
          <span className={styles.wordmark}>MUSE</span>
        </NavLink>
        <p className={styles.tagline}>a notebook with a personality</p>
      </div>

      <nav className={styles.nav}>
        {MAIN_NAV.map((group) => (
          <div key={group.heading} className={styles.group}>
            <p className={styles.heading}>{group.heading}</p>
            {group.items.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
          </div>
        ))}
      </nav>

      <div className={styles.footer}>
        <SidebarLink item={SETTINGS_NAV} />
        <div className={styles.version}>
          <span>{version}</span>
          <Badge tone="accent">Preview build</Badge>
        </div>
      </div>
    </aside>
  )
}
