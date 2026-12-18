import type { PublicReview } from './types/PublicReview'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ReviewSummaryData } from './types/ReviewSummaryData'
import type { ReviewPage } from './types/ReviewPage'
import type { ReviewVisit } from './types/ReviewVisit'
import type { ReviewCustomerContext } from './types/ReviewCustomerContext'
import type { ReviewReaction } from './types/ReviewReaction'
import type { ManagerReview } from './types/ManagerReview'
import type { ModerationReview } from './types/ModerationReview'
import type { ReviewReport } from './types/ReviewReport'
import type { ReviewModerationHistory } from './types/ReviewModerationHistory'
import type { ReviewHistoryPage } from './types/ReviewHistoryPage'
import type { ReviewIntent } from './types/ReviewIntent'
import type { ReviewReceipt } from './types/ReviewReceipt'
import type { ReviewOperationKind } from './types/ReviewOperationKind'
import { isReviewRating } from './reviewRating'

const invalid = (): never => { throw Error('Invalid review contract') }
export function reviewRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
}
export function reviewInteger(value: unknown, minimum = 1): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= 2147483647 ? value : invalid()
}
function text(value: unknown, nullable = false): string | null {
  if (nullable && value === null) return null
  return typeof value === 'string' ? value : invalid()
}
function requiredText(value: unknown): string { const result = text(value); return result?.trim() ? result : invalid() }
function boolean(value: unknown): boolean { return typeof value === 'boolean' ? value : invalid() }
function date(value: unknown, nullable = false): string | null {
  if (nullable && value === null) return null
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?(?:Z|\+00:00)$/.test(value) && Number.isFinite(Date.parse(value)) ? value : invalid()
}
export function reviewRating(value: unknown): number { return isReviewRating(value) ? value : invalid() }
export function reviewUuid(value: unknown): string {
  return typeof value === 'string' && value !== '00000000-0000-0000-0000-000000000000' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : invalid()
}
export function reviewSummary(value: unknown): ReviewSummaryData {
  const r = reviewRecord(value), count = reviewInteger(r.count, 0)
  const average = r.average === null ? null : typeof r.average === 'number' && Number.isFinite(r.average) && r.average >= 1 && r.average <= 5 ? r.average : invalid()
  if ((count === 0) !== (average === null)) invalid()
  return { average, count }
}
export function publicReview(value: unknown): PublicReview {
  const r = reviewRecord(value), reply = r.reply === null ? null : reviewRecord(r.reply)
  return { id: reviewInteger(r.id), authorName: requiredText(r.authorName), rating: reviewRating(r.rating), comment: text(r.comment, true), createdAt: date(r.createdAt)!, editedAt: date(r.editedAt, true), likeCount: reviewInteger(r.likeCount, 0), reply: reply ? { body: requiredText(reply.body), updatedAt: date(reply.updatedAt)!, isEdited: boolean(reply.isEdited) } : null }
}
export function reviewPage<T>(value: unknown, parse: (value: unknown) => T, id: (row: T) => number, beforeId?: number): ReviewPage<T> {
  const r = reviewRecord(value)
  if (!Array.isArray(r.items) || r.items.length > 20) invalid()
  const items = (r.items as unknown[]).map(parse), seen = new Set<number>()
  let last = beforeId ?? Infinity
  for (const row of items) { const current = id(row); if (seen.has(current) || current >= last) invalid(); seen.add(current); last = current }
  const nextBeforeId = r.nextBeforeId === null ? null : reviewInteger(r.nextBeforeId)
  if (nextBeforeId !== null && (!items.length || nextBeforeId !== last)) invalid()
  return { items, nextBeforeId }
}
export function publicReviewPage(value: unknown, beforeId?: number): PublicReviewPage {
  const r = reviewRecord(value)
  return { ...reviewPage(r, publicReview, row => row.id, beforeId), summary: reviewSummary(r.summary) }
}
function visit(value: unknown): ReviewVisit {
  const r = reviewRecord(value), own = r.review === null ? null : reviewRecord(r.review)
  if (!['Eligible', 'AccountOpen', 'ServiceNotReceived', 'AlreadyReviewed'].includes(String(r.eligibilityCode))) invalid()
  return { visitId: reviewInteger(r.visitId), openedAt: date(r.openedAt)!, closedAt: date(r.closedAt, true), eligibilityCode: r.eligibilityCode as ReviewVisit['eligibilityCode'], canCreate: boolean(r.canCreate), version: reviewInteger(r.version, 0), awaitingAdminReview: boolean(r.awaitingAdminReview), review: own ? { id: reviewInteger(own.id), rating: reviewRating(own.rating), comment: text(own.comment, true), createdAt: date(own.createdAt)!, editedAt: date(own.editedAt, true), visibility: requiredText(own.visibility) } : null }
}
export function customerReviews(value: unknown, beforeVisitId?: number): ReviewCustomerContext {
  const r = reviewRecord(value)
  return { canInteract: boolean(r.canInteract), maxCommentLength: reviewInteger(r.maxCommentLength), visits: reviewPage(r.visits, visit, row => row.visitId, beforeVisitId) }
}
export function reviewReactions(value: unknown, requested: number[]): ReviewReaction[] {
  if (!Array.isArray(value) || value.length > 20) invalid()
  const seen = new Set<number>()
  return (value as unknown[]).map(item => { const r = reviewRecord(item), reviewId = reviewInteger(r.reviewId), isOwn = boolean(r.isOwn); if (!requested.includes(reviewId) || seen.has(reviewId)) invalid(); seen.add(reviewId); return { reviewId, liked: boolean(r.liked), version: reviewInteger(r.version, 0), likeCount: reviewInteger(r.likeCount, 0), isOwn, canLike: r.canLike === undefined ? false : boolean(r.canLike) && !isOwn, capabilityKnown: r.canLike !== undefined } })
}
export function managerReviews(value: unknown, beforeId?: number): ReviewPage<ManagerReview> {
  return reviewPage(value, value => { const r = reviewRecord(value); return { review: publicReview(r.review), replyVersion: reviewInteger(r.replyVersion, 0), canReply: boolean(r.canReply) } }, row => row.review.id, beforeId)
}
export function moderationReviews(value: unknown, beforeVisitId?: number): ReviewPage<ModerationReview> {
  return reviewPage(value, value => { const r = reviewRecord(value); return { visitId: reviewInteger(r.visitId), restaurantId: reviewInteger(r.restaurantId), version: reviewInteger(r.version, 0), isRestricted: boolean(r.isRestricted), isDeleted: boolean(r.isDeleted), review: r.review === null ? null : publicReview(r.review), reportCount: reviewInteger(r.reportCount, 0) } }, row => row.visitId, beforeVisitId)
}
export function reviewReports(value: unknown, beforeId?: number): ReviewPage<ReviewReport> {
  return reviewPage(value, value => { const r = reviewRecord(value); return { id: reviewInteger(r.id), reviewId: reviewInteger(r.reviewId), reportedByUserId: reviewInteger(r.reportedByUserId), reason: requiredText(r.reason), createdAt: date(r.createdAt)! } }, row => row.id, beforeId)
}
export function reviewLongId(value: unknown): string {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && value.length <= 19 && BigInt(value) <= 9223372036854775807n ? value : invalid()
}
export function reviewHistory(value: unknown, beforeId?: string): ReviewHistoryPage {
  const r = reviewRecord(value)
  if (!Array.isArray(r.items) || r.items.length > 20) invalid()
  let last = beforeId === undefined ? 9223372036854775808n : BigInt(reviewLongId(beforeId))
  const items: ReviewModerationHistory[] = (r.items as unknown[]).map(value => { const r = reviewRecord(value), id = reviewLongId(r.id); if (BigInt(id) >= last) invalid(); last = BigInt(id); return { id, isRestricted: boolean(r.isRestricted), reason: requiredText(r.reason), at: date(r.at)!, actorUserId: reviewInteger(r.actorUserId) } })
  const nextBeforeId = r.nextBeforeId === null ? null : reviewLongId(r.nextBeforeId)
  if (nextBeforeId !== null && (!items.length || nextBeforeId !== items.at(-1)!.id)) invalid()
  return { items, nextBeforeId }
}

const kinds: ReviewOperationKind[] = ['create', 'edit', 'delete', 'like', 'reply', 'deleteReply', 'report', 'moderate']
export function parseReviewIntent(value: unknown): ReviewIntent {
  const r = reviewRecord(value), kind = r.kind as ReviewOperationKind
  if (!kinds.includes(kind)) invalid()
  const intent: ReviewIntent = { requestId: reviewUuid(r.requestId), kind, restaurantId: reviewInteger(r.restaurantId), targetId: reviewInteger(r.targetId) }
  if (kind !== 'report') intent.expectedVersion = reviewInteger(r.expectedVersion, 0)
  if (kind === 'create' || kind === 'edit') { intent.rating = reviewRating(r.rating); intent.comment = text(r.comment, true)?.trim() || null }
  if (kind === 'like') intent.liked = boolean(r.liked)
  if (kind === 'reply') intent.body = requiredText(r.body).trim()
  if (kind === 'report' || kind === 'moderate') intent.reason = requiredText(r.reason).trim()
  if (kind === 'moderate') intent.restricted = boolean(r.restricted)
  return intent
}
export function reviewRequestBody(value: ReviewIntent): Record<string, unknown> {
  const r = parseReviewIntent(value), body: Record<string, unknown> = { requestId: r.requestId }
  if (r.kind !== 'report') body.expectedVersion = r.expectedVersion
  if (r.kind === 'create') body.visitId = r.targetId
  if (r.kind === 'create' || r.kind === 'edit') { body.rating = r.rating; body.comment = r.comment }
  if (r.kind === 'like') body.liked = r.liked
  if (r.kind === 'reply') body.body = r.body
  if (r.kind === 'report' || r.kind === 'moderate') body.reason = r.reason
  if (r.kind === 'moderate') body.restricted = r.restricted
  return body
}
export function reviewReceipt(value: unknown, intent: ReviewIntent): ReviewReceipt {
  const r = reviewRecord(value), requestId = reviewUuid(r.requestId), kind = r.kind as ReviewOperationKind
  const restaurantId = reviewInteger(r.restaurantId), visitId = reviewInteger(r.visitId), reviewId = reviewInteger(r.reviewId, kind === 'moderate' ? 0 : 1)
  if (requestId !== intent.requestId || kind !== intent.kind || restaurantId !== intent.restaurantId || (['create', 'moderate'].includes(kind) ? visitId : reviewId) !== intent.targetId) invalid()
  return { requestId, kind, restaurantId, visitId, reviewId, appliedAt: date(r.appliedAt)! }
}
