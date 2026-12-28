import type { VisitFeedbackAction } from './VisitFeedbackAction'

export type VisitFeedbackIntent = VisitFeedbackAction & { requestId: string; restaurantId: number }
