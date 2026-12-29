import type { TableAvailabilityResponse } from '../../shared/api/ecafeApi'

export interface BookingFloorPlanProps {
  restaurantId: string
  context: string
  peopleCount: number
  availability: TableAvailabilityResponse | null
  unavailableTableIds: ReadonlySet<string>
  recheck: (signal: AbortSignal) => Promise<TableAvailabilityResponse>
  select: (tableId: string, availability: TableAvailabilityResponse) => boolean
}
