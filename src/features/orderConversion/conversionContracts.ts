import { orderStatusId } from '../../shared/lib/orderStatus'
import { parseArrivalConsent } from '../arrivalOffer/arrivalOfferContracts'
import { offerId as id, offerRevision as revision, object, text, nullableText, flag, money, sameMoney, date, uuid, list } from '../arrivalOffer/arrivalOfferValues'
import { i18n } from '../../shared/i18n/i18n'
import type { ConversionOrder } from './types/ConversionOrder'
import type { ConversionContext } from './types/ConversionContext'
import type { ConversionRequest } from './types/ConversionRequest'
import type { ConversionReceipt } from './types/ConversionReceipt'
import type { OrderConversion } from './types/OrderConversion'
const waiterOrderSourceId = 2
const fail = (): never => { throw new Error(i18n.t('ui.orderConversion.invalidResponse')) }
const nullableDate = (v: unknown) => v === null ? null : date(v)
export function parseConversionRequest(value: unknown): ConversionRequest {
  const r = object(value)
  return { requestId: uuid(r.requestId), expectedTableSessionId: id(r.expectedTableSessionId), expectedSelectionRevision: revision(r.expectedSelectionRevision), offerId: id(r.offerId), expectedOfferRevision: revision(r.expectedOfferRevision), consentId: id(r.consentId) }
}
export function parseConversionOrder(value: unknown, restaurantId: number, reservationId: number, sessionId: number): ConversionOrder {
  const r = object(value)
  const items = list(r.items, value => {
    const l = object(value), quantity = id(l.quantity), cancelledQuantity = l.cancelledQuantity === undefined ? 0 : revision(l.cancelledQuantity, true), unitPrice = money(l.unitPrice), lineTotal = money(l.lineTotal)
    if (cancelledQuantity > quantity || !sameMoney(lineTotal, (quantity - cancelledQuantity) * unitPrice)) return fail()
    const name = text(l.name); if (!name.trim()) return fail()
    return { id: id(l.id), itemId: id(l.itemId), name, quantity, cancelledQuantity, unitPrice, lineTotal, note: nullableText(l.note) }
  }, l => l.id)
  const order = { id: id(r.id), restaurantId: id(r.restaurantId), tableId: id(r.tableId), tableSessionId: id(r.tableSessionId), reservationId: id(r.reservationId), waiterUserId: id(r.waiterUserId), sourceId: id(r.sourceId), statusId: id(r.statusId), openedAt: date(r.openedAt), sentToKitchenAt: nullableDate(r.sentToKitchenAt), cancelledAt: nullableDate(r.cancelledAt), subtotal: money(r.subtotal), items }
  if (order.restaurantId !== restaurantId || order.reservationId !== reservationId || order.tableSessionId !== sessionId || order.sourceId !== waiterOrderSourceId || !items.length || new Set(items.map(l => l.itemId)).size !== items.length || !sameMoney(order.subtotal, items.reduce((n, l) => n + l.lineTotal, 0))) return fail()
  return order
}
export function parseConversionContext(value: unknown, restaurantId: number, reservationId: number, customerUserId?: string): ConversionContext {
  const r = object(value)
  if (id(r.restaurantId) !== restaurantId || id(r.reservationId) !== reservationId) return fail()
  let conversion: OrderConversion | null = null
  if (r.conversion !== null) {
    const c = object(r.conversion), sessionId = id(c.tableSessionId), accepted = parseArrivalConsent(c.accepted), order = parseConversionOrder(c.order, restaurantId, reservationId, sessionId)
    if (id(c.reservationId) !== reservationId || customerUserId && String(accepted.actorUserId) !== customerUserId) return fail()
    if (order.items.length !== accepted.items.length || accepted.items.some(l => { const saved = order.items.find(o => o.itemId === l.itemId); return !saved || saved.name !== l.name || saved.quantity !== l.quantity || saved.note !== l.note || !sameMoney(saved.unitPrice, l.unitPrice) })) return fail()
    conversion = { id: id(c.id), reservationId, requestId: uuid(c.requestId), createdAt: date(c.createdAt), actorUserId: id(c.actorUserId), tableSessionId: sessionId, accepted, order }
  }
  const candidateConsent = r.candidateConsent === null ? null : parseArrivalConsent(r.candidateConsent)
  const result = { reservationId, restaurantId, tableSessionId: r.tableSessionId === null ? null : id(r.tableSessionId), canConvert: flag(r.canConvert), unavailableReasonCode: nullableText(r.unavailableReasonCode), candidateConsent, conversion, canSendToKitchen: flag(r.canSendToKitchen) }
  if (customerUserId && candidateConsent && String(candidateConsent.actorUserId) !== customerUserId) return fail()
  if (conversion && (result.canConvert || candidateConsent || result.tableSessionId !== conversion.tableSessionId)) return fail()
  if (result.canConvert && (!candidateConsent || !result.tableSessionId)) return fail()
  if (result.canSendToKitchen) {
    if (!conversion) return fail()
    const order = conversion.order
    if (order.statusId !== orderStatusId.created || order.sentToKitchenAt || order.cancelledAt ||
        !order.items.some(line => line.quantity > line.cancelledQuantity)) return fail()
  }
  return result
}
export function parseConversionReceipt(value: unknown, restaurantId: number, reservationId: number, body: ConversionRequest, waiterUserId: string): ConversionReceipt {
  const r = object(value), requestId = uuid(r.requestId), isReplay = flag(r.isReplay), context = parseConversionContext(r.context, restaurantId, reservationId), saved = context.conversion
  if (requestId !== body.requestId || !saved) return fail()
  if (!isReplay || saved.requestId === body.requestId) {
    if (saved.tableSessionId !== body.expectedTableSessionId || saved.accepted.selectionRevision !== body.expectedSelectionRevision || saved.accepted.offerId !== body.offerId || saved.accepted.offerRevision !== body.expectedOfferRevision || saved.accepted.id !== body.consentId) return fail()
  }
  if (!isReplay && (saved.requestId !== body.requestId || String(saved.actorUserId) !== waiterUserId)) return fail()
  return { requestId, isReplay, context }
}
