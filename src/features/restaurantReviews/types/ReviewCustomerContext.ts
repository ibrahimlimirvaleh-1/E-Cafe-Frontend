import type { ReviewPage } from './ReviewPage'
import type { ReviewVisit } from './ReviewVisit'
export type ReviewCustomerContext = { canInteract: boolean; maxCommentLength: number; visits: ReviewPage<ReviewVisit> }
