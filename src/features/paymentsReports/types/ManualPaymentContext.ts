import type { ManualPaymentRow } from './ManualPaymentRow'

export type ManualPaymentContext = {
  restaurantId: number
  tableSessionId: number
  currencyCode: string
  billFingerprint: string
  totalAmount: string
  depositCreditAmount: string
  paidAmount: string
  remainingAmount: string
  canRecord: boolean
  payments: ManualPaymentRow[]
}
