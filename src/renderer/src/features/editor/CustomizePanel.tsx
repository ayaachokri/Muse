import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { PAGE_WIDTH, DEFAULT_NOTE_LAYOUT } from '@shared/model/noteLayout'
import type { NoteStyle } from '@shared/model/noteStyle'
import { getTokenDef } from '@shared/model/tokenCatalog'
import { Button, Dialog } from '../../design-system'
import { usePresets } from '../presets/PresetsProvider'
import { SavePresetDialog } from '../presets/SavePresetDialog'
import {
  DERIVED_COLOR_PATHS,
  PALETTE_PATHS,
  PANEL_GROUPS,
  SECTIONS,
  contrastNote,
  pageColors,
  type SectionId
} from '../../themes/inspector'
import { findAesthetic, resolveNoteTokens } from '../../themes/noteTheme'
import { AESTHETICS } from '../../themes/presets'
import { DockTabs } from './DockTabs'
import { TokenControl } from './TokenControl'
import controls from './TokenControl.module.css'
import type { DockMode } from './useAppearance'
import dock from './AppearanceTray.module.css'
import styles from './CustomizePanel.module.css'

/** The page colours worth offering as one-click swatches: the ones the page is already made of. */
const SWATCH_PATHS = [
  'color.page-bg',
  'color.text',
  'color.heading',
  'color.accent',
  'color.accent-2',
  'color.border'
]

/**
 * Change anything about this page's look, and see it on the page as you do. Every control comes
 * from the token catalog, so it can only offer values MUSE can store. Changes are live, count
 * as unsaved edits, and each one has its own way back to the aesthetic's value.
 */
export function CustomizePanel({
  style,
  width,
  onWidth,
  onSet,
  onSetMany,
  onReset,
  onClearAll,
  onMode,
  onClose
}: {
  style: NoteStyle
  width: number
  onWidth: (width: number) => void
  onSet: (path: string, value: string) => void
  onSetMany: (patch: Record<string, string | null>) => void
  onReset: (path: string) => void
  onClearAll: () => void
  onMode: (mode: DockMode) => void
  onClose: () => void
}) {
  const [section, setSection] = useState<SectionId>('type')
  const [confirmAll, setConfirmAll] = useState(false)
  const [savingPreset, setSavingPreset] = useState(false)
  const [savedName, setSavedName] = useState<string | null>(null)
  const presets = usePresets()
  const [borrow, setBorrow] = useState(AESTHETICS[0]?.id ?? '')
  const widthId = useId()
  const root = useRef<HTMLElement>(null)

  const tokens = resolveNoteTokens(style, presets.themes)
  const colors = pageColors(tokens)
  const effective = (path: string): string =>
    style.overrides[path] ?? colors[path] ?? tokens[path] ?? ''
  const tweaks = Object.keys(style.overrides).length
  const swatches = [...new Set(SWATCH_PATHS.map((p) => colors[p]).filter((c): c is string => !!c))]

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    }
  }

  const borrowPalette = () => {
    const from = findAesthetic(borrow)
    if (!from) return
    const t = resolveNoteTokens({ themeId: from.id, overrides: {} })
    const patch: Record<string, string | null> = {}
    for (const p of PALETTE_PATHS) if (t[p]) patch[p] = t[p] as string
    // Link, selection and code colours follow the palette again, unless set by hand afterwards.
    for (const p of DERIVED_COLOR_PATHS) patch[p] = null
    onSetMany(patch)
  }

  const groups = PANEL_GROUPS.filter((g) => g.section === section)

  return (
    <section
      ref={root}
      className={dock.tray}
      aria-label="Customize this page"
      onKeyDown={onKeyDown}
    >
      <DockTabs mode="customize" onMode={onMode} />
      <div className={styles.head}>
        <div className={styles.sections} role="group" aria-label="What to change">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={styles.section}
              aria-pressed={section === s.id}
              onClick={() => setSection(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className={styles.live}>
          Changes show on the page as you make them, and stay unsaved until you save.
        </p>
      </div>

      <div className={styles.body}>
        <div className={styles.groups}>
          {groups.map((g) => (
            <div key={g.title} className={styles.group} role="group" aria-label={g.title}>
              <h3 className={styles.groupTitle}>{g.title}</h3>
              {g.paths.map((path) => {
                const def = getTokenDef(path)
                if (!def) return null
                return (
                  <TokenControl
                    key={path}
                    def={def}
                    value={effective(path)}
                    customized={path in style.overrides}
                    onChange={(v) => onSet(path, v)}
                    onReset={() => onReset(path)}
                    swatches={def.spec.kind === 'color' ? swatches : undefined}
                    note={contrastNote(path, { ...colors, [path]: effective(path) })}
                  />
                )
              })}
              {section === 'page' && g.title === 'Margins' && (
                <div
                  className={controls.row}
                  data-customized={width !== DEFAULT_NOTE_LAYOUT.width ? 'true' : undefined}
                >
                  <label className={controls.label} htmlFor={widthId}>
                    Page width
                    {width !== DEFAULT_NOTE_LAYOUT.width && (
                      <span className={controls.dot} role="img" aria-label="changed by you" />
                    )}
                  </label>
                  <div className={controls.control}>
                    <input
                      id={widthId}
                      className={controls.range}
                      type="range"
                      min={PAGE_WIDTH.min}
                      max={PAGE_WIDTH.max}
                      step={PAGE_WIDTH.step}
                      value={width}
                      aria-valuetext={`${width}px`}
                      onChange={(e) => onWidth(parseInt(e.target.value, 10))}
                    />
                    <output className={controls.out} htmlFor={widthId}>
                      {width}px
                    </output>
                  </div>
                  {width !== DEFAULT_NOTE_LAYOUT.width ? (
                    <button
                      type="button"
                      className={controls.reset}
                      aria-label="Reset Page width"
                      title="Back to the standard width"
                      onClick={() => onWidth(DEFAULT_NOTE_LAYOUT.width)}
                    >
                      ↺
                    </button>
                  ) : (
                    <span className={controls.resetSlot} aria-hidden="true" />
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {section === 'colour' && (
          <div className={styles.borrow}>
            <label htmlFor={`${widthId}-borrow`}>Borrow a palette</label>
            <select
              id={`${widthId}-borrow`}
              value={borrow}
              onChange={(e) => setBorrow(e.target.value)}
            >
              {AESTHETICS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <Button size="sm" onClick={borrowPalette}>
              Use these colours
            </Button>
            <span className={styles.borrowNote}>
              Replaces the page, text, heading, accent, border and desk colours together.
            </span>
          </div>
        )}
      </div>

      <div className={styles.foot}>
        <div className={styles.footLeft}>
          <Button
            variant="ghost"
            size="sm"
            disabled={tweaks === 0}
            onClick={() => setConfirmAll(true)}
          >
            {tweaks === 0
              ? 'No tweaks to reset'
              : `Reset all ${tweaks === 1 ? 'tweak' : `${tweaks} tweaks`}`}
          </Button>
          <Button size="sm" onClick={() => setSavingPreset(true)}>
            Save as preset…
          </Button>
          <span className={styles.saved} role="status">
            {savedName ? `Saved “${savedName}” to My presets.` : ''}
          </span>
        </div>
        <Button variant="primary" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>

      {savingPreset && (
        <SavePresetDialog
          style={style}
          onClose={() => setSavingPreset(false)}
          onSaved={(theme) => {
            setSavingPreset(false)
            setSavedName(theme.name)
          }}
        />
      )}

      {confirmAll && (
        // Keys typed in the dialog belong to the dialog: Escape must not also close the dock.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <Dialog
            tag="Reset"
            tone="danger"
            title={`Reset all ${tweaks === 1 ? 'tweak' : `${tweaks} tweaks`}?`}
            onClose={() => setConfirmAll(false)}
            actions={
              <>
                <Button data-autofocus="" onClick={() => setConfirmAll(false)}>
                  Keep my tweaks
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setConfirmAll(false)
                    onClearAll()
                  }}
                >
                  Reset everything
                </Button>
              </>
            }
          >
            The page goes back to exactly how its aesthetic looks. Your text is not touched. Nothing
            is saved until you save.
          </Dialog>
        </div>
      )}
    </section>
  )
}
