import { useEffect, useId, useRef, type ReactNode } from 'react'
import styles from './Dialog.module.css'

/**
 * A modal sheet in the bindery style, built on the native <dialog> element so focus is trapped,
 * Escape works and the page behind is inert. Render it only while it should be visible.
 * Put `data-autofocus` on the button that should have focus first.
 */
export function Dialog({
  tag,
  title,
  children,
  actions,
  tone = 'default',
  onClose
}: {
  /** Small label above the title, like a label-maker strip. */
  tag?: string
  title: string
  children?: ReactNode
  actions: ReactNode
  tone?: 'default' | 'danger'
  /** Called for Escape or a click on the backdrop. */
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!el.open) el.showModal()
    // Focus starts on the safest action: mark it with data-autofocus. (Native dialogs would
    // otherwise focus the first button, which is often the destructive one.)
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (el.open) el.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${tone === 'danger' ? styles.danger : ''}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={styles.sheet}>
        {tag && <p className={styles.tag}>{tag}</p>}
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {children && <div className={styles.body}>{children}</div>}
        <div className={styles.actions}>{actions}</div>
      </div>
    </dialog>
  )
}
