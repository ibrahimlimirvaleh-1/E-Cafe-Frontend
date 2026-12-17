import type { ReviewOperationKind } from './ReviewOperationKind'
export type ReviewReceipt = { requestId: string; kind: ReviewOperationKind; restaurantId: number; visitId: number; reviewId: number; appliedAt: string }
