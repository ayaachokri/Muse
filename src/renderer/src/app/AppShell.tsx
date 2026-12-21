import { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { Sidebar } from './Sidebar'
import styles from './AppShell.module.css'

export function AppShell() {
  const navigate = useNavigate()
  // Ctrl+F opens search from anywhere. Leaving an edited page saves it first, as always.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return
      e.preventDefault()
      // A dialog keeps the keyboard until it is answered.
      if (!document.querySelector('dialog[open], [aria-modal="true"]')) void navigate('/search')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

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
