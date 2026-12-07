import type { ManagerRefundPointer } from './types/ManagerRefundPointer'
import type { ManagerRefundScope } from './types/ManagerRefundScope'
import { ManagerRefundRecoveryError } from './ManagerRefundRecoveryError'
import { refundCents, validRefundRequestId, type CreateManagerRefund } from './managerRefundContracts'

const prefix = 'ecafe.managerRefund.v1'

export const managerRefundPointerKey = (scope: ManagerRefundScope, paymentId: number) =>
  `${prefix}:${scope.userId}:${scope.restaurantId}:${scope.orderId}:${paymentId}`
const bodyKey = (scope: ManagerRefundScope, paymentId: number) =>
  `${managerRefundPointerKey(scope, paymentId)}:${scope.sessionId}`
function invalid(): never {
  throw new ManagerRefundRecoveryError('invalid')
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid()
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
}
export function parseManagerRefundPointer(value: unknown, paymentId: number): ManagerRefundPointer {
  const row = object(value)
  if (
    row.version !== 1 ||
    !validRefundRequestId(row.requestId) ||
    row.sourcePaymentId !== paymentId ||
    refundCents(row.expectedAmount) <= 0
  )
    return invalid()
  return {
    version: 1,
    requestId: row.requestId,
    sourcePaymentId: paymentId,
    expectedAmount: row.expectedAmount as number,
  }
}
export function parseManagerRefundIntent(value: unknown, paymentId: number): CreateManagerRefund {
  const row = object(value)
  const pointer = parseManagerRefundPointer({ ...row, version: 1 }, paymentId)
  if (
    typeof row.reason !== 'string' ||
    row.reason.trim().length < 3 ||
    row.reason.length > 500 ||
    typeof row.managerNote !== 'string' ||
    row.managerNote.trim().length < 3 ||
    row.managerNote.length > 500 ||
    typeof row.quoteFingerprint !== 'string' ||
    !row.quoteFingerprint.trim() ||
    row.quoteFingerprint.length > 2048 ||
    !Array.isArray(row.items) ||
    !row.items.length ||
    row.items.length > 100
  )
    return invalid()
  const items = row.items.map(value => {
    const item = object(value)
    return positive(item.orderItemId) && positive(item.quantity)
      ? { orderItemId: item.orderItemId, quantity: item.quantity }
      : invalid()
  })
  if (new Set(items.map(item => item.orderItemId)).size !== items.length) return invalid()
  return {
    requestId: pointer.requestId,
    sourcePaymentId: paymentId,
    expectedAmount: pointer.expectedAmount,
    quoteFingerprint: row.quoteFingerprint,
    reason: row.reason,
    managerNote: row.managerNote,
    items,
  }
}
export function readManagerRefundPointer(scope: ManagerRefundScope, paymentId: number) {
  const raw = localStorage.getItem(managerRefundPointerKey(scope, paymentId))
  return raw === null
    ? null
    : raw.length <= 2048
      ? parseManagerRefundPointer(JSON.parse(raw), paymentId)
      : invalid()
}
export function readManagerRefundIntent(scope: ManagerRefundScope, paymentId: number) {
  const raw = sessionStorage.getItem(bodyKey(scope, paymentId))
  return raw === null
    ? null
    : raw.length <= 20000
      ? parseManagerRefundIntent(JSON.parse(raw), paymentId)
      : invalid()
}
export function storeManagerRefundIntent(scope: ManagerRefundScope, body: CreateManagerRefund) {
  const checked = parseManagerRefundIntent(body, body.sourcePaymentId)
  const previous = readManagerRefundPointer(scope, body.sourcePaymentId)
  if (previous && previous.requestId !== body.requestId) return invalid()
  sessionStorage.setItem(bodyKey(scope, body.sourcePaymentId), JSON.stringify(checked))
  localStorage.setItem(
    managerRefundPointerKey(scope, body.sourcePaymentId),
    JSON.stringify({
      version: 1,
      requestId: checked.requestId,
      sourcePaymentId: checked.sourcePaymentId,
      expectedAmount: checked.expectedAmount,
    }),
  )
}
export function clearManagerRefundIntent(scope: ManagerRefundScope, paymentId: number, requestId: string) {
  if (readManagerRefundPointer(scope, paymentId)?.requestId === requestId)
    localStorage.removeItem(managerRefundPointerKey(scope, paymentId))
  if (readManagerRefundIntent(scope, paymentId)?.requestId === requestId)
    sessionStorage.removeItem(bodyKey(scope, paymentId))
}
export async function withManagerRefundLock<T>(
  scope: ManagerRefundScope,
  paymentId: number,
  work: () => Promise<T>,
) {
  if (!navigator.locks?.request) throw new ManagerRefundRecoveryError('unsupported')
  return navigator.locks.request(
    managerRefundPointerKey(scope, paymentId),
    { ifAvailable: true },
    async lock => {
      if (!lock) throw new ManagerRefundRecoveryError('busy')
      return work()
    },
  )
}

export type { ManagerRefundScope } from './types/ManagerRefundScope'
export type { ManagerRefundPointer } from './types/ManagerRefundPointer'
export { ManagerRefundRecoveryError } from './ManagerRefundRecoveryError'
