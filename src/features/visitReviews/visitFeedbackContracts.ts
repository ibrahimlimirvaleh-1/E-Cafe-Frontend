import { publicReview, reviewInteger, reviewPage, reviewRecord, reviewUuid } from '../restaurantReviews/reviewContracts'
import type { OwnReview } from '../restaurantReviews/types/OwnReview'
import type { VisitFeedbackAdminRow } from './types/VisitFeedbackAdminRow'
import type { VisitFeedbackCustomerContext } from './types/VisitFeedbackCustomerContext'
import type { VisitFeedbackManagementRow } from './types/VisitFeedbackManagementRow'
import type { VisitFeedbackOption } from './types/VisitFeedbackOption'
import type { VisitFeedbackReceipt } from './types/VisitFeedbackReceipt'
import type { VisitFeedbackIntent } from './types/VisitFeedbackIntent'

const invalid = (): never => { throw Error('Invalid visit review contract') }
const text = (value: unknown) => typeof value === 'string' ? value : invalid()
const nullableText = (value: unknown) => value === null ? null : text(value)
const boolean = (value: unknown) => typeof value === 'boolean' ? value : invalid()
const itemId = (value: unknown) => value === null ? null : reviewInteger(value)
export const isVisitFeedbackRating = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 5
const rating = (value: unknown) => isVisitFeedbackRating(value) ? value : invalid()

function utcDate(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?(?:Z|\+00:00)$/.test(value) && Number.isFinite(Date.parse(value))
    ? value : invalid()
}

function ownReview(value: unknown): OwnReview | null {
  if (value === null) return null
  const row = reviewRecord(value)
  return { id: reviewInteger(row.id), rating: rating(row.rating), comment: nullableText(row.comment),
    createdAt: utcDate(row.createdAt), editedAt: row.editedAt === null ? null : utcDate(row.editedAt), visibility: text(row.visibility) }
}

function option(value: unknown, service: boolean): VisitFeedbackOption {
  const row = reviewRecord(value), id = itemId(row.itemId), name = nullableText(row.itemName)
  if (service ? id !== null || name !== null : id === null || !name?.trim()) invalid()
  return { itemId: id, itemName: name, version: reviewInteger(row.version, 0), canCreate: boolean(row.canCreate),
    awaitingAdminReview: boolean(row.awaitingAdminReview), review: ownReview(row.review) }
}

export function visitFeedbackCustomerContext(value: unknown, expectedVisitId: number, beforeItemId?: number): VisitFeedbackCustomerContext {
  const row = reviewRecord(value), visitId = reviewInteger(row.visitId), eligibilityCode = text(row.eligibilityCode)
  if (visitId !== expectedVisitId || !['Eligible', 'AccountOpen', 'ServiceNotReceived'].includes(eligibilityCode)) invalid()
  return { visitId, eligibilityCode, service: option(row.service, true),
    foods: reviewPage(row.foods, r => option(r, false), r => r.itemId!, beforeItemId) }
}

export function visitFeedbackPublicReview(value: unknown) {
  const row = reviewRecord(value), score = rating(row.rating)
  return { ...publicReview({ ...row, rating: Number(score.toFixed(1)) }), rating: score }
}

export function visitFeedbackManagementRow(value: unknown): VisitFeedbackManagementRow {
  const row = reviewRecord(value)
  return { itemId: itemId(row.itemId), review: visitFeedbackPublicReview(row.review), canReply: boolean(row.canReply) }
}

export function visitFeedbackAdminRow(value: unknown): VisitFeedbackAdminRow {
  const row = reviewRecord(value)
  return { targetId: reviewInteger(row.targetId), restaurantId: reviewInteger(row.restaurantId), visitId: reviewInteger(row.visitId),
    itemId: itemId(row.itemId), version: reviewInteger(row.version, 0), isRestricted: boolean(row.isRestricted),
    isDeleted: boolean(row.isDeleted), review: visitFeedbackPublicReview(row.review), reportCount: reviewInteger(row.reportCount, 0) }
}

export function visitFeedbackReceipt(value: unknown, expected: VisitFeedbackIntent): VisitFeedbackReceipt {
  const row = reviewRecord(value), requestId = reviewUuid(row.requestId), restaurantId = reviewInteger(row.restaurantId), kind = text(row.kind)
  if (requestId !== reviewUuid(expected.requestId) || restaurantId !== expected.restaurantId || kind !== expected.kind) invalid()
  const receipt = { requestId, restaurantId, kind, visitId: reviewInteger(row.visitId), itemId: itemId(row.itemId),
    reviewId: reviewInteger(row.reviewId), targetId: reviewInteger(row.targetId), appliedAt: utcDate(row.appliedAt) }
  if (expected.kind === 'create' ? receipt.visitId !== expected.visitId || receipt.itemId !== expected.itemId
    : expected.kind === 'moderate' ? receipt.targetId !== expected.targetId : receipt.reviewId !== expected.reviewId) invalid()
  return receipt
}

export function parseVisitFeedbackIntent(value: unknown): VisitFeedbackIntent {
  const row = reviewRecord(value), base = { requestId: reviewUuid(row.requestId), restaurantId: reviewInteger(row.restaurantId) }
  const reviewId = () => reviewInteger(row.reviewId), expectedVersion = () => reviewInteger(row.expectedVersion, 0)
  const editable = () => ({ rating: rating(row.rating), comment: nullableText(row.comment)?.trim() || null })
  const required = (input: unknown) => text(input).trim() || invalid()
  switch (row.kind) {
    case 'create': return { ...base, kind: row.kind, visitId: reviewInteger(row.visitId), itemId: itemId(row.itemId), expectedVersion: expectedVersion(), ...editable() }
    case 'edit': return { ...base, kind: row.kind, reviewId: reviewId(), expectedVersion: expectedVersion(), ...editable() }
    case 'delete': return { ...base, kind: row.kind, reviewId: reviewId(), expectedVersion: expectedVersion() }
    case 'like': return { ...base, kind: row.kind, reviewId: reviewId(), expectedVersion: expectedVersion(), liked: boolean(row.liked) }
    case 'reply': return { ...base, kind: row.kind, reviewId: reviewId(), body: required(row.body) }
    case 'report': return { ...base, kind: row.kind, reviewId: reviewId(), reason: required(row.reason) }
    case 'moderate': return { ...base, kind: row.kind, targetId: reviewInteger(row.targetId), expectedVersion: expectedVersion(), restricted: boolean(row.restricted), reason: required(row.reason) }
    default: return invalid()
  }
}
