import type { AestheticPreset } from '../types'
import { artStudio } from './art-studio'
import { cosmicMuse } from './cosmic-muse'
import { csDigitalLab } from './cs-digital-lab'
import { darkAcademia } from './dark-academia'
import { japaneseInspired } from './japanese-inspired'
import { pixelRetro } from './pixel-retro'
import { softMinimalism } from './soft-minimalism'
import { sweetKawaii } from './sweet-kawaii'

/** Shelf order. Adding an aesthetic = create one file in this folder and add it here. */
export const AESTHETICS: readonly AestheticPreset[] = [
  cosmicMuse,
  softMinimalism,
  pixelRetro,
  japaneseInspired,
  sweetKawaii,
  darkAcademia,
  artStudio,
  csDigitalLab
]

/** The full planned library (14). The gap is shown honestly on the shelf. */
export const PLANNED_AESTHETIC_COUNT = 14

export function getAesthetic(id: string): AestheticPreset {
  const found = AESTHETICS.find((a) => a.id === id)
  if (!found) throw new Error(`Unknown aesthetic: ${id}`)
  return found
}
