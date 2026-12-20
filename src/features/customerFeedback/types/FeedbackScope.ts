import type { FeedbackAudience } from './FeedbackAudience'

export interface FeedbackScope {
  audience: FeedbackAudience
  restaurantId: number | null
  key: string
  current: () => boolean
}
