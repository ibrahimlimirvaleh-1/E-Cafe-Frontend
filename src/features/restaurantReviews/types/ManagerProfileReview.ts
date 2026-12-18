import type { PublicReview } from './PublicReview'
import type { ManagerReview } from './ManagerReview'

export type ManagerProfileReview = { review: PublicReview; manager: ManagerReview | null }
