/** 8×8 pixel sprites. Letters map to page tokens in <Sprite/>. '.' is transparent. */
export const SPRITES = {
  sword: [
    '......tt',
    '.....ttt',
    '....ttt.',
    'h..ttt..',
    '.htt....',
    '..hh....',
    '.hrh....',
    'hr.h....'
  ],
  potion: [
    '...tt...',
    '...tt...',
    '..tttt..',
    '.rrrrrr.',
    '.rrtrrr.',
    '.rrrrrr.',
    '.rrrrrr.',
    '..rrrr..'
  ],
  key: [
    '..hhhh..',
    '.h....h.',
    '.h....h.',
    '..hhhh..',
    '...hh...',
    '...hhh..',
    '...hh...',
    '...hhh..'
  ],
  heart: [
    '.rr..rr.',
    'rrrrrrrr',
    'rrtrrrrr',
    'rrrrrrrr',
    '.rrrrrr.',
    '..rrrr..',
    '...rr...',
    '........'
  ],
  coin: [
    '..hhhh..',
    '.hhhhhh.',
    'hhhthhhh',
    'hhhthhhh',
    'hhhthhhh',
    'hhhhhhhh',
    '.hhhhhh.',
    '..hhhh..'
  ],
  scroll: [
    '.tttttt.',
    'tttttttt',
    't.aaaa.t',
    't......t',
    't.aaa..t',
    't......t',
    'tttttttt',
    '.tttttt.'
  ]
} as const

export type SpriteName = keyof typeof SPRITES

export const SPRITE_COLORS: Record<string, string> = {
  h: 'var(--muse-color-heading)',
  a: 'var(--muse-color-accent)',
  r: 'var(--muse-color-accent-2)',
  t: 'var(--muse-color-text)'
}
