import type { TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import type { PanoramaViewTarget } from '../tablePanorama/types/PanoramaViewTarget'

export interface BookingFloorPlanProps {
  restaurantId: string
  restaurantName: string
  dateTime: string
  peopleCount: number
  availability: TableAvailabilityResponse | null
  unavailableTableIds: ReadonlySet<string>
  recheck: (signal: AbortSignal) => Promise<TableAvailabilityResponse>
  select: (tableId: string, availability: TableAvailabilityResponse) => boolean
  panoramaTarget: (tableId: string, restaurantName: string, tableName: string) => PanoramaViewTarget | null
}
