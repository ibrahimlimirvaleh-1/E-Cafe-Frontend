import type { ManagerRefundDraft } from './types/ManagerRefundDraft'
import type { ManagerRefundLine } from './types/ManagerRefundLine'
import type { ManagerRefundStatus } from './types/ManagerRefundStatus'
import type { ManagerRefundTextLimits } from './types/ManagerRefundTextLimits'
export function managerRefundQuantityError(raw: string, availableQuantity: number) {
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) return 'quantityInvalid'
  return Number(raw) > availableQuantity ? 'quantityExceeded' : null
}

export function managerRefundSelection(lines: ManagerRefundLine[], draft: ManagerRefundDraft) {
  const items = Object.entries(draft.quantities).map(([id, quantity]) => ({
    orderItemId: Number(id),
    quantity: Number(quantity),
    raw: quantity,
  }))
  if (
    !items.length ||
    new Set(items.map(item => item.orderItemId)).size !== items.length ||
    items.some(
      item =>
        !lines.some(
          line =>
            line.orderItemId === item.orderItemId &&
            !managerRefundQuantityError(item.raw, line.availableQuantity),
        ),
    )
  )
    return null
  return items
    .map(({ orderItemId, quantity }) => ({ orderItemId, quantity }))
    .sort((a, b) => a.orderItemId - b.orderItemId)
}
export function managerRefundDraftValid(
  lines: ManagerRefundLine[],
  draft: ManagerRefundDraft,
  limits: ManagerRefundTextLimits,
) {
  return (
    Boolean(managerRefundSelection(lines, draft)) &&
    draft.reason.trim().length >= limits.reasonMin &&
    draft.reason.length <= limits.reasonMax &&
    draft.note.trim().length >= limits.noteMin &&
    draft.note.length <= limits.noteMax
  )
}
export function managerRefundCanCheck(status: ManagerRefundStatus) {
  return status === 'pending' || status === 'unknown'
}

export type { ManagerRefundStatus } from './types/ManagerRefundStatus'
export type { ManagerRefundSummary } from './types/ManagerRefundSummary'
export type { ManagerRefundLine } from './types/ManagerRefundLine'
export type { ManagerRefundDraft } from './types/ManagerRefundDraft'
export type { ManagerRefundTextLimits } from './types/ManagerRefundTextLimits'
export type { ManagerRefundReview } from './types/ManagerRefundReview'
export type { ManagerRefundResult } from './types/ManagerRefundResult'
