import type { StickerName } from '../../themes/types'

/** Original, CSS/SVG-drawn stickers. Colors come from the page's --muse-* variables. */

const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']

function PixelHeart() {
  return (
    <svg viewBox="-1 -1 9 8" shapeRendering="crispEdges" aria-hidden="true">
      {HEART.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === 'X' ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill="var(--muse-color-accent-2)"
            />
          ) : null
        )
      )}
      <rect x="1" y="1" width="1" height="1" fill="#fff" opacity="0.85" />
      <path d="M0 6h7v1H0z" fill="none" />
    </svg>
  )
}

function Sakura() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g transform="translate(50 50)">
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-21"
            rx="13"
            ry="21"
            fill="var(--muse-color-accent-2)"
            stroke="#fff"
            strokeWidth="1.5"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle r="7" fill="var(--muse-color-accent)" />
        {[0, 72, 144, 216, 288].map((deg) => (
          <circle key={deg} r="1.6" cy="-13" fill="#fff" transform={`rotate(${deg + 36})`} />
        ))}
      </g>
    </svg>
  )
}

function Sparkle() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M50 4C54 36 64 46 96 50C64 54 54 64 50 96C46 64 36 54 4 50C36 46 46 36 50 4Z"
        fill="var(--muse-color-accent-2)"
      />
      <path
        d="M78 8C79 17 82 20 91 21C82 22 79 25 78 34C77 25 74 22 65 21C74 20 77 17 78 8Z"
        fill="var(--muse-color-accent)"
      />
      <circle cx="20" cy="82" r="5" fill="var(--muse-color-accent)" />
    </svg>
  )
}

function WaxSeal() {
  const points = Array.from({ length: 28 }, (_, i) => {
    const r = i % 2 === 0 ? 47 : 42
    const a = (i / 28) * Math.PI * 2
    return `${50 + r * Math.sin(a)},${50 - r * Math.cos(a)}`
  }).join(' ')
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={points} fill="var(--muse-color-accent)" />
      <circle
        cx="50"
        cy="50"
        r="31"
        fill="none"
        stroke="var(--muse-color-accent-2)"
        strokeWidth="2.4"
      />
      <text
        x="50"
        y="63"
        textAnchor="middle"
        fontFamily="'Cormorant Garamond', Georgia, serif"
        fontWeight="700"
        fontSize="40"
        fill="var(--muse-color-accent-2)"
      >
        M
      </text>
    </svg>
  )
}

function Vinyl() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47" fill="#1d1b22" />
      {[40, 34, 28, 22].map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#fff" strokeOpacity="0.13" />
      ))}
      <path
        d="M20 30A36 36 0 0 1 44 15"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.4"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="15" fill="var(--muse-color-heading)" />
      <circle
        cx="50"
        cy="50"
        r="10"
        fill="none"
        stroke="var(--muse-color-accent-2)"
        strokeWidth="1.4"
      />
      <circle cx="50" cy="50" r="2.6" fill="var(--muse-color-page-bg)" />
    </svg>
  )
}

function Prompt() {
  return (
    <svg viewBox="0 0 100 70" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="96"
        height="66"
        rx="10"
        fill="#161B22"
        stroke="var(--muse-color-accent)"
        strokeWidth="3"
      />
      <circle cx="14" cy="14" r="3" fill="var(--muse-color-accent-2)" />
      <circle cx="24" cy="14" r="3" fill="var(--muse-color-heading)" />
      <text
        x="12"
        y="53"
        fontFamily="'JetBrains Mono', Consolas, monospace"
        fontWeight="700"
        fontSize="28"
        fill="var(--muse-color-accent)"
      >
        &gt;_
      </text>
    </svg>
  )
}

const MAP: Record<StickerName, () => React.JSX.Element> = {
  'pixel-heart': PixelHeart,
  sakura: Sakura,
  sparkle: Sparkle,
  'wax-seal': WaxSeal,
  vinyl: Vinyl,
  prompt: Prompt
}

export function Sticker({ name }: { name: StickerName }) {
  const Component = MAP[name]
  return <Component />
}
