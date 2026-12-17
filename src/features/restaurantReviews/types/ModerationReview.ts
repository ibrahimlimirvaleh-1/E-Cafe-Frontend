import type { PublicReview } from './PublicReview'
export type ModerationReview = { visitId: number; restaurantId: number; version: number; isRestricted: boolean; isDeleted: boolean; review: PublicReview | null; reportCount: number }
