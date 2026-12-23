import type { PaymentEntryDraft } from './PaymentEntryDraft'
import type { PaymentEntryAmounts } from './PaymentEntryAmounts'

export type PaymentEntryFormProps = {
  remaining: bigint
  currency: string
  draft: PaymentEntryDraft
  update: (draft: PaymentEntryDraft) => void
  disabled: boolean
  submit: (amounts: PaymentEntryAmounts) => void
}
