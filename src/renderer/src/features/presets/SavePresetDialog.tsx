import { useEffect, useMemo, useRef, useState } from 'react'
import type { NoteStyle } from '@shared/model/noteStyle'
import { USER_THEME_NAME_MAX, type UserTheme } from '@shared/model/userTheme'
import { Button, Dialog } from '../../design-system'
import { describeNoteStyle, presetRequestFor } from '../../themes/noteTheme'
import { usePresets } from './PresetsProvider'
import { suggestPresetName } from './presetsState'
import styles from './PresetDialogs.module.css'

/**
 * "Save as preset…": name the page's current look and keep it. Saving changes nothing about the
 * page itself (its text, its look and its saved state all stay as they are); the preset just
 * appears in My presets, ready to put on any page.
 */
export function SavePresetDialog({
  style,
  onClose,
  onSaved
}: {
  style: NoteStyle
  onClose: () => void
  onSaved: (theme: UserTheme) => void
}) {
  const presets = usePresets()
  const [name, setName] = useState(() => suggestPresetName(style, presets.themes))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // Start with the suggestion selected, so typing replaces it.
  useEffect(() => input.current?.select(), [])

  const request = useMemo(
    () => presetRequestFor(name, style, presets.themes),
    [name, style, presets.themes]
  )
  const settings = Object.keys(request.tokens).length
  const from = describeNoteStyle(style, presets.themes)
  const startedFrom =
    from.kind === 'preset'
      ? `, starting from ${from.name}`
      : from.kind === 'plain'
        ? ', starting from plain paper'
        : ''
  const ready = name.trim().length > 0 && !busy

  const save = async () => {
    if (!ready) return
    setBusy(true)
    setError(null)
    const r = await presets.save(name.trim(), style)
    if (r.ok) onSaved(r.theme)
    else {
      setBusy(false)
      setError(r.message)
    }
  }

  return (
    // Keys typed in the dialog belong to the dialog: Escape must not also close the dock behind it.
    <div onKeyDown={(e) => e.stopPropagation()}>
      <Dialog
        tag="Save"
        title="Save this look as a preset"
        onClose={() => !busy && onClose()}
        actions={
          <>
            <Button disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!ready} onClick={() => void save()}>
              {busy ? 'Saving…' : 'Save preset'}
            </Button>
          </>
        }
      >
        <p className={styles.note} style={{ marginTop: 0 }}>
          Keeps everything about how this page looks ({settings} settings{startedFrom}) so you can
          put it on any page. Your text isn’t touched, and this page stays as it is.
        </p>
        <div className={styles.field}>
          <label htmlFor="preset-name">Name</label>
          <input
            id="preset-name"
            ref={input}
            data-autofocus=""
            value={name}
            maxLength={USER_THEME_NAME_MAX}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void save()
              }
            }}
          />
          <span className={styles.count} aria-hidden="true">
            {name.length}/{USER_THEME_NAME_MAX}
          </span>
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </div>
  )
}
