import type { ReactNode } from 'react'

export interface FloorPlanImageProps {
  load: (signal: AbortSignal) => Promise<Blob>
  children?: ReactNode
  place?: (x: number, y: number) => void
}
