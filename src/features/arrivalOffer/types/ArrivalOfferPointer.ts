import type { ArrivalQuoteRequest } from './ArrivalQuoteRequest'
import type { ArrivalConsentRequest } from './ArrivalConsentRequest'
export type ArrivalOfferPointer = { kind: 'quote'; body: ArrivalQuoteRequest } | { kind: 'consent'; body: ArrivalConsentRequest }
