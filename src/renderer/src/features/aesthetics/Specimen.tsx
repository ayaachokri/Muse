import type { ComponentType } from 'react'
import type { AestheticPreset, SpecimenId } from '../../themes/types'
import { MiniPage } from './MiniPage'
import { Cosmic } from './specimens/Cosmic'
import { PixelRetro } from './specimens/PixelRetro'
import { SoftMinimal } from './specimens/SoftMinimal'

type SpecimenComponent = ComponentType<{ tokens: Record<string, string> }>

const SPECIMENS: Record<SpecimenId, SpecimenComponent> = {
  cosmic: Cosmic,
  'soft-minimal': SoftMinimal,
  pixel: PixelRetro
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
