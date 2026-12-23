import type { ManualPaymentPointer } from './ManualPaymentPointer'
import type { ManualPaymentRequest } from './ManualPaymentRequest'

export type ManualPaymentPending = { pointer: ManualPaymentPointer; body: ManualPaymentRequest | null }
