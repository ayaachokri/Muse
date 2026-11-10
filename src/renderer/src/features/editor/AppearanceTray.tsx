import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { PLAIN_THEME_ID, type NoteStyle } from '@shared/model/noteStyle'
import type { UserTheme } from '@shared/model/userTheme'
import { Button } from '../../design-system'
import { panelId, Shelf, tabId } from '../aesthetics/Shelf'
import { AESTHETICS } from '../../themes/presets'
import {
  applyAesthetic,
  describeMaterials,
  findAesthetic,
  findUserTheme,
  resolveNoteTokens,
  sameStyle
} from '../../themes/noteTheme'
import { DeletePresetDialog } from '../presets/DeletePresetDialog'
import { usePresets } from '../presets/PresetsProvider'
import { DockTabs } from './DockTabs'
import { FavoriteToggle } from '../presets/FavoriteToggle'
import { MyPresets } from './MyPresets'
import type { DockMode, TrayState } from './useAppearance'
import styles from './AppearanceTray.module.css'

const PLAIN_ABOUT = {
  name: 'Plain paper',
  tagline: 'MUSE’s own bindery paper: no aesthetic, just you and the page.',
  materials: ['paper tones', 'Figtree text', 'ledger margin']
}

/**
 * Pull a notebook off the shelf. Choosing a spine only PREVIEWS it on the page behind this
 * panel; nothing changes until Apply. The page text is never touched.
 */
export function AppearanceTray({
  applied,
  tray,
  onSelect,
  onKeepTweaks,
  onApply,
  onCancel,
  onReset,
  onMode,
  onDetached
}: {
  applied: NoteStyle
  tray: TrayState
  onSelect: (id: string) => void
  onKeepTweaks: (keep: boolean) => void
  onApply: () => void
  onCancel: () => void
  onReset: () => void
  onMode: (mode: DockMode) => void
  /** A saved preset was deleted from here: the page must catch up (see useAppearance.detach). */
  onDetached: (theme: UserTheme) => void
}) {
  const presets = usePresets()
  const [deleting, setDeleting] = useState<UserTheme | null>(null)
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    root.current
      ?.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"], button[aria-pressed="true"]'
      )
      ?.focus()
  }, [])

  const isPlain = tray.previewId === PLAIN_THEME_ID
  const preset = findAesthetic(tray.previewId)
  const saved = findUserTheme(tray.previewId, presets.themes)
  const about = isPlain
    ? PLAIN_ABOUT
    : preset
      ? {
          name: preset.name,
          tagline: preset.tagline,
          // What a real page gets (not the gallery specimen's illustrations)
          materials: describeMaterials(resolveNoteTokens({ themeId: preset.id, overrides: {} }))
        }
      : saved
        ? {
            name: saved.name,
            tagline: `Your own preset, started from ${startedFrom(saved, presets.themes)}. Choose it to put its whole look on this page.`,
            materials: describeMaterials(
              resolveNoteTokens({ themeId: saved.id, overrides: {} }, presets.themes)
            )
          }
        : {
            name: 'Aesthetic unavailable',
            tagline:
              'This page used an aesthetic MUSE no longer has, so it is drawn with default settings. Pick another, or choose plain paper.',
            materials: []
          }
  const tweaks = Object.keys(applied.overrides).length
  const preview = applyAesthetic(applied, tray.previewId, tray.keepTweaks)
  const changed = !sameStyle(preview, applied)
  const showReset = tweaks > 0 && tray.previewId === applied.themeId

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onCancel()
    }
  }

  return (
    <section
      ref={root}
      className={styles.tray}
      aria-label="Choose an aesthetic for this page"
      onKeyDown={onKeyDown}
    >
      <DockTabs mode="aesthetic" onMode={onMode} />
      <p className={styles.state} role="status">
        {changed
          ? `Previewing ${about.name}. Not applied yet; your text is untouched.`
          : 'Pick a spine to preview it on this page.'}
      </p>

      <div className={styles.row}>
        <button
          type="button"
          className={styles.plain}
          aria-pressed={isPlain}
          onClick={() => onSelect(PLAIN_THEME_ID)}
        >
          <span>Plain paper</span>
        </button>
        <div className={styles.shelf}>
          <Shelf
            compact
            items={AESTHETICS}
            selectedId={isPlain ? '' : tray.previewId}
            plannedCount={AESTHETICS.length}
            onSelect={onSelect}
            favorites={presets.favoriteIds}
          />
        </div>
      </div>

      <MyPresets
        themes={presets.themes}
        status={presets.status}
        selectedId={tray.previewId}
        onSelect={onSelect}
        favorites={presets.favoriteIds}
      />

      <div
        className={styles.info}
        role="tabpanel"
        id={panelId}
        aria-labelledby={preset ? tabId(preset.id) : undefined}
      >
        <div className={styles.about}>
          <div className={styles.nameRow}>
            <h3 className={styles.name}>{about.name}</h3>
            {(preset || saved) && <FavoriteToggle themeId={tray.previewId} name={about.name} />}
          </div>
          <p className={styles.tagline}>{about.tagline}</p>
          {about.materials.length > 0 && (
            <p className={styles.materials}>
              <span>Gives your page</span> {about.materials.join(' · ')}
            </p>
          )}
        </div>

        <div className={styles.controls}>
          {tweaks > 0 && (
            <fieldset className={styles.rule}>
              <legend>Your {tweaks === 1 ? 'tweak' : `${tweaks} tweaks`}</legend>
              <label>
                <input
                  type="radio"
                  name="tweaks"
                  checked={tray.keepTweaks}
                  onChange={() => onKeepTweaks(true)}
                />
                <span>Keep my {tweaks === 1 ? 'tweak' : 'tweaks'}</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="tweaks"
                  checked={!tray.keepTweaks}
                  onChange={() => onKeepTweaks(false)}
                />
                <span>Start fresh</span>
              </label>
            </fieldset>
          )}
          <div className={styles.buttons}>
            {saved && (
              <Button variant="ghost" size="sm" onClick={() => setDeleting(saved)}>
                Delete preset…
              </Button>
            )}
            {showReset && (
              <Button variant="ghost" size="sm" onClick={onReset}>
                Reset my {tweaks === 1 ? 'tweak' : `${tweaks} tweaks`}
              </Button>
            )}
            <Button size="sm" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" disabled={!changed} onClick={onApply}>
              {changed ? `Apply ${about.name}` : 'Applied'}
            </Button>
          </div>
        </div>
      </div>
      {deleting && (
        <DeletePresetDialog
          theme={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(theme) => {
            setDeleting(null)
            onDetached(theme)
          }}
        />
      )}
    </section>
  )
}

/** Where a saved preset came from, in words: an aesthetic, another preset, or plain paper. */
function startedFrom(theme: UserTheme, themes: readonly UserTheme[]): string {
  if (!theme.basedOn) return 'plain paper'
  return (
    findAesthetic(theme.basedOn)?.name ??
    themes.find((t) => t.id === theme.basedOn)?.name ??
    'another look'
  )
}
