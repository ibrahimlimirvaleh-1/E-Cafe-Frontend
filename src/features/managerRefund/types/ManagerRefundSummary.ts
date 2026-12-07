export type ManagerRefundSummary = {
  paymentId: number
  currency: string
  isTest: boolean
  paidCents: number
  refundedCents: number
  reservedCents: number
  availableCents: number
  netCents: number
}
