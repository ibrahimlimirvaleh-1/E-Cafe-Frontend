import type { ArrivalOfferLine } from './ArrivalOfferLine'
export type ArrivalOfferSnapshot = { id: number; revision: number; selectionRevision: number; createdAt: string; termsCurrent: boolean; items: ArrivalOfferLine[]; total: number; initialIncludedTotal: number; priceDifference: number }
