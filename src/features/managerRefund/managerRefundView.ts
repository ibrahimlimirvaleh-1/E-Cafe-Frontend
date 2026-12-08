import type { ManagerRefundDraft } from './types/ManagerRefundDraft'
import type { ManagerRefundLine } from './types/ManagerRefundLine'
import type { ManagerRefundStatus } from './types/ManagerRefundStatus'
import type { ManagerRefundTextLimits } from './types/ManagerRefundTextLimits'
import { managerRefundQuantityError } from './managerRefundQuantity'
import type { RefundItems } from './types/RefundItems'

export { managerRefundQuantityError } from './managerRefundQuantity'

export function managerRefundSelection(lines: ManagerRefundLine[], draft: ManagerRefundDraft): RefundItems | null {
  const entries = Object.entries(draft.quantities)
  if (entries.length === 0) return null

  const selectedIds = new Set<number>()
  const items: RefundItems = []
  for (const [rawId, rawQuantity] of entries) {
    const orderItemId = Number(rawId)
    if (selectedIds.has(orderItemId)) return null

    const refundableLine = lines.find(line =>
      line.orderItemId === orderItemId &&
      managerRefundQuantityError(rawQuantity, line.availableQuantity) === null,
    )
    if (!refundableLine) return null

    selectedIds.add(orderItemId)
    items.push({ orderItemId, quantity: Number(rawQuantity) })
  }
  return items.sort((left, right) => left.orderItemId - right.orderItemId)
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
