import type { ArrivalConsentLine } from './ArrivalConsentLine'
export type ArrivalConsent = { id: number; requestId: string; offerId: number; offerRevision: number; selectionRevision: number; acceptedAt: string; actorUserId: number; total: number; items: ArrivalConsentLine[] }
