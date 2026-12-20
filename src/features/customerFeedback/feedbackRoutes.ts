import type { FeedbackScope } from './types/FeedbackScope'
import { getFeedbackAudienceStrategy } from './feedbackAudienceStrategies'

export function feedbackRoot(scope: Pick<FeedbackScope, 'audience' | 'restaurantId'>): string {
  const strategy = getFeedbackAudienceStrategy(scope.audience)
  if (!strategy) throw Error('Invalid feedback scope')
  return strategy.root(scope.restaurantId)
}
