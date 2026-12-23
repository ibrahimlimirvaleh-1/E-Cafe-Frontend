export type PaymentEntryAmounts = {
  plannedCash: bigint | null
  plannedCard: bigint | null
  cash: bigint
  card: bigint
  received: bigint | null
  change: bigint | null
  recorded: bigint
  cashError: boolean
  receivedError: boolean
  valid: boolean
}
