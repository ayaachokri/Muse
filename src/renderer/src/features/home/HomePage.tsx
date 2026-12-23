import { ArrowRight } from 'lucide-react'
import { ButtonLink } from '../../design-system'
import { resolveTokens } from '../../themes/resolve'
import { toCssVars } from '../../themes/toCssVars'
import { AESTHETICS, PLANNED_AESTHETIC_COUNT } from '../../themes/presets'
import { Specimen } from '../aesthetics/Specimen'
import styles from './HomePage.module.css'

function greeting(date: Date): string {
  const h = date.getHours()
  if (h < 5) return 'Still up'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

/** Same world all day, a different one tomorrow. */
function dayOfYear(d: Date): number {
  return Math.floor(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) /
      86_400_000
  )
}

export function HomePage() {
  const now = new Date()
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(now)
  const world = AESTHETICS[dayOfYear(now) % AESTHETICS.length]
  const tokens = world ? resolveTokens(world.tokens) : {}

  return (
    <>
      <p className={styles.date}>{date}</p>
      <h1 className={styles.greeting}>
        {greeting(now)} — <em>what will you create?</em>
      </h1>
      <p className={styles.lead}>
        MUSE is a notebook where every page can have its own personality, with {PLANNED_AESTHETIC_COUNT}{' '}
        worlds to write in.
      </p>

      {world && (
        <section className={styles.today} aria-labelledby="today-title">
          <div className={styles.todayText}>
            <p className={styles.kicker}>World of the day</p>
            <h2 id="today-title" className={styles.worldName}>
              {world.name}
            </h2>
            <p className={styles.worldTag}>{world.tagline}</p>
            <ul className={styles.made}>
              {world.materials.slice(0, 3).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <ButtonLink to="/aesthetics" variant="primary">
              Open the shelf <ArrowRight size={16} aria-hidden="true" />
            </ButtonLink>
          </div>
          <div className={styles.stage} style={toCssVars(tokens) as React.CSSProperties}>
            <div className={styles.paper}>
              <Specimen aesthetic={world} tokens={tokens} />
            </div>
          </div>
        </section>
      )}

      <h2 className={styles.sectionTitle}>How MUSE feels</h2>
      <div className={styles.objects}>
        <article className={styles.indexCard}>
          <h3>Presets inspire</h3>
          <p>
            Start from a night sky, a scrapbook, a library card or a game screen — each one a
            complete world for a page.
          </p>
        </article>
        <article className={styles.sticky}>
          <h3>You decide</h3>
          <p>
            Every font, colour, margin and sticker stays adjustable. A preset never locks you in.
          </p>
        </article>
        <article className={styles.tag}>
          <span className={styles.hole} aria-hidden="true" />
          <h3>Yours, offline</h3>
          <p>Everything lives on this computer. No account, no cloud.</p>
        </article>
      </div>

    </>
  )
}
