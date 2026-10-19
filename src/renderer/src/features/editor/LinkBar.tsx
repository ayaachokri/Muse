import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../design-system'
import { parseLinkInput } from './linkInput'
import styles from './Toolbar.module.css'

/** A one-line address bar under the type tray: apply, change or remove a link. */
export function LinkBar({
  initialHref,
  hasLink,
  onApply,
  onRemove,
  onClose
}: {
  initialHref: string
  hasLink: boolean
  onApply: (href: string) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [value, setValue] = useState(initialHref)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const errorId = useId()

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const apply = () => {
    const parsed = parseLinkInput(value)
    if (!parsed.ok) {
      setError(parsed.message)
      return
    }
    onApply(parsed.href)
  }

  return (
    <div
      className={styles.linkBar}
      role="group"
      aria-label="Link"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <label className={styles.linkLabel} htmlFor={`${errorId}-in`}>
        Link to
      </label>
      <input
        id={`${errorId}-in`}
        ref={inputRef}
        className={styles.linkInput}
        type="text"
        inputMode="url"
        spellCheck={false}
        autoComplete="off"
        placeholder="example.com or name@example.com"
        value={value}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          setValue(e.target.value)
          setError(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            apply()
          }
        }}
      />
      <Button variant="primary" size="sm" onClick={apply}>
        {hasLink ? 'Update' : 'Add link'}
      </Button>
      {hasLink && (
        <Button size="sm" onClick={onRemove}>
          Remove
        </Button>
      )}
      <Button variant="ghost" size="sm" onClick={onClose}>
        Cancel
      </Button>
      {error && (
        <p id={errorId} className={styles.linkError} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
