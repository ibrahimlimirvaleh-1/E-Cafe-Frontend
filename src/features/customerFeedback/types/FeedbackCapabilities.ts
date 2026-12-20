import type { FeedbackAudience } from './FeedbackAudience'
import type { FeedbackImagePolicy } from './FeedbackImagePolicy'

export interface FeedbackCapabilities {
  audience: FeedbackAudience
  restaurantId: number | null
  canCreate: boolean
  canRead: boolean
  maximumRequestBytes: number
  pageSize: number
  image: FeedbackImagePolicy | null
}
