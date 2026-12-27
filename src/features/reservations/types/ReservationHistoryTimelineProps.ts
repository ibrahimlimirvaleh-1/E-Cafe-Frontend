import type { ReservationHistoryItem } from '../../../shared/api/ecafeApi'

export type ReservationHistoryTimelineProps = {
  items: ReservationHistoryItem[]
  viewer?: 'customer' | 'manager'
  currentStatus?: string
  arrivedAt?: string | null
  seatedAt?: string | null
  requiresReceptionReview?: boolean
  timeZone?: string
  showHeading?: boolean
}
