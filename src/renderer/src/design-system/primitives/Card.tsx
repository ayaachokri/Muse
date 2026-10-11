import type { HTMLAttributes } from 'react'
import styles from './Card.module.css'

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article'
  tone?: 'default' | 'tinted'
  raised?: boolean
  padded?: boolean
}

export function Card({
  as: Tag = 'div',
  tone = 'default',
  raised = false,
  padded = true,
  className,
  ...rest
}: CardProps) {
  const classes = [
    styles.card,
    tone === 'tinted' && styles.tinted,
    raised && styles.raised,
    padded && styles.padded,
    className
  ]
    .filter(Boolean)
    .join(' ')
  return <Tag className={classes} {...rest} />
}
