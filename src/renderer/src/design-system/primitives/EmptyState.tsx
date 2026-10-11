import type { ReactNode } from 'react'
import styles from './EmptyState.module.css'

export function EmptyState({
  art,
  title,
  text,
  actions,
  note
}: {
  art?: ReactNode
  title: string
  text: ReactNode
  actions?: ReactNode
  note?: ReactNode
}) {
  return (
    <section className={styles.wrap}>
      {art && <div className={styles.art}>{art}</div>}
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{text}</p>
      {actions && <div className={styles.actions}>{actions}</div>}
      {note && <div className={styles.note}>{note}</div>}
    </section>
  )
}
