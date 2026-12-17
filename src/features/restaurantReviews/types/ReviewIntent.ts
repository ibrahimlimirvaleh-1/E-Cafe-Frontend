import type { ReviewOperationKind } from './ReviewOperationKind'
export type ReviewIntent = { requestId: string; kind: ReviewOperationKind; restaurantId: number; targetId: number; expectedVersion?: number; rating?: number; comment?: string | null; liked?: boolean; body?: string; reason?: string; restricted?: boolean }
