import type { PaymentEntryMethod } from './PaymentEntryMethod'

export type PaymentEntryDraft = {
  method: PaymentEntryMethod
  cash: string
  received: string
  cashConfirmed: boolean
  posConfirmed: boolean
}
