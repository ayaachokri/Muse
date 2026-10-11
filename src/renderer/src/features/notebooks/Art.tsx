/** Original illustrations for empty states. */
export function NotebookArt() {
  return (
    <svg width="150" height="150" viewBox="0 0 150 150" fill="none" aria-hidden="true">
      <rect
        x="30"
        y="18"
        width="94"
        height="118"
        rx="8"
        fill="#c23b14"
        opacity="0.14"
        transform="rotate(7 77 77)"
      />
      <rect
        x="28"
        y="14"
        width="94"
        height="118"
        rx="8"
        fill="#2f6f73"
        transform="rotate(-5 75 73)"
      />
      <g transform="rotate(-5 75 73)">
        <rect x="28" y="14" width="14" height="118" rx="6" fill="#1f5559" />
        {[28, 48, 68, 88, 108].map((y) => (
          <circle key={y} cx="35" cy={y} r="3.2" fill="#f6f1e7" />
        ))}
        <rect x="54" y="38" width="56" height="34" rx="4" fill="#fbf8f2" />
        <path d="M62 50h40M62 58h28" stroke="#c9bfa9" strokeWidth="3" strokeLinecap="round" />
        <path d="M100 100l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#ffc914" />
      </g>
    </svg>
  )
}

export function HeartArt() {
  return (
    <svg width="150" height="150" viewBox="0 0 150 150" fill="none" aria-hidden="true">
      <path
        d="M75 128C28 95 18 62 38 44c13-12 30-6 37 8 7-14 24-20 37-8 20 18 10 51-37 84z"
        fill="#c23b14"
        opacity="0.16"
        transform="translate(6 6)"
      />
      <path
        d="M75 128C28 95 18 62 38 44c13-12 30-6 37 8 7-14 24-20 37-8 20 18 10 51-37 84z"
        fill="#c23b14"
      />
      <path
        d="M44 56c4-7 12-8 17-3"
        stroke="#fff"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path d="M118 28l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffc914" />
      <path d="M26 100l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#2f6f73" />
    </svg>
  )
}
