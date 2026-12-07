import type { RefundItems } from './RefundItems'

export type CreateManagerRefund = {
  requestId: string
  sourcePaymentId: number
  items: RefundItems
  reason: string
  managerNote: string
  expectedAmount: number
  quoteFingerprint: string
}
