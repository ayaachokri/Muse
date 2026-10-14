import type { CSSProperties } from 'react'
import { resolveTokens } from '../../themes/resolve'
import { toCssVars } from '../../themes/toCssVars'
import type { AestheticPreset } from '../../themes/types'
import { Sticker } from './Stickers'
import styles from './MiniPage.module.css'

/**
 * The generic miniature page: used for the Home fan and for aesthetics that are still "draft".
 * Everything visual comes from tokens, so user overrides re-skin it too. This is a PREVIEW.
 */
export function MiniPage({
  aesthetic,
  tokens
}: {
  aesthetic: AestheticPreset
  /** Fully resolved tokens (preset + overrides). Defaults to the preset alone. */
  tokens?: Record<string, string>
}) {
  const t = tokens ?? resolveTokens(aesthetic.tokens)
  const { sample } = aesthetic
  return (
    <div className={styles.root} aria-hidden="true">
      <div
        className={styles.page}
        style={toCssVars(t) as CSSProperties}
        data-pattern={t['page.pattern']}
        data-frame={t['decor.frame']}
      >
        <h4 className={styles.title}>{sample.title}</h4>
        {sample.subtitle && <p className={styles.subtitle}>{sample.subtitle}</p>}
        <div className={styles.divider} data-divider={t['decor.divider']}>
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
