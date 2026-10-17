import type { AestheticPreset } from '../types'
import { artStudio } from './art-studio'
import { cosmicMuse } from './cosmic-muse'
import { csDigitalLab } from './cs-digital-lab'
import { darkAcademia } from './dark-academia'
import { chineseInspired } from './chinese-inspired'
import { forest } from './forest'
import { japaneseInspired } from './japanese-inspired'
import { musicInspired } from './music-inspired'
import { ocean } from './ocean'
import { pixelRetro } from './pixel-retro'
import { softMinimalism } from './soft-minimalism'
import { sweetKawaii } from './sweet-kawaii'
import { trainerQuest } from './trainer-quest'
import { y2k } from './y2k'

/** Shelf order. Adding an aesthetic = one file here + one line below. */
export const AESTHETICS: readonly AestheticPreset[] = [
  cosmicMuse,
  softMinimalism,
  pixelRetro,
  sweetKawaii,
  y2k,
  ocean,
  forest,
  darkAcademia,
  japaneseInspired,
  artStudio,
  csDigitalLab,
  musicInspired,
  chineseInspired,
  trainerQuest
]

/** The full planned library (14). The gap is shown honestly on the shelf. */
export const PLANNED_AESTHETIC_COUNT = 14

export function getAesthetic(id: string): AestheticPreset {
  const found = AESTHETICS.find((a) => a.id === id)
  if (!found) throw new Error(`Unknown aesthetic: ${id}`)
  return found
}
