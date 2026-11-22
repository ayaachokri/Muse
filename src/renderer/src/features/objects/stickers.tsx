import type { ReactElement } from 'react'

/**
 * MUSE's starter stickers: twelve small original drawings. They are painted with four colours the
 * page supplies (--st-a/b/c and the ink), so the same sun is warm gold on one aesthetic and
 * chalky on another. Each is drawn on a 100 × 100 grid with a round ink line.
 */
const A = 'var(--st-a, #ffd35a)'
const B = 'var(--st-b, #7fcdbb)'
const C = 'var(--st-c, #e8654f)'
const INK = 'var(--st-ink, #25222a)'
const line = {
  stroke: INK,
  strokeWidth: 3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const

const rays = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  const x = (r: number) => (50 + r * Math.cos(a)).toFixed(1)
  const y = (r: number) => (50 + r * Math.sin(a)).toFixed(1)
  return `M${x(30)} ${y(30)}L${x(42)} ${y(42)}`
}).join('')

const petals = Array.from({ length: 5 }, (_, i) => {
  const a = (i * 2 * Math.PI) / 5 - Math.PI / 2
  return { cx: +(50 + 20 * Math.cos(a)).toFixed(1), cy: +(50 + 20 * Math.sin(a)).toFixed(1) }
})

export interface Sticker {
  id: string
  label: string
  art: ReactElement
}

export const STICKERS: readonly Sticker[] = [
  {
    id: 'sun',
    label: 'Sun',
    art: (
      <g {...line}>
        <path d={rays} fill="none" />
        <circle cx="50" cy="50" r="20" fill={A} />
      </g>
    )
  },
  {
    id: 'moon',
    label: 'Moon',
    art: (
      <g {...line}>
        <path d="M62 12A40 40 0 1 0 88 64A32 32 0 1 1 62 12Z" fill={B} />
        <circle cx="74" cy="26" r="3" fill={A} />
        <circle cx="84" cy="40" r="2" fill={A} />
      </g>
    )
  },
  {
    id: 'cloud',
    label: 'Cloud',
    art: <path {...line} fill={B} d="M26 72a15 15 0 0 1 2-30a21 21 0 0 1 40-4a17 17 0 0 1 4 34Z" />
  },
  {
    id: 'flower',
    label: 'Flower',
    art: (
      <g {...line}>
        {petals.map((p, i) => (
          <circle key={i} cx={p.cx} cy={p.cy} r="14" fill={C} />
        ))}
        <circle cx="50" cy="50" r="11" fill={A} />
      </g>
    )
  },
  {
    id: 'leaf',
    label: 'Leaf',
    art: (
      <g {...line}>
        <path d="M18 80C16 42 44 16 84 18C86 58 60 84 18 80Z" fill={B} />
        <path d="M18 80L62 38" fill="none" />
      </g>
    )
  },
  {
    id: 'heart',
    label: 'Heart',
    art: (
      <path
        {...line}
        fill={C}
        d="M50 84C14 60 10 34 27 23C40 15 49 24 50 33C51 24 60 15 73 23C90 34 86 60 50 84Z"
      />
    )
  },
  {
    id: 'star',
    label: 'Star',
    art: (
      <polygon
        {...line}
        fill={A}
        points="50,9 61,37 91,38 67,57 76,87 50,69 24,87 33,57 9,38 39,37"
      />
    )
  },
  {
    id: 'coffee',
    label: 'Coffee',
    art: (
      <g {...line}>
        <path d="M38 30C33 24 43 20 38 13M52 30C47 24 57 20 52 13" fill="none" />
        <path d="M22 40H70V62A18 18 0 0 1 52 80H40A18 18 0 0 1 22 62Z" fill={B} />
        <path d="M70 46H78A9 9 0 0 1 78 64H70" fill="none" />
        <path d="M16 86H76" fill="none" />
      </g>
    )
  },
  {
    id: 'book',
    label: 'Book',
    art: (
      <g {...line}>
        <rect x="20" y="16" width="60" height="68" rx="3" fill={C} />
        <rect x="27" y="22" width="47" height="56" fill={A} />
        <path d="M34 36H66M34 46H66M34 56H56" fill="none" />
      </g>
    )
  },
  {
    id: 'pencil',
    label: 'Pencil',
    art: (
      <g {...line}>
        <polygon points="24,64 64,24 77,37 37,77" fill={A} />
        <polygon points="24,64 37,77 17,84" fill={B} />
        <polygon points="64,24 71,17 84,30 77,37" fill={C} />
      </g>
    )
  },
  {
    id: 'paperclip',
    label: 'Paper clip',
    art: (
      <path
        {...line}
        strokeWidth="5"
        fill="none"
        d="M64 28L38 56A10 10 0 0 0 52 70L76 44A16 16 0 0 0 53 22L28 50A22 22 0 0 0 58 82"
      />
    )
  },
  {
    id: 'envelope',
    label: 'Envelope',
    art: (
      <g {...line}>
        <rect x="13" y="26" width="74" height="50" rx="3" fill={A} />
        <path d="M13 29L50 55L87 29" fill="none" />
      </g>
    )
  }
]

const BY_ID = new Map(STICKERS.map((s) => [s.id, s]))

export const hasSticker = (id: string): boolean => BY_ID.has(id)

/** One sticker, drawn to fill whatever box it is put in. */
export function StickerArt({ id }: { id: string }): ReactElement | null {
  const sticker = BY_ID.get(id)
  if (!sticker) return null
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {sticker.art}
    </svg>
  )
}
