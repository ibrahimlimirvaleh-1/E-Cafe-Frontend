import { parseArrivalContext, parseArrivalConsent, consentMatchesOffer, validateArrivalConsentActor } from './arrivalOfferContracts'
import { fail, object, uuid, offerId, offerRevision } from './arrivalOfferValues'
import type { ArrivalOfferContext } from './types/ArrivalOfferContext'
import type { ArrivalOfferSnapshot } from './types/ArrivalOfferSnapshot'
import type { ArrivalQuoteRequest } from './types/ArrivalQuoteRequest'
import type { ArrivalConsentRequest } from './types/ArrivalConsentRequest'
import type { ArrivalQuoteReceipt } from './types/ArrivalQuoteReceipt'
import type { ArrivalConsentReceipt } from './types/ArrivalConsentReceipt'
import type { ArrivalConsent } from './types/ArrivalConsent'

// The applied immutable operation must exist in the current ledger, even when it is no longer current.
function currentOfferForApplied(context: ArrivalOfferContext, id: number, revision: number): ArrivalOfferSnapshot {
  const current = context.offer
  if (!current || current.revision < revision || (current.revision === revision) !== (current.id === id)) return fail()
  return current
}
function consentSignature(consent: ArrivalConsent) {
  return JSON.stringify({ ...consent, items: [...consent.items].sort((a, b) => a.itemId - b.itemId) })
}
export function parseArrivalQuoteReceipt(value: unknown, restaurantId: number, reservationId: number, body: ArrivalQuoteRequest, customerUserId?: string): ArrivalQuoteReceipt {
  const row = object(value), result = { requestId: uuid(row.requestId), appliedOfferId: offerId(row.appliedOfferId), appliedOfferRevision: offerRevision(row.appliedOfferRevision), context: parseArrivalContext(row.context, restaurantId, reservationId, customerUserId) }
  const current = currentOfferForApplied(result.context, result.appliedOfferId, result.appliedOfferRevision)
  if (result.requestId !== body.requestId || result.appliedOfferRevision !== body.expectedOfferRevision + 1) return fail()
  if (current.revision === result.appliedOfferRevision && (current.selectionRevision !== body.expectedSelectionRevision || JSON.stringify(current.items.filter(line => line.excludedByCustomer).map(line => line.itemId).sort((a, b) => a - b)) !== JSON.stringify([...body.excludedItemIds].sort((a, b) => a - b)))) return fail()
  return result
}
export function parseArrivalConsentReceipt(value: unknown, restaurantId: number, reservationId: number, body: ArrivalConsentRequest, userId: string, review?: ArrivalOfferSnapshot): ArrivalConsentReceipt {
  const row = object(value), consent = parseArrivalConsent(row.consent)
  validateArrivalConsentActor(consent, userId)
  if (uuid(row.requestId) !== body.requestId || consent.requestId !== body.requestId || consent.offerId !== body.offerId || consent.offerRevision !== body.expectedOfferRevision || review && !consentMatchesOffer(consent, review)) return fail()
  const context = parseArrivalContext(row.context, restaurantId, reservationId, userId)
  currentOfferForApplied(context, consent.offerId, consent.offerRevision)
  const latest = context.consent
  if (!latest || latest.offerRevision < consent.offerRevision || latest.offerRevision === consent.offerRevision && consentSignature(latest) !== consentSignature(consent)) return fail()
  return { requestId: body.requestId, consent, context }
}
