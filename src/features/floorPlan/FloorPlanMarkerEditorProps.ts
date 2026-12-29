import type { FloorPlanPoint } from './FloorPlanPoint'

export interface FloorPlanMarkerEditorProps {
  load: (signal: AbortSignal) => Promise<Blob>
  points: readonly FloorPlanPoint[]
  tables: readonly { id: string; label: string; number: string }[]
  onChange: (points: FloorPlanPoint[]) => void
  disabled?: boolean
}
