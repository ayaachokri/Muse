import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import styles from './Button.module.css'

type Variant = 'primary' | 'secondary' | 'ghost'
type Size = 'sm' | 'md'

const cls = (variant: Variant, size: Size, extra?: string) =>
  [styles.btn, styles[variant], styles[size], extra].filter(Boolean).join(' ')

interface CommonProps {
  variant?: Variant
  size?: Size
  children: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cls(variant, size, className)} {...rest}>
      {children}
    </button>
  )
}

/** A real in-app navigation that looks like a button. */
export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: CommonProps & LinkProps) {
  return (
    <Link className={cls(variant, size, className)} {...rest}>
      {children}
    </Link>
  )
}
