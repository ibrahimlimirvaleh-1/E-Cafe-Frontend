import type { RefundSummary } from './RefundSummary'

export type RefundPayment = RefundSummary & {
  id: number
  currencyCode: string
  isTest: boolean
  canCreate: boolean
  blockedCode: string | null
  lines: Array<{
    orderItemId: number
    name: string
    paidQuantity: number
    refundedQuantity: number
    reservedQuantity: number
    refundableQuantity: number
    paidUnitAmount: number
    paidLineAmount: number
  }>
}
