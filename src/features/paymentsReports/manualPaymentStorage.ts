import { manualPaymentUuid, parseManualPaymentRequest } from './manualPaymentApi'
import type { ManualPaymentScope } from './types/ManualPaymentScope'
import type { ManualPaymentPointer } from './types/ManualPaymentPointer'
import type { ManualPaymentRequest } from './types/ManualPaymentRequest'
import type { ManualPaymentPending } from './types/ManualPaymentPending'

export const manualPaymentStorageKey = (scope: ManualPaymentScope) => `ecafe.manual-payment.v1:${encodeURIComponent(scope.userId)}:${scope.restaurantId}:${scope.tableSessionId}`
const privateKey = (scope: ManualPaymentScope) => `${manualPaymentStorageKey(scope)}:${encodeURIComponent(scope.loginSessionId)}`
const invalid = (): never => { throw Error('Manual payment recovery unavailable') }
function pointer(value: unknown): ManualPaymentPointer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  const row = value as Record<string, unknown>
  if (Object.keys(row).sort().join(',') !== 'billFingerprint,requestId' || typeof row.billFingerprint !== 'string' || !/^[0-9a-f]{64}$/i.test(row.billFingerprint)) return invalid()
  return { requestId: manualPaymentUuid(row.requestId), billFingerprint: row.billFingerprint }
}
export function readManualPaymentPending(scope: ManualPaymentScope): ManualPaymentPending | null {
  const shared = localStorage.getItem(manualPaymentStorageKey(scope)), own = sessionStorage.getItem(privateKey(scope))
  if (!shared) {
    if (!own) return null
    const body = parseManualPaymentRequest(JSON.parse(own))
    return { pointer: { requestId: body.requestId, billFingerprint: body.billFingerprint }, body }
  }
  const saved = pointer(JSON.parse(shared)), body = own ? parseManualPaymentRequest(JSON.parse(own)) : null
  if (body && (body.requestId !== saved.requestId || body.billFingerprint !== saved.billFingerprint)) return invalid()
  return { pointer: saved, body }
}
export function ownsManualPaymentPending(scope: ManualPaymentScope, pending: ManualPaymentPending): boolean {
  const current = readManualPaymentPending(scope)
  return JSON.stringify(current) === JSON.stringify(pending)
}
export function storeManualPaymentPending(scope: ManualPaymentScope, value: ManualPaymentRequest): ManualPaymentPending {
  if (!scope.current() || readManualPaymentPending(scope)) return invalid()
  const body = parseManualPaymentRequest(value), saved = { requestId: body.requestId, billFingerprint: body.billFingerprint }
  sessionStorage.setItem(privateKey(scope), JSON.stringify(body))
  localStorage.setItem(manualPaymentStorageKey(scope), JSON.stringify(saved))
  const pending = { pointer: saved, body }
  if (!ownsManualPaymentPending(scope, pending)) return invalid()
  return pending
}
export function clearManualPaymentPending(scope: ManualPaymentScope, pending: ManualPaymentPending) {
  if (!scope.current() || !ownsManualPaymentPending(scope, pending)) return invalid()
  const previousShared = localStorage.getItem(manualPaymentStorageKey(scope))
  sessionStorage.removeItem(privateKey(scope))
  const shared = localStorage.getItem(manualPaymentStorageKey(scope))
  if (!previousShared) { if (shared) return invalid(); return }
  if (!shared || JSON.stringify(pointer(JSON.parse(shared))) !== JSON.stringify(pending.pointer)) return invalid()
  localStorage.removeItem(manualPaymentStorageKey(scope))
}
export function withManualPaymentLock<T>(scope: ManualPaymentScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) return Promise.reject(Error('Manual payment recovery unavailable'))
  return navigator.locks.request(manualPaymentStorageKey(scope), { ifAvailable: true }, async lock => {
    if (!lock || !scope.current()) return invalid()
    return work()
  })
}
