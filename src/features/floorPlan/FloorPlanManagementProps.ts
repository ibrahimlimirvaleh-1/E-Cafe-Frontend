export interface FloorPlanManagementProps {
  restaurantId: string
  restaurantName?: string
  audience: 'admin' | 'manager'
  tables?: readonly { id: string; label: string; number: string }[]
}
