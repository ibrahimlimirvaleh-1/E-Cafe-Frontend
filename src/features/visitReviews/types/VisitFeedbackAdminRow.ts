import type { PublicReview } from '../../restaurantReviews/types/PublicReview'

export type VisitFeedbackAdminRow = {
  targetId: number
  restaurantId: number
  visitId: number
  itemId: number | null
  version: number
  isRestricted: boolean
  isDeleted: boolean
  review: PublicReview
  reportCount: number
}
