import type { ComponentType } from 'react'
import type { AestheticPreset, SpecimenId } from '../../themes/types'
import { MiniPage } from './MiniPage'
import { Academia } from './specimens/Academia'
import { Art } from './specimens/Art'
import { Chinese } from './specimens/Chinese'
import { Cosmic } from './specimens/Cosmic'
import { Forest } from './specimens/Forest'
import { Japanese } from './specimens/Japanese'
import { Kawaii } from './specimens/Kawaii'
import { Lab } from './specimens/Lab'
import { Music } from './specimens/Music'
import { Ocean } from './specimens/Ocean'
import { Trainer } from './specimens/Trainer'
import { Y2K } from './specimens/Y2K'
import { PixelRetro } from './specimens/PixelRetro'
import { SoftMinimal } from './specimens/SoftMinimal'

type SpecimenComponent = ComponentType<{ tokens: Record<string, string> }>

const SPECIMENS: Record<SpecimenId, SpecimenComponent> = {
  cosmic: Cosmic,
  'soft-minimal': SoftMinimal,
  pixel: PixelRetro,
  kawaii: Kawaii,
  y2k: Y2K,
  ocean: Ocean,
  forest: Forest,
  academia: Academia,
  japanese: Japanese,
  art: Art,
  lab: Lab,
  music: Music,
  chinese: Chinese,
  trainer: Trainer
}

/** Art-directed aesthetics render their own illustration; drafts fall back to the generic MiniPage. */
export function Specimen({
  aesthetic,
  tokens
}: {
  aesthetic: AestheticPreset
  tokens: Record<string, string>
}) {
  if (aesthetic.specimen) {
    const Component = SPECIMENS[aesthetic.specimen]
    return <Component tokens={tokens} />
  }
  return <MiniPage aesthetic={aesthetic} tokens={tokens} />
}
