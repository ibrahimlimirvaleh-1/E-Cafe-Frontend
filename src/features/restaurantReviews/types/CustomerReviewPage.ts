import type { ReviewPage } from './ReviewPage'
import type { ReviewVisit } from './ReviewVisit'
export type CustomerReviewPage = ReviewPage<ReviewVisit> & { canInteract: boolean; maxCommentLength: number }
