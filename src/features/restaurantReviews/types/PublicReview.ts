import type { ReviewReplyData } from './ReviewReplyData'
export type PublicReview = { id: number; authorName: string; rating: number; comment: string | null; createdAt: string; editedAt: string | null; likeCount: number; reply: ReviewReplyData | null }
