import type { PaymentEntryDraft } from './types/PaymentEntryDraft'
import type { PaymentEntryAmounts } from './types/PaymentEntryAmounts'

// Existing manual-payment numeric(10,2) wire/storage bound, not a new business ceiling.
export const manualPaymentMaximumMinor = 9999999999n

// User input is exact minor units; extra precision is invalid, never rounded.
export function parsePaymentMoney(raw: string): bigint | null {
  const value = raw.trim()
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return null
  const [major, fraction = ''] = value.replace(',', '.').split('.')
  return BigInt(major) * 100n + BigInt(fraction.padEnd(2, '0'))
}

export function paymentMoneyText(minor: bigint): string {
  const sign = minor < 0n ? '-' : '', absolute = minor < 0n ? -minor : minor
  return sign + (absolute / 100n).toString() + '.' + (absolute % 100n).toString().padStart(2, '0')
}

export function formatPaymentMoney(minor: bigint, locale: string, currency: string): string {
  const absolute = minor < 0n ? -minor : minor, whole = absolute / 100n
  const signed = minor < 0n ? whole === 0n ? -0 : -whole : whole
  return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .formatToParts(signed).map(part => part.type === 'fraction' ? (absolute % 100n).toString().padStart(2, '0') : part.value).join('')
}

export function paymentEntryAmounts(remaining: bigint, draft: PaymentEntryDraft): PaymentEntryAmounts {
  const plannedCash = draft.method === 'card' ? 0n : draft.method === 'cash' ? remaining : parsePaymentMoney(draft.cash)
  const cashError = plannedCash === null || plannedCash < 0n || plannedCash > remaining
  const plannedCard = cashError ? null : remaining - plannedCash!
  const received = draft.method === 'card' ? null : parsePaymentMoney(draft.received)
  const cash = !cashError && draft.cashConfirmed ? plannedCash! : 0n
  const card = plannedCard !== null && draft.posConfirmed ? plannedCard : 0n
  const receivedError = cash > 0n && (received === null || received < cash || received > manualPaymentMaximumMinor)
  const change = plannedCash !== null && received !== null && received >= plannedCash ? received - plannedCash : null
  return { plannedCash, plannedCard, cash, card, received, change, recorded: cash + card, cashError, receivedError,
    valid: remaining > 0n && !cashError && !receivedError && cash + card > 0n && cash + card <= remaining }
}
