export interface FeedbackRecord {
  kind: 'reservation' | 'order'
  id: number
  restaurantId: number
  createdAtUtc: string
}
