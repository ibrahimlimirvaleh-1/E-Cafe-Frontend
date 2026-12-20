export interface FeedbackPage<T, C = string> {
  items: T[]
  hasMore: boolean
  cursor: C | null
}
