export type ManualPaymentRow = {
  id: number
  method: 'cash' | 'card'
  amount: string
  cashReceivedAmount: string | null
  changeAmount: string
  recordedByUserId: number
  recordedAtUtc: string
}
