import type { ManagerRefundOperation } from './ManagerRefundOperation'

export type ManagerRefundQuote = {
  sourcePaymentId: number
  orderId: number
  amount: number
  currencyCode: string
  isTest: boolean
  quoteFingerprint: string
  items: ManagerRefundOperation['items']
}
