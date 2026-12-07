import type { ManagerRefundSummary } from './ManagerRefundSummary'

export type ManagerRefundReview = {
  amountCents: number
  items: Array<{ orderItemId: number; name: string; quantity: number; amountCents: number }>
  reasonName: string
  note: string
  managerName: string
  summary: ManagerRefundSummary
}
