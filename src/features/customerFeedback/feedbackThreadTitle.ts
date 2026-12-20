import type { TFunction } from 'i18next'
import type { FeedbackThreadSummary } from './types/FeedbackThreadSummary'

export function feedbackThreadTitle(thread: Pick<FeedbackThreadSummary, 'destination' | 'restaurantId' | 'restaurantName'>, t: TFunction): string {
  if (thread.destination === 'support') return t('ui.feedback.support')
  return thread.restaurantName ?? (t('ui.feedback.restaurant') + ' #' + thread.restaurantId)
}
