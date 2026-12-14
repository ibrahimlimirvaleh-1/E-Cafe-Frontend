import { consentMatchesOffer } from '../arrivalOffer/arrivalOfferContracts'
import type { ArrivalOfferContext } from '../arrivalOffer/types/ArrivalOfferContext'
import type { CustomerOfferStatus } from './types/CustomerOfferStatus'

export function customerConsentIsCurrent(context: ArrivalOfferContext) {
  return Boolean(context.available && context.consentCurrent && context.offer?.termsCurrent && context.consent && consentMatchesOffer(context.consent, context.offer))
}
export function customerOfferStatus(context: ArrivalOfferContext, phase: string, busy: boolean, error: string): CustomerOfferStatus {
  if (phase === 'unknown') return busy ? 'saving' : 'unknown'
  if (busy) return 'saving'
  if (error && !['stale', 'comparison'].includes(phase)) return 'failed'
  if (!context.arrivalConfirmed) return 'beforeArrival'
  if (!context.available) return 'inactive'
  // A nonempty free offer is not an empty product set.
  if (context.offer && !context.offer.items.some(line => line.included)) return 'empty'
  if (phase === 'stale' || phase === 'comparison' || context.offer?.termsCurrent === false) return 'changed'
  if (phase === 'ready' && customerConsentIsCurrent(context)) return 'confirmed'
  return context.offer ? 'awaiting' : 'offerNeeded'
}
