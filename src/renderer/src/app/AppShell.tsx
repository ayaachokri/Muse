import { Outlet } from 'react-router'
import { Sidebar } from './Sidebar'
import styles from './AppShell.module.css'

export function AppShell() {
  return (
    <div className={styles.shell}>
      <div className={styles.dragStrip} aria-hidden="true" />
      <Sidebar />
      <main className={styles.main} id="main">
        <div className={styles.content}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
