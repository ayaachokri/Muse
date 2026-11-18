/**
 * Paper colours for sticky notes and fills. They are MUSE's own, chosen to take dark ink well
 * and to sit comfortably on both light and dark pages. "Follow the aesthetic" (no colour stored)
 * is always one choice further.
 */
export const PAPER_COLOURS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Butter', hex: '#ffe680' },
  { name: 'Rose', hex: '#ffc2d1' },
  { name: 'Mint', hex: '#b8ecd0' },
  { name: 'Sky', hex: '#b9e0f7' },
  { name: 'Lilac', hex: '#d9c8f5' },
  { name: 'Peach', hex: '#ffd0a8' },
  { name: 'Paper', hex: '#fbf8f0' },
  { name: 'Kraft', hex: '#d9b88a' }
]

/** Ink colours for text: dark enough for the paper above, and a light one for dark fills. */
export const INK_COLOURS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Ink', hex: '#25222a' },
  { name: 'Brown', hex: '#5a3a22' },
  { name: 'Blue', hex: '#1f3f73' },
  { name: 'Green', hex: '#1f5a3a' },
  { name: 'Red', hex: '#8a1f2b' },
  { name: 'White', hex: '#ffffff' }
]
