import type { ArrivalQuoteRequest } from './ArrivalQuoteRequest'
import type { ArrivalConsentRequest } from './ArrivalConsentRequest'
import type { ArrivalOfferSnapshot } from './ArrivalOfferSnapshot'
export type ArrivalOfferIntent = { kind: 'quote'; body: ArrivalQuoteRequest; purpose?: 'initial' | 'remove' | 'recheck' } | { kind: 'consent'; body: ArrivalConsentRequest; review: ArrivalOfferSnapshot }
