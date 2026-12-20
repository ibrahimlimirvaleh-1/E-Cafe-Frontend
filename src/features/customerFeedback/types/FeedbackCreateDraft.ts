import type { FeedbackRestaurant } from './FeedbackRestaurant'
import type { FeedbackRecord } from './FeedbackRecord'

export interface FeedbackCreateDraft {
  restaurant: FeedbackRestaurant | null
  body: string
  file: File | null
  imageFileId: number | null
  record: FeedbackRecord | null
}
