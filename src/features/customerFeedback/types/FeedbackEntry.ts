export interface FeedbackEntry {
  id: number
  sequence: number
  kind: 'message' | 'resolution' | 'reopen'
  authorKind: 'customer' | 'manager' | 'support'
  isMine: boolean
  body: string
  imageUrl: string | null
  createdAtUtc: string
}
