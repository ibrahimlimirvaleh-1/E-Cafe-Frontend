import { httpClient } from '../../shared/api/httpClient'
import { parseArrivalContext, parseArrivalQuoteRequest, parseArrivalConsentRequest, parseArrivalConsentHistory } from './arrivalOfferContracts'
import { parseArrivalQuoteReceipt, parseArrivalConsentReceipt } from './arrivalOfferReceiptContracts'
import { offerId } from './arrivalOfferValues'
import type { ArrivalOfferScope } from './types/ArrivalOfferScope'
import type { ArrivalQuoteRequest } from './types/ArrivalQuoteRequest'
import type { ArrivalConsentRequest } from './types/ArrivalConsentRequest'
import type { ArrivalOfferSnapshot } from './types/ArrivalOfferSnapshot'

const customer = (id: number) => `/reservations/${offerId(id)}/arrival-offer`
const readPath = (s: ArrivalOfferScope, viewer: 'customer' | 'restaurant' | 'waiter') => viewer === 'customer' ? customer(s.reservationId) : viewer === 'waiter' ? `/restaurants/${offerId(s.restaurantId)}/service/reservations/${offerId(s.reservationId)}/arrival-offer` : `/restaurants/${offerId(s.restaurantId)}/reservations/${offerId(s.reservationId)}/arrival-offer`
const options = (signal?: AbortSignal) => ({ signal, cache: 'no-store' as const, sessionEffects: 'none' as const })
async function request(path: string, init: Parameters<typeof httpClient>[1]) {
  init?.signal?.throwIfAborted()
  try { const r = await httpClient<unknown>(path, init); init?.signal?.throwIfAborted(); return r.data }
  catch (e) { init?.signal?.throwIfAborted(); throw e }
}
export const arrivalOfferApi = {
  get: async (s: ArrivalOfferScope, viewer: 'customer' | 'restaurant' | 'waiter', signal?: AbortSignal) => parseArrivalContext(await request(readPath(s, viewer), options(signal)), s.restaurantId, s.reservationId, viewer === 'customer' ? s.userId : undefined),
  quote: async (s: ArrivalOfferScope, body: ArrivalQuoteRequest, signal?: AbortSignal) => {
    const checked = parseArrivalQuoteRequest(body)
    return parseArrivalQuoteReceipt(await request(customer(s.reservationId) + '/quotes', { ...options(signal), method: 'POST', skipAuthRefresh: true, body: JSON.stringify(checked) }), s.restaurantId, s.reservationId, checked, s.userId)
  },
  consent: async (s: ArrivalOfferScope, body: ArrivalConsentRequest, review: ArrivalOfferSnapshot | undefined, signal?: AbortSignal) => {
    const checked = parseArrivalConsentRequest(body)
    return parseArrivalConsentReceipt(await request(customer(s.reservationId) + '/consents', { ...options(signal), method: 'POST', skipAuthRefresh: true, body: JSON.stringify(checked) }), s.restaurantId, s.reservationId, checked, s.userId, review)
  },
  recoverQuote: async (s: ArrivalOfferScope, body: ArrivalQuoteRequest, signal?: AbortSignal) => {
    const checked = parseArrivalQuoteRequest(body)
    return parseArrivalQuoteReceipt(await request(customer(s.reservationId) + '/quotes/requests/' + checked.requestId, options(signal)), s.restaurantId, s.reservationId, checked, s.userId)
  },
  recoverConsent: async (s: ArrivalOfferScope, body: ArrivalConsentRequest, review: ArrivalOfferSnapshot | undefined, signal?: AbortSignal) => {
    const checked = parseArrivalConsentRequest(body)
    return parseArrivalConsentReceipt(await request(customer(s.reservationId) + '/consents/requests/' + checked.requestId, options(signal)), s.restaurantId, s.reservationId, checked, s.userId, review)
  },
  history: async (s: ArrivalOfferScope, viewer: 'customer' | 'restaurant', page: number, signal?: AbortSignal) => parseArrivalConsentHistory(await request(readPath(s, viewer) + `/consents/history?pageIndex=${offerId(page)}&pageSize=20`, options(signal)), viewer === 'customer' ? s.userId : undefined),
}
