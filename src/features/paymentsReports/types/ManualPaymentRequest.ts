export type ManualPaymentRequest = {
  requestId: string
  billFingerprint: string
  expectedRemainingAmount: string
  cashAmount: string
  cardAmount: string
  cashReceivedAmount: string | null
  cashConfirmed: boolean
  cardConfirmed: boolean
}
