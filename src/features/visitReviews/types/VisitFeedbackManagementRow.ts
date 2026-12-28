import type { PublicReview } from '../../restaurantReviews/types/PublicReview'

export type VisitFeedbackManagementRow = {
  itemId: number | null
  review: PublicReview
  canReply: boolean
}
