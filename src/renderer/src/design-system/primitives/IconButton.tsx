import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './IconButton.module.css'

/**
 * A small square button that holds only a drawn mark. It always needs a `label`, which becomes
 * both its accessible name and its tooltip. Pass `pressed` for a toggle (like a favorite).
 */
export function IconButton({
  label,
  pressed,
  tone = 'default',
  className,
  children,
  ...rest
}: {
  label: string
  pressed?: boolean
  tone?: 'default' | 'danger'
  children: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'aria-pressed' | 'title'>) {
  return (
    <button
      type="button"
      className={[styles.btn, tone === 'danger' ? styles.danger : '', className]
        .filter(Boolean)
        .join(' ')}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      {...rest}
    >
      {children}
    </button>
  )
}
