import type { FeedbackRuntime } from './FeedbackRuntime'
import type { FeedbackRestaurant } from './FeedbackRestaurant'

export interface CustomerFeedbackState {
  runtime: FeedbackRuntime
  open: () => void
  setRestaurant: (restaurant: FeedbackRestaurant | null) => void
}
