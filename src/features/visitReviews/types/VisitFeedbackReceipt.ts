export type VisitFeedbackReceipt = {
  requestId: string
  kind: string
  restaurantId: number
  visitId: number
  itemId: number | null
  reviewId: number
  targetId: number
  appliedAt: string
}
