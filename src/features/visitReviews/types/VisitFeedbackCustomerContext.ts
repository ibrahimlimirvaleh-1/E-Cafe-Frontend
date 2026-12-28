import type { ReviewPage } from '../../restaurantReviews/types/ReviewPage'
import type { VisitFeedbackOption } from './VisitFeedbackOption'

export type VisitFeedbackCustomerContext = {
  visitId: number
  eligibilityCode: string
  service: VisitFeedbackOption
  foods: ReviewPage<VisitFeedbackOption>
}
