import type { FloorPlanBookingTable } from './FloorPlanBookingTable'
import type { FloorPlanPoint } from './FloorPlanPoint'
import type { PanoramaViewTarget } from '../tablePanorama/types/PanoramaViewTarget'

export interface FloorPlanDialogProps {
  context: string
  dateTime?: string
  guests?: string
  points?: readonly FloorPlanPoint[]
  tables?: ReadonlyMap<string, FloorPlanBookingTable>
  load: (signal: AbortSignal) => Promise<Blob>
  close: () => void
  select?: (tableId: string, signal: AbortSignal) => Promise<boolean>
  resolvePanorama?: (table: FloorPlanBookingTable) => PanoramaViewTarget | null
}
