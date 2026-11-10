import type { CSSProperties } from 'react'
import { Badge } from '../../design-system'
import { FavoriteToggle } from '../presets/FavoriteToggle'
import { TOKEN_CATALOG } from '../../themes/catalog'
import { firstFamily } from '../../themes/toCssVars'
import type { AestheticPreset } from '../../themes/types'
import styles from './Studio.module.css'

const labelOf = (path: string) => TOKEN_CATALOG.find((t) => t.path === path)?.label ?? path

export function MaterialsPanel({
  aesthetic,
  index,
  planned,
  tokens
}: {
  aesthetic: AestheticPreset
  index: number
  planned: number
  tokens: Record<string, string>
}) {
  const h1 = tokens['font.h1.family'] ?? ''
  const body = tokens['font.body.family'] ?? ''
  return (
    <section className={styles.panel} aria-labelledby="materials-title">
      <p className={styles.kicker}>
        No. {String(index + 1).padStart(2, '0')} / {planned}
      </p>
      <div className={styles.titleRow}>
        <h2 id="materials-title" className={styles.name}>
          {aesthetic.name}
        </h2>
        <FavoriteToggle themeId={aesthetic.id} name={aesthetic.name} />
        <Badge tone={aesthetic.status === 'art-directed' ? 'success' : 'warning'}>
          {aesthetic.status === 'art-directed' ? 'Art-directed' : 'Draft preview'}
        </Badge>
      </div>
      <p className={styles.tagline}>{aesthetic.tagline}</p>

      <h3 className={styles.sub}>Palette</h3>
      <ul className={styles.chips}>
        {aesthetic.paletteTokens.map((path) => (
          <li key={path} className={styles.chip}>
            <span className={styles.chipColor} style={{ background: tokens[path] }} />
            <span className={styles.chipLabel}>{labelOf(path)}</span>
            <span className={styles.chipHex}>{tokens[path]}</span>
          </li>
        ))}
      </ul>

      <h3 className={styles.sub}>Type</h3>
      <div className={styles.type}>
        <span className={styles.aa} style={{ fontFamily: h1 } as CSSProperties}>
          Aa
        </span>
        <span className={styles.typeNames}>
          <span>
            <b>Headings</b> {firstFamily(h1)}
          </span>
          <span>
            <b>Body</b> {firstFamily(body)}
          </span>
        </span>
      </div>

      {aesthetic.notice && <p className={styles.notice}>{aesthetic.notice}</p>}

      <h3 className={styles.sub}>Made of</h3>
      <ul className={styles.made}>
        {aesthetic.materials.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </section>
  )
}
