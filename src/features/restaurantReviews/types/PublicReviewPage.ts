import type { PublicReview } from './PublicReview'
import type { ReviewPage } from './ReviewPage'
import type { ReviewSummaryData } from './ReviewSummaryData'
export type PublicReviewPage = ReviewPage<PublicReview> & { summary: ReviewSummaryData }
