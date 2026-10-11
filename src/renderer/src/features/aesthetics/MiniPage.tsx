import type { CSSProperties } from 'react'
import { toCssVars } from '../../themes/toCssVars'
import type { AestheticPreview } from './presets'
import { Sticker } from './Stickers'
import styles from './MiniPage.module.css'

/**
 * A miniature page for the gallery. Everything visual comes from the preview's token data;
 * the same component renders all six aesthetics. This is a PREVIEW, not an editor.
 */
export function MiniPage({ aesthetic }: { aesthetic: AestheticPreview }) {
  const { tokens, sample } = aesthetic
  return (
    <div className={styles.root} aria-hidden="true">
      <div
        className={styles.page}
        style={toCssVars(tokens) as CSSProperties}
        data-pattern={tokens['page.pattern']}
        data-frame={tokens['decor.frame']}
      >
        <h4 className={styles.title}>{sample.title}</h4>
        {sample.subtitle && <p className={styles.subtitle}>{sample.subtitle}</p>}
        <div className={styles.divider} data-divider={tokens['decor.divider']}>
          <span>✦</span>
        </div>
        <ul className={styles.list}>
          {sample.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {sample.code && (
          <pre className={styles.code}>
            {sample.code.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </pre>
        )}
        <div className={styles.sticker}>
          <Sticker name={aesthetic.sticker} />
        </div>
        <div className={styles.sticky}>{sample.sticky}</div>
      </div>
    </div>
  )
}
