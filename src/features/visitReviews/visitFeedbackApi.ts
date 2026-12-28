import { httpClient } from '../../shared/api/httpClient'
import { reviewHistory, reviewInteger, reviewLongId, reviewPage, reviewReactions, reviewRecord, reviewReports, reviewSummary, reviewUuid } from '../restaurantReviews/reviewContracts'
import type { VisitFeedbackIntent } from './types/VisitFeedbackIntent'
import { parseVisitFeedbackIntent, visitFeedbackAdminRow, visitFeedbackCustomerContext, visitFeedbackManagementRow, visitFeedbackPublicReview, visitFeedbackReceipt } from './visitFeedbackContracts'

const restaurant = (rid: number) => `/restaurants/${reviewInteger(rid)}`
const root = (rid: number) => `${restaurant(rid)}/visit-reviews`
const visit = (rid: number, visitId: number) => `${restaurant(rid)}/visits/${reviewInteger(visitId)}/visit-reviews`
const platform = '/platform/visit-reviews'
const target = (rid: number, targetId: number) => `${platform}/${reviewInteger(rid)}/${reviewInteger(targetId)}`
const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined) params.set(key, typeof value === 'number' ? String(reviewInteger(value)) : value)
  return params.size ? '?' + params : ''
}
const read = async (path: string, signal: AbortSignal, init?: { method: 'POST' | 'PUT'; payload: object }) =>
  (await httpClient<unknown>(path, { signal, cache: 'no-store', skipAuthRefresh: true, sessionEffects: 'none',
    ...(init ? { method: init.method, body: JSON.stringify(init.payload) } : {}) })).data

function route(i: VisitFeedbackIntent): { path: string; method: 'POST' | 'PUT'; payload: object } {
  const { requestId } = i, path = root(i.restaurantId)
  switch (i.kind) {
    case 'create': return { path: visit(i.restaurantId, i.visitId), method: 'POST', payload: { requestId, itemId: i.itemId, expectedVersion: i.expectedVersion, rating: i.rating, comment: i.comment } }
    case 'edit': return { path: `${path}/mine/${i.reviewId}`, method: 'PUT', payload: { requestId, expectedVersion: i.expectedVersion, rating: i.rating, comment: i.comment } }
    case 'delete': return { path: `${path}/mine/${i.reviewId}/delete`, method: 'POST', payload: { requestId, expectedVersion: i.expectedVersion } }
    case 'like': return { path: `${path}/${i.reviewId}/like`, method: 'PUT', payload: { requestId, expectedVersion: i.expectedVersion, liked: i.liked } }
    case 'reply': return { path: `${path}/management/${i.reviewId}/reply`, method: 'POST', payload: { requestId, body: i.body } }
    case 'report': return { path: `${path}/management/${i.reviewId}/report`, method: 'POST', payload: { requestId, reason: i.reason } }
    case 'moderate': return { path: `${target(i.restaurantId, i.targetId)}/visibility`, method: 'PUT', payload: { requestId, expectedVersion: i.expectedVersion, restricted: i.restricted, reason: i.reason } }
  }
}

export const visitFeedbackApi = {
  async context(rid: number, id: number, signal: AbortSignal, beforeItemId?: number) {
    return visitFeedbackCustomerContext(await read(visit(rid, id) + query({ beforeItemId }), signal), id, beforeItemId)
  },
  async publicPage(rid: number, itemId: number | null, signal: AbortSignal, beforeId?: number) {
    const path = itemId === null ? `${restaurant(rid)}/visit-reviews/service` : `${restaurant(rid)}/items/${reviewInteger(itemId)}/visit-reviews`
    const page = reviewRecord(await read('/public' + path + query({ beforeId }), signal))
    return { ...reviewPage(page, visitFeedbackPublicReview, row => row.id, beforeId), summary: reviewSummary(page.summary) }
  },
  async reactions(rid: number, ids: number[], signal: AbortSignal) {
    if (!ids.length) return []
    if (ids.length > 20) throw Error('Visit review reaction batch exceeds contract')
    const params = new URLSearchParams(ids.map(id => ['reviewIds', String(reviewInteger(id))]))
    return reviewReactions(await read(`${root(rid)}/reactions?${params}`, signal), ids)
  },
  async management(rid: number, kind: 'service' | 'food', signal: AbortSignal, beforeId?: number) {
    return reviewPage(await read(root(rid) + '/management' + query({ kind, beforeId }), signal),
      visitFeedbackManagementRow, row => row.review.id, beforeId)
  },
  async moderation(kind: 'service' | 'food', signal: AbortSignal, beforeTargetId?: number) {
    return reviewPage(await read(platform + query({ kind, beforeTargetId }), signal),
      visitFeedbackAdminRow, row => row.targetId, beforeTargetId)
  },
  async reports(rid: number, targetId: number, signal: AbortSignal, beforeId?: number) {
    return reviewReports(await read(target(rid, targetId) + '/reports' + query({ beforeId }), signal), beforeId)
  },
  async history(rid: number, targetId: number, signal: AbortSignal, beforeId?: string) {
    const search = query({ beforeId: beforeId === undefined ? undefined : reviewLongId(beforeId) })
    return reviewHistory(await read(target(rid, targetId) + '/history' + search, signal), beforeId)
  },
  async write(intent: VisitFeedbackIntent, signal: AbortSignal) {
    const verified = parseVisitFeedbackIntent(intent), command = route(verified)
    return visitFeedbackReceipt(await read(command.path, signal, command), verified)
  },
  async lookup(intent: VisitFeedbackIntent, signal: AbortSignal) {
    return visitFeedbackReceipt(await read(`${root(intent.restaurantId)}/operations/${reviewUuid(intent.requestId)}`, signal), intent)
  },
}
