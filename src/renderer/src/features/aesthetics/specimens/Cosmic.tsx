import type { CSSProperties } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Cosmic.module.css'

/** Star positions on the chart (viewBox 0 0 200 200). Star N corresponds to list item N. */
const STARS: [number, number, number][] = [
  [54, 74, 3.2],
  [82, 92, 2.4],
  [104, 86, 3.6],
  [128, 96, 2.6],
  [150, 72, 3]
]
const LINES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4]
]
const ITEMS = [
  'Orion rises after ten',
  'Perseids peak in August',
  'Andromeda, naked-eye',
  'Sirius follows the belt',
  'Clear skies Friday'
]

export function Cosmic({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <svg className={styles.chart} viewBox="0 0 200 200" fill="none" stroke="currentColor">
          <circle cx="100" cy="100" r="97" strokeWidth="0.8" />
          <circle cx="100" cy="100" r="84" strokeWidth="0.4" strokeDasharray="1.5 2.5" />
          <circle cx="100" cy="100" r="62" strokeWidth="0.4" />
          <circle cx="100" cy="100" r="34" strokeWidth="0.4" strokeDasharray="1 3" />
          <g strokeWidth="0.35" opacity="0.7">
            <line x1="100" y1="3" x2="100" y2="197" />
            <line x1="3" y1="100" x2="197" y2="100" />
          </g>
          <ellipse
            cx="100"
            cy="100"
            rx="97"
            ry="36"
            transform="rotate(-22 100 100)"
            strokeWidth="0.5"
            strokeDasharray="4 3"
          />
          <g>
            <line x1="100.00" y1="4.00" x2="100.00" y2="10.00" strokeWidth="0.9" />
            <line x1="108.37" y1="4.37" x2="108.11" y2="7.35" strokeWidth="0.5" />
            <line x1="116.67" y1="5.46" x2="116.15" y2="8.41" strokeWidth="0.5" />
            <line x1="124.85" y1="7.27" x2="124.07" y2="10.17" strokeWidth="0.5" />
            <line x1="132.83" y1="9.79" x2="131.81" y2="12.61" strokeWidth="0.5" />
            <line x1="140.57" y1="12.99" x2="139.30" y2="15.71" strokeWidth="0.5" />
            <line x1="148.00" y1="16.86" x2="145.00" y2="22.06" strokeWidth="0.9" />
            <line x1="155.06" y1="21.36" x2="153.34" y2="23.82" strokeWidth="0.5" />
            <line x1="161.71" y1="26.46" x2="159.78" y2="28.76" strokeWidth="0.5" />
            <line x1="167.88" y1="32.12" x2="165.76" y2="34.24" strokeWidth="0.5" />
            <line x1="173.54" y1="38.29" x2="171.24" y2="40.22" strokeWidth="0.5" />
            <line x1="178.64" y1="44.94" x2="176.18" y2="46.66" strokeWidth="0.5" />
            <line x1="183.14" y1="52.00" x2="177.94" y2="55.00" strokeWidth="0.9" />
            <line x1="187.01" y1="59.43" x2="184.29" y2="60.70" strokeWidth="0.5" />
            <line x1="190.21" y1="67.17" x2="187.39" y2="68.19" strokeWidth="0.5" />
            <line x1="192.73" y1="75.15" x2="189.83" y2="75.93" strokeWidth="0.5" />
            <line x1="194.54" y1="83.33" x2="191.59" y2="83.85" strokeWidth="0.5" />
            <line x1="195.63" y1="91.63" x2="192.65" y2="91.89" strokeWidth="0.5" />
            <line x1="196.00" y1="100.00" x2="190.00" y2="100.00" strokeWidth="0.9" />
            <line x1="195.63" y1="108.37" x2="192.65" y2="108.11" strokeWidth="0.5" />
            <line x1="194.54" y1="116.67" x2="191.59" y2="116.15" strokeWidth="0.5" />
            <line x1="192.73" y1="124.85" x2="189.83" y2="124.07" strokeWidth="0.5" />
            <line x1="190.21" y1="132.83" x2="187.39" y2="131.81" strokeWidth="0.5" />
            <line x1="187.01" y1="140.57" x2="184.29" y2="139.30" strokeWidth="0.5" />
            <line x1="183.14" y1="148.00" x2="177.94" y2="145.00" strokeWidth="0.9" />
            <line x1="178.64" y1="155.06" x2="176.18" y2="153.34" strokeWidth="0.5" />
            <line x1="173.54" y1="161.71" x2="171.24" y2="159.78" strokeWidth="0.5" />
            <line x1="167.88" y1="167.88" x2="165.76" y2="165.76" strokeWidth="0.5" />
            <line x1="161.71" y1="173.54" x2="159.78" y2="171.24" strokeWidth="0.5" />
            <line x1="155.06" y1="178.64" x2="153.34" y2="176.18" strokeWidth="0.5" />
            <line x1="148.00" y1="183.14" x2="145.00" y2="177.94" strokeWidth="0.9" />
            <line x1="140.57" y1="187.01" x2="139.30" y2="184.29" strokeWidth="0.5" />
            <line x1="132.83" y1="190.21" x2="131.81" y2="187.39" strokeWidth="0.5" />
            <line x1="124.85" y1="192.73" x2="124.07" y2="189.83" strokeWidth="0.5" />
            <line x1="116.67" y1="194.54" x2="116.15" y2="191.59" strokeWidth="0.5" />
            <line x1="108.37" y1="195.63" x2="108.11" y2="192.65" strokeWidth="0.5" />
            <line x1="100.00" y1="196.00" x2="100.00" y2="190.00" strokeWidth="0.9" />
            <line x1="91.63" y1="195.63" x2="91.89" y2="192.65" strokeWidth="0.5" />
            <line x1="83.33" y1="194.54" x2="83.85" y2="191.59" strokeWidth="0.5" />
            <line x1="75.15" y1="192.73" x2="75.93" y2="189.83" strokeWidth="0.5" />
            <line x1="67.17" y1="190.21" x2="68.19" y2="187.39" strokeWidth="0.5" />
            <line x1="59.43" y1="187.01" x2="60.70" y2="184.29" strokeWidth="0.5" />
            <line x1="52.00" y1="183.14" x2="55.00" y2="177.94" strokeWidth="0.9" />
            <line x1="44.94" y1="178.64" x2="46.66" y2="176.18" strokeWidth="0.5" />
            <line x1="38.29" y1="173.54" x2="40.22" y2="171.24" strokeWidth="0.5" />
            <line x1="32.12" y1="167.88" x2="34.24" y2="165.76" strokeWidth="0.5" />
            <line x1="26.46" y1="161.71" x2="28.76" y2="159.78" strokeWidth="0.5" />
            <line x1="21.36" y1="155.06" x2="23.82" y2="153.34" strokeWidth="0.5" />
            <line x1="16.86" y1="148.00" x2="22.06" y2="145.00" strokeWidth="0.9" />
            <line x1="12.99" y1="140.57" x2="15.71" y2="139.30" strokeWidth="0.5" />
            <line x1="9.79" y1="132.83" x2="12.61" y2="131.81" strokeWidth="0.5" />
            <line x1="7.27" y1="124.85" x2="10.17" y2="124.07" strokeWidth="0.5" />
            <line x1="5.46" y1="116.67" x2="8.41" y2="116.15" strokeWidth="0.5" />
            <line x1="4.37" y1="108.37" x2="7.35" y2="108.11" strokeWidth="0.5" />
            <line x1="4.00" y1="100.00" x2="10.00" y2="100.00" strokeWidth="0.9" />
            <line x1="4.37" y1="91.63" x2="7.35" y2="91.89" strokeWidth="0.5" />
            <line x1="5.46" y1="83.33" x2="8.41" y2="83.85" strokeWidth="0.5" />
            <line x1="7.27" y1="75.15" x2="10.17" y2="75.93" strokeWidth="0.5" />
            <line x1="9.79" y1="67.17" x2="12.61" y2="68.19" strokeWidth="0.5" />
            <line x1="12.99" y1="59.43" x2="15.71" y2="60.70" strokeWidth="0.5" />
            <line x1="16.86" y1="52.00" x2="22.06" y2="55.00" strokeWidth="0.9" />
            <line x1="21.36" y1="44.94" x2="23.82" y2="46.66" strokeWidth="0.5" />
            <line x1="26.46" y1="38.29" x2="28.76" y2="40.22" strokeWidth="0.5" />
            <line x1="32.12" y1="32.12" x2="34.24" y2="34.24" strokeWidth="0.5" />
            <line x1="38.29" y1="26.46" x2="40.22" y2="28.76" strokeWidth="0.5" />
            <line x1="44.94" y1="21.36" x2="46.66" y2="23.82" strokeWidth="0.5" />
            <line x1="52.00" y1="16.86" x2="55.00" y2="22.06" strokeWidth="0.9" />
            <line x1="59.43" y1="12.99" x2="60.70" y2="15.71" strokeWidth="0.5" />
            <line x1="67.17" y1="9.79" x2="68.19" y2="12.61" strokeWidth="0.5" />
            <line x1="75.15" y1="7.27" x2="75.93" y2="10.17" strokeWidth="0.5" />
            <line x1="83.33" y1="5.46" x2="83.85" y2="8.41" strokeWidth="0.5" />
            <line x1="91.63" y1="4.37" x2="91.89" y2="7.35" strokeWidth="0.5" />
          </g>
          <g className={styles.linework} strokeWidth="0.7">
            {LINES.map(([a, b]) => (
              <line
                key={`${a}-${b}`}
                x1={STARS[a]?.[0]}
                y1={STARS[a]?.[1]}
                x2={STARS[b]?.[0]}
                y2={STARS[b]?.[1]}
              />
            ))}
          </g>
          <g stroke="none">
            {STARS.map(([x, y, r], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r={r * 2.4} className={styles.halo} />
                <circle cx={x} cy={y} r={r * 0.62} className={styles.star} />
                <text x={x + 5} y={y - 5} className={styles.starNo}>
                  {String(i + 1).padStart(2, '0')}
                </text>
              </g>
            ))}
          </g>
          <text x="100" y="12.5" className={styles.cardinal} stroke="none" textAnchor="middle">
            N
          </text>
          <text x="193" y="102" className={styles.cardinal} stroke="none" textAnchor="end">
            E
          </text>
        </svg>

        <span className={styles.sheet}>SHEET 14 / 52</span>
        <span className={styles.coords}>RA 05h 35m · DEC −05° 23′</span>

        <h4 className={styles.title}>Notes on the Night Sky</h4>
        <p className={styles.fig}>FIG. 3 — NORTHERN SKY</p>
        <p className={styles.lede}>
          The belt of Orion points toward <mark>Sirius</mark>, brightest star of the winter sky.
        </p>

        <ol className={styles.list}>
          {ITEMS.slice(0, 3).map((item, i) => (
            <li key={item}>
              <span className={styles.no}>{String(i + 1).padStart(2, '0')}</span>
              {item}
            </li>
          ))}
        </ol>

        <div className={styles.sticky}>Clear skies Friday — bring the blanket</div>
        <span className={styles.folio}>— 14 —</span>
      </div>
    </div>
  )
}
