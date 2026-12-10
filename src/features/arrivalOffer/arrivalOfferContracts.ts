import { fail, object, offerId, offerRevision, text, nullableText, flag, money, sameMoney, date, uuid, list } from './arrivalOfferValues'
import type { ArrivalOfferLine } from './types/ArrivalOfferLine'
import type { ArrivalOfferSnapshot } from './types/ArrivalOfferSnapshot'
import type { ArrivalConsent } from './types/ArrivalConsent'
import type { ArrivalOfferContext } from './types/ArrivalOfferContext'
import type { ArrivalQuoteRequest } from './types/ArrivalQuoteRequest'
import type { ArrivalConsentRequest } from './types/ArrivalConsentRequest'

export function parseArrivalOffer(value: unknown): ArrivalOfferSnapshot {
  const r = object(value)
  const items = list<ArrivalOfferLine>(r.items, value => {
    const l = object(value), availability = text(l.availability)
    if (!['available', 'unavailable', 'notOnSale'].includes(availability)) return fail()
    const row = { itemId: offerId(l.itemId), name: text(l.name), currentName: nullableText(l.currentName), quantity: offerId(l.quantity), note: nullableText(l.note), initialUnitPrice: money(l.initialUnitPrice), currentUnitPrice: l.currentUnitPrice === null ? null : money(l.currentUnitPrice), availability: availability as ArrivalOfferLine['availability'], excludedByCustomer: flag(l.excludedByCustomer), included: flag(l.included), lineAmount: l.lineAmount === null ? null : money(l.lineAmount) }
    if (availability === 'notOnSale' ? row.currentName !== null || row.currentUnitPrice !== null : !row.currentName?.trim() || row.currentUnitPrice === null) return fail()
    if (!row.name.trim() || row.included !== (availability === 'available' && !row.excludedByCustomer) || availability === 'notOnSale' && row.currentName !== null || !row.included && row.lineAmount !== null || row.included && (row.currentUnitPrice === null || !row.currentName?.trim() || row.lineAmount === null || !sameMoney(row.lineAmount, row.currentUnitPrice * row.quantity))) return fail()
    return row
  }, l => l.itemId)
  const total = money(r.total), initialIncludedTotal = money(r.initialIncludedTotal), priceDifference = money(r.priceDifference, true)
  if (!sameMoney(total, items.reduce((n, l) => n + (l.included ? l.lineAmount! : 0), 0)) || !sameMoney(initialIncludedTotal, items.reduce((n, l) => n + (l.included ? l.initialUnitPrice * l.quantity : 0), 0)) || !sameMoney(priceDifference, total - initialIncludedTotal)) return fail()
  return { id: offerId(r.id), revision: offerRevision(r.revision), selectionRevision: offerRevision(r.selectionRevision), createdAt: date(r.createdAt), termsCurrent: flag(r.termsCurrent), items, total, initialIncludedTotal, priceDifference }
}
export function parseArrivalConsent(value: unknown): ArrivalConsent {
  const r = object(value)
  const items = list(r.items, value => { const l = object(value); const line = { itemId: offerId(l.itemId), name: text(l.name), quantity: offerId(l.quantity), note: nullableText(l.note), unitPrice: money(l.unitPrice), lineAmount: money(l.lineAmount) }; return line.name.trim() && sameMoney(line.lineAmount, line.quantity * line.unitPrice) ? line : fail() }, l => l.itemId)
  const total = money(r.total)
  if (!items.length || !sameMoney(total, items.reduce((n, l) => n + l.lineAmount, 0))) return fail()
  return { id: offerId(r.id), requestId: uuid(r.requestId), offerId: offerId(r.offerId), offerRevision: offerRevision(r.offerRevision), selectionRevision: offerRevision(r.selectionRevision), acceptedAt: date(r.acceptedAt), actorUserId: offerId(r.actorUserId), total, items }
}
export function consentMatchesOffer(consent: ArrivalConsent, offer: ArrivalOfferSnapshot) {
  const expected = offer.items.filter(l => l.included).map(l => ({ itemId: l.itemId, name: l.currentName!, quantity: l.quantity, note: l.note, unitPrice: l.currentUnitPrice!, lineAmount: l.lineAmount! }))
  const signature = (items: ArrivalConsent['items']) => JSON.stringify([...items].sort((a, b) => a.itemId - b.itemId))
  return consent.offerId === offer.id && consent.offerRevision === offer.revision && consent.selectionRevision === offer.selectionRevision && sameMoney(consent.total, offer.total) && signature(consent.items) === signature(expected)
}
export function parseArrivalContext(value: unknown, restaurantId: number, reservationId: number, customerUserId?: string): ArrivalOfferContext {
  const r = object(value)
  if (offerId(r.restaurantId) !== restaurantId || offerId(r.reservationId) !== reservationId || r.canConvertToOrder !== false) return fail()
  const result = { restaurantId, reservationId, selectionRevision: offerRevision(r.selectionRevision, true), arrivalConfirmed: flag(r.arrivalConfirmed), available: flag(r.available), canRequestQuote: flag(r.canRequestQuote), canConsent: flag(r.canConsent), canConvertToOrder: false as const, unavailableReasonCode: nullableText(r.unavailableReasonCode), offer: r.offer === null ? null : parseArrivalOffer(r.offer), consent: r.consent === null ? null : parseArrivalConsent(r.consent), consentCurrent: flag(r.consentCurrent) }
  const offer = result.offer, consent = result.consent
  if (consent) validateArrivalConsentActor(consent, customerUserId)
  const currentOffer = Boolean(offer?.termsCurrent && offer.selectionRevision === result.selectionRevision)
  if (!result.arrivalConfirmed && (offer || consent || result.available || result.canConsent || result.canRequestQuote || result.consentCurrent)) return fail()
  if (result.available && (!result.arrivalConfirmed || result.selectionRevision === 0)) return fail()
  if (offer && (offer.selectionRevision > result.selectionRevision || offer.termsCurrent && !currentOffer)) return fail()
  if (consent && (!offer || consent.offerRevision > offer.revision || consent.selectionRevision > result.selectionRevision)) return fail()
  if (result.canRequestQuote && !result.available) return fail()
  if (result.canConsent && (!offer || result.consentCurrent || !result.available || !currentOffer || !offer.items.some(line => line.included))) return fail()
  if (result.consentCurrent && (!offer || !consent || !result.available || !currentOffer || !consentMatchesOffer(consent, offer))) return fail()
  return result
}
export function parseArrivalQuoteRequest(value: unknown): ArrivalQuoteRequest {
  const r = object(value)
  const excludedItemIds = list(r.excludedItemIds, offerId, v => v).sort((a, b) => a - b)
  return { requestId: uuid(r.requestId), expectedSelectionRevision: offerRevision(r.expectedSelectionRevision), expectedOfferRevision: offerRevision(r.expectedOfferRevision, true), excludedItemIds }
}
export function parseArrivalConsentRequest(value: unknown): ArrivalConsentRequest {
  const r = object(value)
  if (r.accepted !== true) return fail()
  return { requestId: uuid(r.requestId), offerId: offerId(r.offerId), expectedOfferRevision: offerRevision(r.expectedOfferRevision), accepted: true }
}
export function parseArrivalConsentHistory(value: unknown, customerUserId?: string) {
  const r = object(value), items = list(r.items, value => { const h = object(value); return { consent: parseArrivalConsent(h.consent), isCurrent: flag(h.isCurrent) } }, h => h.consent.id)
  for (const row of items) validateArrivalConsentActor(row.consent, customerUserId)
  const totalCount = offerRevision(r.totalCount, true), totalPages = offerRevision(r.totalPages, true)
  if (items.length > totalCount || items.filter(h => h.isCurrent).length > 1) return fail()
  return { items, totalCount, totalPages, pageIndex: offerId(r.pageIndex), hasNextPage: flag(r.hasNextPage), hasPreviousPage: flag(r.hasPreviousPage) }
}

export function validateArrivalConsentActor(consent: ArrivalConsent, customerUserId?: string) {
  if (customerUserId !== undefined && String(consent.actorUserId) !== customerUserId) return fail()
}
