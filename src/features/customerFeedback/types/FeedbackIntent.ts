export type FeedbackIntent = {
  requestId: string
  kind: 'create'
  threadId: null
  body: { requestId: string; destination: 'restaurant' | 'support'; restaurantId: number | null; body: string; imageFileId: number | null; recordKind: 'reservation' | 'order' | null; recordId: number | null }
} | {
  requestId: string
  kind: 'message'
  threadId: number
  body: { requestId: string; expectedVersion: number; body: string; imageFileId: number | null }
} | {
  requestId: string
  kind: 'resolve' | 'reopen'
  threadId: number
  body: { requestId: string; expectedVersion: number; reason: string }
}
