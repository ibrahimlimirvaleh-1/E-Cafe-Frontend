import type { OwnReview } from '../../restaurantReviews/types/OwnReview'

export type VisitFeedbackOption = {
  itemId: number | null
  itemName: string | null
  version: number
  canCreate: boolean
  awaitingAdminReview: boolean
  review: OwnReview | null
}
