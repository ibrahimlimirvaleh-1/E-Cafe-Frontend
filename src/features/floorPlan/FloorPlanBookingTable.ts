export interface FloorPlanBookingTable {
  id: string
  name: string
  number: string
  capacity: number
  status: 'available' | 'unavailable' | 'tooSmall' | 'unknown'
}
