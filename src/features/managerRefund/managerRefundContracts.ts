import type { ManagerRefundContext } from './types/ManagerRefundContext'
import type { ManagerRefundOperation } from './types/ManagerRefundOperation'
import type { ManagerRefundQuote } from './types/ManagerRefundQuote'
import type { RefundItems } from './types/RefundItems'
import type { RefundSummary } from './types/RefundSummary'
import { i18n } from '../../shared/i18n/i18n'
import type { ManagerRefundStatus } from './managerRefundView'

const fail = (): never => {
  throw new Error(i18n.t('ui.managerRefund.invalidResponse'))
}
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : fail()
const id = (value: unknown): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
    ? value
    : fail()
const count = (value: unknown): number => (value === 0 ? 0 : id(value))
const text = (value: unknown): string => (typeof value === 'string' ? value : fail())
const nonempty = (value: unknown) => {
  const result = text(value)
  return result.trim() ? result : fail()
}
const flag = (value: unknown): boolean => (typeof value === 'boolean' ? value : fail())
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : fail())
const nullableId = (value: unknown) => (value === null ? null : id(value))
const nullableText = (value: unknown) => (value == null ? null : text(value))
const date = (value: unknown): string =>
  typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value))
    ? value
    : fail()
const nullableDate = (value: unknown) => (value == null ? null : date(value))
const finiteMoney = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fail()
export function refundCents(value: unknown) {
  const major = finiteMoney(value)
  const minor = Math.round(major * 100)
  return Number.isSafeInteger(minor) && Math.abs(major * 100 - minor) < 0.00001 ? minor : fail()
}
const money = (value: unknown) => {
  refundCents(value)
  return value as number
}
const currency = (value: unknown) => {
  const code = nonempty(value)
  return /^[A-Z]{3}$/.test(code) ? code : fail()
}
export const validRefundRequestId = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value) &&
  !/^0+-0+-0+-0+-0+$/.test(value)
function requestId(value: unknown) {
  return validRefundRequestId(value) ? value : fail()
}
function unique<T>(values: T[], key: (value: T) => number | string) {
  if (new Set(values.map(key)).size !== values.length) fail()
  return values
}
function summary(value: unknown): RefundSummary {
  const row = obj(value)
  return {
    originalAmount: money(row.originalAmount),
    completedRefundAmount: money(row.completedRefundAmount),
    reservedRefundAmount: money(row.reservedRefundAmount),
    netAmount: money(row.netAmount),
    availableAmount: money(row.availableAmount),
  }
}
function resultItems(value: unknown) {
  return unique(
    list(value).map(value => {
      const row = obj(value)
      return {
        orderItemId: id(row.orderItemId),
        name: nonempty(row.name),
        quantity: id(row.quantity),
        amount: money(row.amount),
      }
    }),
    item => item.orderItemId,
  )
}
export function parseManagerRefundOperation(
  value: unknown,
  restaurantId: number,
  orderId: number,
): ManagerRefundOperation {
  const row = obj(value)
  const status = text(row.status)
  if (
    id(row.restaurantId) !== restaurantId ||
    id(row.orderId) !== orderId ||
    !['pending', 'unknown', 'succeeded', 'failed'].includes(status)
  )
    return fail()
  const items = resultItems(row.items)
  const amount = money(row.amount)
  if (
    !items.length ||
    items.length > 100 ||
    items.reduce((sum, item) => sum + refundCents(item.amount), 0) !== refundCents(amount)
  )
    return fail()
  return {
    id: id(row.id),
    requestId: requestId(row.requestId),
    restaurantId,
    orderId,
    tableSessionId: nullableId(row.tableSessionId),
    sourcePaymentId: id(row.sourcePaymentId),
    status: status as ManagerRefundStatus,
    amount,
    currencyCode: currency(row.currencyCode),
    isTest: flag(row.isTest),
    reason: text(row.reason),
    managerNote: text(row.managerNote),
    actorUserId: id(row.actorUserId),
    requestedAt: date(row.requestedAt),
    updatedAt: nullableDate(row.updatedAt),
    completedAt: nullableDate(row.completedAt),
    canRefresh: flag(row.canRefresh),
    items,
    summary: summary(row.summary),
  }
}
export function parseManagerRefundContext(
  value: unknown,
  restaurantId: number,
  orderId: number,
): ManagerRefundContext {
  const row = obj(value)
  const cap = obj(row.capability)
  const mode = text(cap.mode)
  if (
    id(row.restaurantId) !== restaurantId ||
    id(row.orderId) !== orderId ||
    !['Simulation', 'Disabled'].includes(mode)
  )
    return fail()
  const tableSessionId = nullableId(row.tableSessionId)
  const capability = {
    canCreate: flag(cap.canCreate),
    isTest: flag(cap.isTest),
    mode: mode as 'Simulation' | 'Disabled',
    blockedCode: nullableText(cap.blockedCode),
    reasonMinLength: id(cap.reasonMinLength),
    reasonMaxLength: id(cap.reasonMaxLength),
    managerNoteMinLength: id(cap.managerNoteMinLength),
    managerNoteMaxLength: id(cap.managerNoteMaxLength),
    supportedMethods: list(cap.supportedMethods).map(nonempty),
    supportsSimulation: flag(cap.supportsSimulation),
  }
  if (
    capability.reasonMaxLength < capability.reasonMinLength ||
    capability.managerNoteMaxLength < capability.managerNoteMinLength ||
    (capability.canCreate && mode !== 'Simulation')
  )
    return fail()
  const payments = unique(
    list(row.payments).map(value => {
      const row = obj(value)
      const lines = unique(
        list(row.lines).map(value => {
          const line = obj(value)
          const paidQuantity = count(line.paidQuantity)
          const refundedQuantity = count(line.refundedQuantity)
          const reservedQuantity = count(line.reservedQuantity)
          const refundableQuantity = count(line.refundableQuantity)
          if (
            refundedQuantity + reservedQuantity > paidQuantity ||
            refundableQuantity > paidQuantity - refundedQuantity - reservedQuantity
          )
            return fail()
          return {
            orderItemId: id(line.orderItemId),
            name: nonempty(line.name),
            paidQuantity,
            refundedQuantity,
            reservedQuantity,
            refundableQuantity,
            paidUnitAmount: money(line.paidUnitAmount),
            paidLineAmount: money(line.paidLineAmount),
          }
        }),
        line => line.orderItemId,
      )
      return {
        ...summary(row),
        id: id(row.id),
        currencyCode: currency(row.currencyCode),
        isTest: flag(row.isTest),
        canCreate: flag(row.canCreate),
        blockedCode: nullableText(row.blockedCode),
        lines,
      }
    }),
    payment => payment.id,
  )
  const refunds = unique(
    list(row.refunds).map(value => parseManagerRefundOperation(value, restaurantId, orderId)),
    operation => operation.id,
  )
  if (
    refunds.some(
      operation =>
        operation.tableSessionId !== tableSessionId ||
        !payments.some(
          payment =>
            payment.id === operation.sourcePaymentId &&
            payment.currencyCode === operation.currencyCode &&
            payment.isTest === operation.isTest,
        ),
    )
  )
    return fail()
  return { restaurantId, orderId, tableSessionId, capability, payments, refunds }
}
export function parseManagerRefundQuote(
  value: unknown,
  orderId: number,
  sourcePaymentId: number,
  selected: RefundItems,
): ManagerRefundQuote {
  const row = obj(value)
  const items = resultItems(row.items)
  const amount = money(row.amount)
  const signature = (values: RefundItems) =>
    JSON.stringify(
      [...values]
        .sort((a, b) => a.orderItemId - b.orderItemId)
        .map(item => [item.orderItemId, item.quantity]),
    )
  if (
    !items.length ||
    items.length > 100 ||
    amount <= 0 ||
    id(row.orderId) !== orderId ||
    id(row.sourcePaymentId) !== sourcePaymentId ||
    signature(items) !== signature(selected) ||
    items.reduce((sum, item) => sum + refundCents(item.amount), 0) !== refundCents(amount)
  )
    return fail()
  return {
    orderId,
    sourcePaymentId,
    amount,
    currencyCode: currency(row.currencyCode),
    isTest: flag(row.isTest),
    quoteFingerprint: nonempty(row.quoteFingerprint),
    items,
  }
}

export { id as requireRefundEntityId, requestId as requireRefundRequestId, fail as invalidRefundResponse }

export type { RefundItems } from './types/RefundItems'
export type { RefundSummary } from './types/RefundSummary'
export type { RefundPayment } from './types/RefundPayment'
export type { ManagerRefundOperation } from './types/ManagerRefundOperation'
export type { ManagerRefundContext } from './types/ManagerRefundContext'
export type { ManagerRefundQuote } from './types/ManagerRefundQuote'
export type { CreateManagerRefund } from './types/CreateManagerRefund'
