import type { ManagerRefundStatus } from './ManagerRefundStatus'
import type { ManagerRefundSummary } from './ManagerRefundSummary'

export type ManagerRefundResult = {
  id: number | null
  requestId: string
  status: ManagerRefundStatus
  createdAt: string | null
  amountCents: number
  items: Array<{ orderItemId: number; name: string; quantity: number }>
  summary: ManagerRefundSummary
  reason: string
  note: string
  managerName: string
}
