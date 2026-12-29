import type { FloorPlanBookingTable } from './FloorPlanBookingTable'
import type { FloorPlanPoint } from './FloorPlanPoint'

export interface FloorPlanDialogProps {
  context: string
  points?: readonly FloorPlanPoint[]
  tables?: ReadonlyMap<string, FloorPlanBookingTable>
  load: (signal: AbortSignal) => Promise<Blob>
  close: () => void
  select?: (tableId: string, signal: AbortSignal) => Promise<boolean>
}
