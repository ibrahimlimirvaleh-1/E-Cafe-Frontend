import type { ManagerRefundStatus } from './ManagerRefundStatus'
import type { RefundSummary } from './RefundSummary'

export type ManagerRefundOperation = {
  id: number
  requestId: string
  restaurantId: number
  orderId: number
  tableSessionId: number | null
  sourcePaymentId: number
  status: ManagerRefundStatus
  amount: number
  currencyCode: string
  isTest: boolean
  reason: string
  managerNote: string
  actorUserId: number
  requestedAt: string
  updatedAt: string | null
  completedAt: string | null
  canRefresh: boolean
  items: Array<{ orderItemId: number; name: string; quantity: number; amount: number }>
  summary: RefundSummary
}
