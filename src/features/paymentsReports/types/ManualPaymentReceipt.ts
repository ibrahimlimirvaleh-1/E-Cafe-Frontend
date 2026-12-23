export type ManualPaymentReceipt = {
  requestId: string
  tableSessionId: number
  cashAmount: string
  cardAmount: string
  cashReceivedAmount: string | null
  changeAmount: string
  recordedAmount: string
  remainingAmount: string
  recordedAtUtc: string
  paymentIds: number[]
}
