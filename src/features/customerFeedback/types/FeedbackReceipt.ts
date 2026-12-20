export interface FeedbackReceipt {
  requestId: string
  kind: 'create' | 'message' | 'resolve' | 'reopen'
  scope: 'customer' | 'manager' | 'support'
  scopeRestaurantId: number | null
  threadId: number
  entryId: number
  version: number
  appliedAtUtc: string
}
