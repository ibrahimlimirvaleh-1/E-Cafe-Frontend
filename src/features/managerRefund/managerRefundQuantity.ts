import type { ManagerRefundDraft } from './types/ManagerRefundDraft'
import type { ManagerRefundQuantityError } from './types/ManagerRefundQuantityError'

function parsePositiveWholeQuantity(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null
  const quantity = Number(raw)
  return Number.isSafeInteger(quantity) ? quantity : null
}

export function managerRefundQuantityError(
  raw: string,
  availableQuantity: number,
): ManagerRefundQuantityError | null {
  const quantity = parsePositiveWholeQuantity(raw)
  if (quantity === null) return 'quantityInvalid'
  return quantity > availableQuantity ? 'quantityExceeded' : null
}

// Limitden yuxari daxil edilmis say da gosterilir; limit xetasi ayrica yoxlanilir.
export function managerRefundEnteredQuantityCount(quantities: ManagerRefundDraft['quantities']): number {
  return Object.values(quantities).reduce(
    (total, raw) => total + (parsePositiveWholeQuantity(raw) ?? 0),
    0,
  )
}
