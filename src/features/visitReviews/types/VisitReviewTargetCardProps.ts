import type { OwnReview } from '../../restaurantReviews/types/OwnReview'

export type VisitReviewTargetCardProps = {
  title: string
  kind: 'service' | 'food'
  review: OwnReview | null
  awaitingAdminReview: boolean
  onAdd?: () => void
  onEdit?: () => void
  onDelete?: () => void
  disabled?: boolean
}
