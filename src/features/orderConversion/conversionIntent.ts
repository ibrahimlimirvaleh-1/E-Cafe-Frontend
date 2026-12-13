import { parseConversionRequest } from './conversionContracts'
import type { ConversionScope } from './types/ConversionScope'
import type { ConversionRequest } from './types/ConversionRequest'
import { ConversionRecoveryError } from './ConversionRecoveryError'
export const conversionKey = (s: ConversionScope) => `ecafe.order-conversion.v1:${s.userId}:${s.restaurantId}:${s.reservationId}`
export const dispatchKey = (s: ConversionScope) => conversionKey(s) + ':send'
export function readConversionIntent(s: ConversionScope) { try { const raw = localStorage.getItem(conversionKey(s)); return raw === null ? null : parseConversionRequest(JSON.parse(raw)) } catch { throw new ConversionRecoveryError('storageUnavailable') } }
export function storeConversionIntent(s: ConversionScope, body: ConversionRequest) {
  const checked = parseConversionRequest(body), previous = readConversionIntent(s)
  if (previous && JSON.stringify(previous) !== JSON.stringify(checked)) throw new ConversionRecoveryError('busy')
  try { localStorage.setItem(conversionKey(s), JSON.stringify(checked)) } catch { throw new ConversionRecoveryError('storageUnavailable') }
}
export function clearConversionIntent(s: ConversionScope, requestId: string) { if (readConversionIntent(s)?.requestId === requestId) localStorage.removeItem(conversionKey(s)) }
export async function withConversionLock<T>(s: ConversionScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) throw new ConversionRecoveryError('storageUnavailable')
  return navigator.locks.request(conversionKey(s), { ifAvailable: true }, lock => { if (!lock) throw new ConversionRecoveryError('busy'); return work() })
}
