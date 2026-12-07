import {
  refundCents,
  type CreateManagerRefund,
  type ManagerRefundContext,
  type ManagerRefundOperation,
  type ManagerRefundQuote,
  type RefundItems,
  type RefundPayment,
  type RefundSummary,
} from './managerRefundContracts'
import type { ManagerRefundPointer } from './managerRefundIntent'
import type {
  ManagerRefundDraft,
  ManagerRefundResult,
  ManagerRefundReview,
  ManagerRefundSummary,
} from './managerRefundView'

export function managerRefundFinancialSummary(
  payment: RefundPayment,
  value: RefundSummary = payment,
): ManagerRefundSummary {
  return {
    paymentId: payment.id,
    currency: payment.currencyCode,
    isTest: payment.isTest,
    paidCents: refundCents(value.originalAmount),
    refundedCents: refundCents(value.completedRefundAmount),
    reservedCents: refundCents(value.reservedRefundAmount),
    availableCents: refundCents(value.availableAmount),
    netCents: refundCents(value.netAmount),
  }
}

export function canCreateManagerRefund(context: ManagerRefundContext, payment: RefundPayment) {
  const capability = context.capability
  return (
    capability.canCreate &&
    capability.mode === 'Simulation' &&
    capability.isTest &&
    payment.canCreate &&
    payment.isTest &&
    capability.supportedMethods.includes('online') &&
    payment.availableAmount > 0 &&
    payment.lines.some(line => line.refundableQuantity > 0)
  )
}

export function managerRefundQuoteIsCurrent(
  fresh: ManagerRefundContext,
  payment: RefundPayment,
  quote: ManagerRefundQuote,
  selected: RefundItems | null,
) {
  const updated = fresh.payments.find(item => item.id === payment.id)
  if (!updated || !selected || !canCreateManagerRefund(fresh, updated)) return false
  if (quote.amount > updated.availableAmount) return false
  const balanceUnchanged =
    updated.availableAmount === payment.availableAmount &&
    updated.completedRefundAmount === payment.completedRefundAmount &&
    updated.reservedRefundAmount === payment.reservedRefundAmount
  const quantitiesUnchanged = selected.every(item =>
    updated.lines.some(
      line =>
        line.orderItemId === item.orderItemId &&
        item.quantity <= line.refundableQuantity &&
        line.refundableQuantity ===
          payment.lines.find(original => original.orderItemId === item.orderItemId)?.refundableQuantity,
    ),
  )
  return balanceUnchanged && quantitiesUnchanged
}

function selectionSignature(items: RefundItems) {
  return JSON.stringify(items.map(item => [item.orderItemId, item.quantity]).sort())
}

export function managerRefundOperationMatches(
  operation: ManagerRefundOperation,
  payment: RefundPayment,
  tableSessionId: number | null,
  userId: string,
  body?: CreateManagerRefund,
) {
  const samePayment =
    operation.sourcePaymentId === payment.id &&
    operation.currencyCode === payment.currencyCode &&
    operation.isTest === payment.isTest &&
    operation.tableSessionId === tableSessionId
  if (!samePayment) return false
  if (!body) return true
  return (
    operation.requestId === body.requestId &&
    refundCents(operation.amount) === refundCents(body.expectedAmount) &&
    operation.actorUserId === Number(userId) &&
    selectionSignature(operation.items) === selectionSignature(body.items)
  )
}

export function managerRefundReview(
  quote: ManagerRefundQuote | null,
  draft: ManagerRefundDraft,
  summary: ManagerRefundSummary,
  managerName: string,
): ManagerRefundReview | null {
  if (!quote) return null
  return {
    amountCents: refundCents(quote.amount),
    items: quote.items.map(item => ({ ...item, amountCents: refundCents(item.amount) })),
    reasonName: draft.reason.trim(),
    note: draft.note.trim(),
    managerName,
    summary,
  }
}

export function managerRefundResult(
  payment: RefundPayment,
  userId: string,
  operation: ManagerRefundOperation | null,
  pointer: ManagerRefundPointer | null,
  intent: CreateManagerRefund | null,
): ManagerRefundResult | null {
  if (operation)
    return {
      id: operation.id,
      requestId: operation.requestId,
      status: operation.status,
      createdAt: operation.requestedAt,
      amountCents: refundCents(operation.amount),
      items: operation.items,
      summary: managerRefundFinancialSummary(payment, operation.summary),
      reason: operation.reason,
      note: operation.managerNote,
      managerName: '#' + operation.actorUserId,
    }
  if (!pointer) return null
  return {
    id: null,
    requestId: pointer.requestId,
    status: 'unknown',
    createdAt: null,
    amountCents: refundCents(pointer.expectedAmount),
    items:
      intent?.items.map(item => ({
        ...item,
        name:
          payment.lines.find(line => line.orderItemId === item.orderItemId)?.name || '#' + item.orderItemId,
      })) || [],
    summary: managerRefundFinancialSummary(payment),
    reason: intent?.reason || '',
    note: intent?.managerNote || '',
    managerName: '#' + userId,
  }
}
