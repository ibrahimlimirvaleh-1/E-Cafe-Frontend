import type { FeedbackStatus } from './FeedbackStatus'

export interface FeedbackThreadSummary {
  id: number
  destination: 'restaurant' | 'support'
  restaurantId: number | null
  restaurantName: string | null
  status: FeedbackStatus
  version: number
  lastSequence: number
  preview: string
  updatedAtUtc: string
  unreadCount: number
}
