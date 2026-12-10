import { parseArrivalQuoteRequest, parseArrivalConsentRequest, parseArrivalOffer } from './arrivalOfferContracts'
import { ArrivalOfferRecoveryError } from './ArrivalOfferRecoveryError'
import type { ArrivalOfferIntent } from './types/ArrivalOfferIntent'
import type { ArrivalOfferPointer } from './types/ArrivalOfferPointer'
import type { ArrivalOfferScope } from './types/ArrivalOfferScope'

const invalid = (): never => { throw new ArrivalOfferRecoveryError('storageUnavailable') }
const stored = <T>(read: () => T): T => { try { return read() } catch { return invalid() } }
export const arrivalOfferPointerKey = (s: ArrivalOfferScope) => `ecafe.arrival-offer.v1:${s.userId}:${s.restaurantId}:${s.reservationId}`
const intentKey = (s: ArrivalOfferScope) => arrivalOfferPointerKey(s) + ':' + s.sessionId
export function parseArrivalPointer(value: unknown): ArrivalOfferPointer {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('body' in value)) return invalid()
  if (value.kind === 'quote') return { kind: 'quote', body: parseArrivalQuoteRequest(value.body) }
  if (value.kind === 'consent') return { kind: 'consent', body: parseArrivalConsentRequest(value.body) }
  return invalid()
}
export function readArrivalPointer(s: ArrivalOfferScope): ArrivalOfferPointer | null {
  const raw = stored(() => localStorage.getItem(arrivalOfferPointerKey(s)))
  return raw === null ? null : stored(() => parseArrivalPointer(JSON.parse(raw)))
}
export function readArrivalIntent(s: ArrivalOfferScope): ArrivalOfferIntent | null {
  const raw = stored(() => sessionStorage.getItem(intentKey(s)))
  if (raw === null) return null
  return stored(() => {
    const value = JSON.parse(raw), pointer = parseArrivalPointer(value)
    if (pointer.kind === 'quote') return { ...pointer, purpose: ['initial', 'remove', 'recheck'].includes(value.purpose) ? value.purpose : 'recheck' }
    const review = parseArrivalOffer(value.review)
    if (review.id !== pointer.body.offerId || review.revision !== pointer.body.expectedOfferRevision) return invalid()
    return { ...pointer, review }
  })
}
export function storeArrivalIntent(s: ArrivalOfferScope, value: ArrivalOfferIntent) {
  const pointer = parseArrivalPointer(value), prior = readArrivalPointer(s)
  if (!s.sessionId || prior && JSON.stringify(prior) !== JSON.stringify(pointer)) return invalid()
  const checked = value.kind === 'consent' ? { ...pointer, review: parseArrivalOffer(value.review) } : { ...pointer, purpose: value.purpose }
  stored(() => { sessionStorage.setItem(intentKey(s), JSON.stringify(checked)); localStorage.setItem(arrivalOfferPointerKey(s), JSON.stringify(pointer)) })
}
export function clearArrivalIntent(s: ArrivalOfferScope, id: string) {
  if (readArrivalPointer(s)?.body.requestId === id) stored(() => localStorage.removeItem(arrivalOfferPointerKey(s)))
  if (readArrivalIntent(s)?.body.requestId === id) stored(() => sessionStorage.removeItem(intentKey(s)))
}
export async function withArrivalOfferLock<T>(s: ArrivalOfferScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) return invalid()
  return navigator.locks.request(arrivalOfferPointerKey(s), { ifAvailable: true }, async lock => { if (!lock) throw new ArrivalOfferRecoveryError('busy'); return work() })
}
