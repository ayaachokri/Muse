import {
  ArrowRight,
  Check,
  CircleDashed,
  CircleDot,
  Feather,
  Layers,
  ShieldCheck
} from 'lucide-react'
import { ButtonLink, Card } from '../../design-system'
import { MiniPage } from '../aesthetics/MiniPage'
import { AESTHETICS, PLANNED_AESTHETIC_COUNT, getAesthetic } from '../../themes/presets'
import styles from './HomePage.module.css'

function greeting(date: Date): string {
  const h = date.getHours()
  if (h < 5) return 'Still up'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

const PRINCIPLES = [
  {
    icon: Feather,
    title: 'Presets inspire',
    text: 'Start from pixel art, Japanese stationery, dark academia and more — each a complete look for a page.'
  },
  {
    icon: Layers,
    title: 'You decide',
    text: 'Every font, color, margin and sticker stays adjustable. A preset never locks you in.'
  },
  {
    icon: ShieldCheck,
    title: 'Yours, offline',
    text: 'Everything is stored on this computer, with no account and no cloud.'
  }
]

const STEPS = [
  { state: 'done', title: 'Secure foundation', meta: 'Desktop app, local database' },
  { state: 'done', title: 'Design system & shell', meta: 'You are looking at it' },
  { state: 'next', title: 'Notebooks & notes', meta: 'Phase 3 · next up' },
  { state: 'later', title: 'Rich-text editor', meta: 'Phases 4–5' },
  { state: 'later', title: 'Aesthetic engine', meta: 'Phases 6–7' },
  { state: 'later', title: 'Stickers & free layout', meta: 'Phase 8' }
] as const

export function HomePage() {
  const now = new Date()
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(now)

  return (
    <>
      <p className={styles.date}>{date}</p>
      <h1 className={styles.greeting}>
        {greeting(now)} — <em>what will you create?</em>
      </h1>
      <p className={styles.lead}>
        MUSE is a notebook where every page can have its own personality. The writing tools are on
        their way; the look is already taking shape.
      </p>

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>Aesthetic gallery</p>
          <h2 id="hero-title" className={styles.heroTitle}>
            {AESTHETICS.length} worlds on the shelf
          </h2>
          <p className={styles.heroCopy}>
            Night skies, scrapbooks, ocean tides, pressed ferns, library cards and more —{' '}
            {PLANNED_AESTHETIC_COUNT - AESTHETICS.length} more are on the way. Pull one off the
            shelf and make it yours.
          </p>
          <ButtonLink to="/aesthetics" variant="primary">
            Open the shelf <ArrowRight size={16} aria-hidden="true" />
          </ButtonLink>
          <p className={styles.heroNote}>
            <CircleDashed size={14} aria-hidden="true" /> Preview only — applying them comes with
            the editor.
          </p>
        </div>
        <div className={styles.fan} aria-hidden="true">
          <div>
            <MiniPage aesthetic={getAesthetic('pixel-retro')} />
          </div>
          <div>
            <MiniPage aesthetic={getAesthetic('japanese-inspired')} />
          </div>
          <div>
            <MiniPage aesthetic={getAesthetic('dark-academia')} />
          </div>
        </div>
      </section>

      <h2 className={styles.sectionTitle}>How MUSE will feel</h2>
      <div className={styles.principles}>
        {PRINCIPLES.map(({ icon: Icon, title, text }) => (
          <Card key={title} className={styles.principle}>
            <span className={styles.icon}>
              <Icon size={22} aria-hidden="true" />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </Card>
        ))}
      </div>

      <h2 className={styles.sectionTitle}>Where we are</h2>
      <div className={styles.status}>
        {STEPS.map((s) => (
          <div key={s.title} className={`${styles.step} ${styles[s.state]}`}>
            {s.state === 'done' ? (
              <Check size={18} aria-label="Done" />
            ) : s.state === 'next' ? (
              <CircleDot size={18} aria-label="Next" />
            ) : (
              <CircleDashed size={18} aria-label="Planned" />
            )}
            <div>
              <p className={styles.stepTitle}>{s.title}</p>
              <p className={styles.stepMeta}>{s.meta}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
