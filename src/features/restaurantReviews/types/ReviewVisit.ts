import type { OwnReview } from './OwnReview'
export type ReviewVisit = { visitId: number; openedAt: string; closedAt: string | null; eligibilityCode: 'Eligible' | 'AccountOpen' | 'ServiceNotReceived' | 'AlreadyReviewed'; canCreate: boolean; version: number; awaitingAdminReview: boolean; review: OwnReview | null }
