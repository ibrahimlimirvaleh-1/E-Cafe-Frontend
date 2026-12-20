import { nonempty, object, positive, requireFeedback as check, uuid } from './feedbackValidation'
import type { FeedbackIntent } from './types/FeedbackIntent'
import type { FeedbackScope } from './types/FeedbackScope'

export function parseFeedbackIntent(value: unknown, scope: FeedbackScope): FeedbackIntent {
  const row = object(value), body = object(row.body)
  check(uuid(row.requestId) && row.requestId === body.requestId && scope.audience !== 'oversight')
  const requestId = row.requestId
  if (row.kind === 'create') {
    check(scope.audience === 'customer' && row.threadId === null && ['restaurant', 'support'].includes(String(body.destination)) && (body.destination === 'support' ? body.restaurantId === null : positive(body.restaurantId)))
    check(nonempty(body.body) && body.body === body.body.trim() && (body.imageFileId === null || positive(body.imageFileId)))
    check(body.recordKind === null ? body.recordId === null : ['reservation', 'order'].includes(String(body.recordKind)) && positive(body.recordId))
    return { requestId, kind: 'create', threadId: null, body: { requestId, destination: body.destination, restaurantId: body.restaurantId, body: body.body, imageFileId: body.imageFileId, recordKind: body.recordKind, recordId: body.recordId } } as FeedbackIntent
  }
  check(positive(row.threadId) && positive(body.expectedVersion))
  if (row.kind === 'message') {
    check(nonempty(body.body) && body.body === body.body.trim() && (body.imageFileId === null || positive(body.imageFileId)))
    return { requestId, kind: 'message', threadId: row.threadId, body: { requestId, expectedVersion: body.expectedVersion, body: body.body, imageFileId: body.imageFileId } } as FeedbackIntent
  }
  check((row.kind === 'resolve' && (scope.audience === 'manager' || scope.audience === 'support') || row.kind === 'reopen' && scope.audience === 'customer') && nonempty(body.reason) && body.reason === body.reason.trim())
  return { requestId, kind: row.kind, threadId: row.threadId, body: { requestId, expectedVersion: body.expectedVersion, reason: body.reason } } as FeedbackIntent
}
export function readFeedbackIntent(scope: FeedbackScope): FeedbackIntent | null {
  const raw = sessionStorage.getItem(scope.key)
  if (raw === null) return null
  return parseFeedbackIntent(JSON.parse(raw), scope)
}
export function ownsFeedbackIntent(scope: FeedbackScope, intent: FeedbackIntent) {
  return JSON.stringify(readFeedbackIntent(scope)) === JSON.stringify(intent)
}
export function storeFeedbackIntent(scope: FeedbackScope, intent: FeedbackIntent) {
  check(scope.current() && readFeedbackIntent(scope) === null)
  const saved = parseFeedbackIntent(intent, scope)
  sessionStorage.setItem(scope.key, JSON.stringify(saved))
  check(ownsFeedbackIntent(scope, saved))
  return saved
}
export function removeFeedbackIntent(scope: FeedbackScope, intent: FeedbackIntent) {
  check(scope.current() && ownsFeedbackIntent(scope, intent))
  sessionStorage.removeItem(scope.key)
  check(readFeedbackIntent(scope) === null)
}
