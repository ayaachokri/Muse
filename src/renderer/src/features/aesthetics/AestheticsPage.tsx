import { useMemo, useState, type CSSProperties } from 'react'
import type { TokenMap } from '@shared/model/tokens'
import { PageHeader } from '../../design-system'
import { usePresets } from '../presets/PresetsProvider'
import { bestTextColor } from '../../themes/contrast'
import { resolveTokens } from '../../themes/resolve'
import { toCssVars } from '../../themes/toCssVars'
import { AESTHETICS, PLANNED_AESTHETIC_COUNT } from '../../themes/presets'
import { MaterialsPanel } from './MaterialsPanel'
import { MixPanel } from './MixPanel'
import { Shelf, panelId, tabId } from './Shelf'
import { Specimen } from './Specimen'
import { StartPage } from './StartPage'
import styles from './Studio.module.css'

export function AestheticsPage() {
  const [selectedId, setSelectedId] = useState<string>(AESTHETICS[0]?.id ?? '')
  const { favoriteIds } = usePresets()
  // The user's tweaks live OUTSIDE the aesthetic, so switching aesthetics keeps them.
  const [overrides, setOverrides] = useState<TokenMap>({})

  const index = Math.max(
    0,
    AESTHETICS.findIndex((a) => a.id === selectedId)
  )
  const aesthetic = AESTHETICS[index]
  const base = useMemo(() => (aesthetic ? resolveTokens(aesthetic.tokens) : {}), [aesthetic])
  const tokens = useMemo(
    () => (aesthetic ? resolveTokens(aesthetic.tokens, overrides) : {}),
    [aesthetic, overrides]
  )
  if (!aesthetic) return null

  return (
    <>
      <PageHeader
        eyebrow="Gallery"
        title="The shelf"
        description="Pull a notebook off the shelf to see its world. Then change what you like — presets are only a starting point."
        actions={<StartPage aesthetic={aesthetic} overrides={overrides} />}
      />

      <Shelf
        items={AESTHETICS}
        selectedId={aesthetic.id}
        plannedCount={PLANNED_AESTHETIC_COUNT}
        onSelect={setSelectedId}
        favorites={favoriteIds}
      />

      <div
        className={styles.studio}
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(aesthetic.id)}
      >
        <div
          className={styles.stage}
          style={
            {
              ...toCssVars(tokens),
              '--stage-ink': bestTextColor(
                tokens['color.desk-bg'] ?? '#e7e2d8',
                '#2b2622',
                '#e8e2d4'
              )
            } as CSSProperties
          }
        >
          <div className={styles.paper}>
            <Specimen aesthetic={aesthetic} tokens={tokens} />
          </div>
          <p className={styles.caption}>
            Specimen · {aesthetic.name} · the illustrations are for preview; a real page gets this
            aesthetic’s fonts, colours, pattern, frame and bullets
          </p>
        </div>

        <div className={styles.side}>
          <MaterialsPanel
            aesthetic={aesthetic}
            index={index}
            planned={PLANNED_AESTHETIC_COUNT}
            tokens={tokens}
          />
          <MixPanel
            aesthetic={aesthetic}
            baseTokens={base}
            tokens={tokens}
            overrides={overrides}
            onChange={setOverrides}
          />
        </div>
      </div>
    </>
  )
}
