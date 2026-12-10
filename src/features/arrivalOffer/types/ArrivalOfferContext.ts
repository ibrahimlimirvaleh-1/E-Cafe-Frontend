import type { ArrivalOfferSnapshot } from './ArrivalOfferSnapshot'
import type { ArrivalConsent } from './ArrivalConsent'
export type ArrivalOfferContext = { reservationId: number; restaurantId: number; selectionRevision: number; arrivalConfirmed: boolean; available: boolean; canRequestQuote: boolean; canConsent: boolean; canConvertToOrder: false; unavailableReasonCode: string | null; offer: ArrivalOfferSnapshot | null; consent: ArrivalConsent | null; consentCurrent: boolean }
