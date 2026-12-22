import type { SVGProps } from 'react'

/**
 * Hand-drawn 20×20 marks for the type tray and the ledger. Stroke-only, so they take the colour
 * of the key they sit on. Decorative: the buttons that use them carry the accessible names.
 */
function Svg({ children, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const BulletListIcon = () => (
  <Svg>
    <circle cx="3.6" cy="5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="3.6" cy="10" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="3.6" cy="15" r="1.1" fill="currentColor" stroke="none" />
    <path d="M8 5h9M8 10h9M8 15h9" />
  </Svg>
)

export const OrderedListIcon = () => (
  <Svg>
    <text
      x="1.2"
      y="6.9"
      fontSize="6.2"
      fontWeight="700"
      fill="currentColor"
      stroke="none"
      fontFamily="var(--ui-font-label)"
    >
      1
    </text>
    <text
      x="1.2"
      y="11.9"
      fontSize="6.2"
      fontWeight="700"
      fill="currentColor"
      stroke="none"
      fontFamily="var(--ui-font-label)"
    >
      2
    </text>
    <text
      x="1.2"
      y="16.9"
      fontSize="6.2"
      fontWeight="700"
      fill="currentColor"
      stroke="none"
      fontFamily="var(--ui-font-label)"
    >
      3
    </text>
    <path d="M8 5h9M8 10h9M8 15h9" />
  </Svg>
)

export const TaskListIcon = () => (
  <Svg>
    <rect x="2" y="2.8" width="6" height="6" rx="1" />
    <path d="m3.5 5.9 1.4 1.4 2.2-2.6" />
    <rect x="2" y="11.2" width="6" height="6" rx="1" />
    <path d="M11 5.8h6.5M11 14.2h6.5" />
  </Svg>
)

export const LinkIcon = () => (
  <Svg>
    <path d="M8.6 11.4a3 3 0 0 0 4.2 0l3-3a3 3 0 0 0-4.2-4.2l-.9.9" />
    <path d="M11.4 8.6a3 3 0 0 0-4.2 0l-3 3a3 3 0 0 0 4.2 4.2l.9-.9" />
  </Svg>
)

export const CodeBlockIcon = () => (
  <Svg>
    <path d="m6.8 6-3.8 4 3.8 4M13.2 6l3.8 4-3.8 4M11.4 4.4 8.6 15.6" />
  </Svg>
)

export const UndoIcon = () => (
  <Svg>
    <path d="M7.6 4.2 4 7.8l3.6 3.6" />
    <path d="M4.4 7.8H12a4 4 0 0 1 0 8H8" />
  </Svg>
)

export const RedoIcon = () => (
  <Svg>
    <path d="m12.4 4.2 3.6 3.6-3.6 3.6" />
    <path d="M15.6 7.8H8a4 4 0 0 0 0 8h4" />
  </Svg>
)

export const BackIcon = () => (
  <Svg>
    <path d="M16 10H4.5M9 5.2 4.2 10 9 14.8" />
  </Svg>
)

/** A ribbon bookmark. Filled when the page is a favorite. */
export const RibbonIcon = ({ filled = false }: { filled?: boolean }) => (
  <Svg>
    <path d="M5.4 2.8h9.2v14.4L10 13.4l-4.6 3.8z" fill={filled ? 'currentColor' : 'none'} />
  </Svg>
)

export const TearOutIcon = () => (
  <Svg>
    <path d="M4.5 6h11M8 6V4.2h4V6M6 6l.7 10h6.6L14 6M8.4 9v4.4M11.6 9v4.4" />
  </Svg>
)

/** A tray with an arrow leaving it: save a copy of this page as a file. */
export const ExportIcon = () => (
  <Svg>
    <path d="M10 3.4v8.2M6.8 6.6 10 3.4l3.2 3.2M4 11.4v4.2h12v-4.2" />
  </Svg>
)

/** Three notebook spines on a shelf: the aesthetic picker. */
export const AppearanceIcon = () => (
  <Svg>
    <path d="M3.4 16.6V7.2h3.6v9.4M8.2 16.6V3.6h3.6v13M13 16.6V8.8h3.6v7.8M2.4 17.4h15.2" />
  </Svg>
)
