import type { OwnReview } from '../../restaurantReviews/types/OwnReview'

export type VisitReviewTargetCardProps = {
  id: string
  title: string
  kind: 'service' | 'food'
  review: OwnReview | null
  awaitingAdminReview: boolean
  onAdd?: (trigger: HTMLButtonElement) => void
  onEdit?: (trigger: HTMLButtonElement) => void
  onDelete?: () => void
  disabled?: boolean
}
