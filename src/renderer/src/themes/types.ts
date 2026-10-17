import type { TokenMap } from '@shared/model/tokens'

export type StickerName = 'pixel-heart' | 'sakura' | 'sparkle' | 'wax-seal' | 'vinyl' | 'prompt'

/** Which bespoke specimen illustration an art-directed aesthetic uses (see features/aesthetics/specimens). */
export type SpecimenId =
  | 'cosmic'
  | 'soft-minimal'
  | 'pixel'
  | 'kawaii'
  | 'y2k'
  | 'ocean'
  | 'forest'
  | 'academia'
  | 'japanese'
  | 'art'
  | 'lab'
  | 'music'
  | 'chinese'
  | 'trainer'

/**
 * Preset DATA only: no React, no CSS. Every visual value comes from `tokens`, so a user's overrides
 * (font, highlight, sticky color…) re-skin the preview without touching component code.
 */
export interface AestheticPreset {
  id: string
  name: string
  /** Short label printed on the notebook spine. */
  spineLabel: string
  tagline: string
  category: string
  /** 'art-directed' aesthetics have a bespoke specimen; 'draft' ones use the generic MiniPage. */
  status: 'art-directed' | 'draft'
  specimen?: SpecimenId
  tokens: TokenMap
  /** Token paths shown as swatches; colors are always read from the resolved tokens. */
  paletteTokens: string[]
  /** Optional note shown in the Materials panel (e.g. fan-made / unaffiliated disclaimers). */
  notice?: string
  /** Short list of what this aesthetic is made of, shown in the Materials panel. */
  materials: string[]
  /** Content for the generic MiniPage (Home fan + draft aesthetics). */
  sticker: StickerName
  sample: {
    title: string
    subtitle?: string
    bullets: string[]
    code?: string[]
    sticky: string
  }
}
