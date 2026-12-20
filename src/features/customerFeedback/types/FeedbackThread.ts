import type { FeedbackThreadSummary } from './FeedbackThreadSummary'
import type { FeedbackThreadCapabilities } from './FeedbackThreadCapabilities'

export interface FeedbackThread extends Omit<FeedbackThreadSummary, 'preview'> {
  createdAtUtc: string
  recordKind: 'reservation' | 'order' | null
  recordId: number | null
  capabilities: FeedbackThreadCapabilities
}
