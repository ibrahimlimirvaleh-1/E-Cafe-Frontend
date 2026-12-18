import type { ReviewPage } from './ReviewPage'
import type { ReviewSummaryData } from './ReviewSummaryData'
import type { ManagerProfileReview } from './ManagerProfileReview'

export type ManagerProfileReviewPage = ReviewPage<ManagerProfileReview> & { summary: ReviewSummaryData; managementError: boolean }
