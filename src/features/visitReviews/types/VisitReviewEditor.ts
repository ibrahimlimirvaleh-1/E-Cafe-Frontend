import type { VisitFeedbackOption } from './VisitFeedbackOption'

export type VisitReviewEditor = {
  mode: 'review' | 'delete'
  option: VisitFeedbackOption
  title: string
  rating: number | null
  comment: string
  trigger: HTMLElement | null
}
