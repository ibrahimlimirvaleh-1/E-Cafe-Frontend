import type { FloorPlanPicture } from './FloorPlanPicture'

export interface FloorPlanContext {
  restaurantId: number
  enabled: boolean
  version: number
  hasPlan: boolean
  canManage: boolean
  plan: FloorPlanPicture | null
}
