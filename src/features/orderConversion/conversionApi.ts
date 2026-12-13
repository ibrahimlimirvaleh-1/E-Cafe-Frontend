import { httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import { parseConversionContext, parseConversionOrder, parseConversionReceipt, parseConversionRequest } from './conversionContracts'
import { offerId as id } from '../arrivalOffer/arrivalOfferValues'
import type { ConversionScope } from './types/ConversionScope'
import type { ConversionRequest } from './types/ConversionRequest'
import type { OrderConversion } from './types/OrderConversion'
const service = (s: ConversionScope) => `/restaurants/${id(s.restaurantId)}/service/reservations/${id(s.reservationId)}/order-conversion`
const readPath = (s: ConversionScope, viewer: 'customer' | 'restaurant' | 'waiter') => viewer === 'waiter' ? service(s) : viewer === 'customer' ? `/reservations/${id(s.reservationId)}/order-conversion` : `/restaurants/${id(s.restaurantId)}/reservations/${id(s.reservationId)}/order-conversion`
async function request(path: string, signal: AbortSignal, body?: ConversionRequest) {
  signal.throwIfAborted()
  const result = await httpClient<unknown>(path, { signal, cache: 'no-store', sessionEffects: 'none', ...(body ? { method: 'POST', skipAuthRefresh: true, body: JSON.stringify(body) } : {}) })
  signal.throwIfAborted(); return result.data
}
export const conversionApi = {
  get: async (s: ConversionScope, viewer: 'customer' | 'restaurant' | 'waiter', signal: AbortSignal) => parseConversionContext(await request(readPath(s, viewer), signal), s.restaurantId, s.reservationId, viewer === 'customer' ? s.userId : undefined),
  create: async (s: ConversionScope, body: ConversionRequest, signal: AbortSignal) => { const checked = parseConversionRequest(body); return parseConversionReceipt(await request(service(s), signal, checked), s.restaurantId, s.reservationId, checked, s.userId) },
  recover: async (s: ConversionScope, body: ConversionRequest, signal: AbortSignal) => { const checked = parseConversionRequest(body); return parseConversionReceipt(await request(service(s) + '/requests/' + checked.requestId, signal), s.restaurantId, s.reservationId, checked, s.userId) },
  send: async (s: ConversionScope, saved: OrderConversion, signal: AbortSignal) => {
    signal.throwIfAborted()
    const result = await httpClient<unknown>(endpoints.tableSessions.sendOrderToKitchen(String(s.restaurantId), saved.tableSessionId, saved.order.id), { method: 'POST', signal, skipAuthRefresh: true, sessionEffects: 'none' })
    signal.throwIfAborted()
    const order = parseConversionOrder(result.data, s.restaurantId, s.reservationId, saved.tableSessionId)
    if (order.id !== saved.order.id || !order.sentToKitchenAt) throw new Error('Unverified dispatch result')
    return order
  },
}
