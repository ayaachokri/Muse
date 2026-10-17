import type { CSSProperties, ReactNode } from 'react'
import { toCssVars } from '../../../themes/toCssVars'
import styles from './Lab.module.css'

type Line = { n: number; mark?: '+' | '-'; code: ReactNode }

const kw = (t: string) => <span className={styles.kw}>{t}</span>
const fn = (t: string) => <span className={styles.fn}>{t}</span>
const cm = (t: string) => <span className={styles.cm}>{t}</span>

const LINES: Line[] = [
  { n: 1, code: cm('// detect a cycle: O(V+E)') },
  {
    n: 2,
    code: (
      <>
        {kw('bool')} {fn('has_cycle')}(Graph *g) {'{'}
      </>
    )
  },
  {
    n: 3,
    code: (
      <>
        {'  '}
        {kw('for')} ({kw('int')} v = 0; v &lt; g-&gt;n; v++) {'{'}
      </>
    )
  },
  {
    n: 4,
    mark: '-',
    code: (
      <>
        {'    '}
        {kw('if')} ({fn('visit')}(g, v)) {kw('return true')};
      </>
    )
  },
  {
    n: 4,
    mark: '+',
    code: (
      <>
        {'    '}
        {kw('if')} ({fn('dfs')}(g, v)) {kw('return true')};
      </>
    )
  },
  { n: 5, code: '  }' },
  {
    n: 6,
    code: (
      <>
        {'  '}
        {kw('return false')};
      </>
    )
  },
  { n: 7, code: '}' }
]

export function Lab({ tokens }: { tokens: Record<string, string> }) {
  return (
    <div className={styles.root} style={toCssVars(tokens) as CSSProperties} aria-hidden="true">
      <div className={styles.page}>
        <h4 className={styles.title}>Operating Systems</h4>
        <p className={styles.sub}>// week 3 — concurrency</p>
        <p className={styles.lede}>
          Four conditions: <mark>mutual exclusion</mark>, hold &amp; wait, no preemption, circular
          wait.
        </p>

        <div className={styles.editor}>
          <div className={styles.tabs}>
            <span className={styles.dots}>
              <i />
              <i />
              <i />
            </span>
            <span className={`${styles.tab} ${styles.on}`}>deadlock.c</span>
            <span className={styles.tab}>notes.md</span>
          </div>
          <div className={styles.code}>
            {LINES.map((l, i) => (
              <div key={i} className={styles.line} data-mark={l.mark}>
                <span className={styles.no}>{l.n}</span>
                <span className={styles.mk}>{l.mark ?? ''}</span>
                <span className={styles.src}>{l.code}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.term}>
          <p>
            <b>$</b> gcc -o dl deadlock.c &amp;&amp; ./dl
          </p>
          <p className={styles.out}>cycle found: P1 → P2 → P1</p>
          <p>
            <b>$</b> <span className={styles.caret} />
          </p>
        </div>
        <div className={styles.sticky}>TODO: review paging</div>
      </div>
    </div>
  )
}
