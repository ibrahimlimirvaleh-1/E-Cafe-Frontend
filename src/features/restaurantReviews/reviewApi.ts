import { httpClient } from '../../shared/api/httpClient'
import { customerReviews, managerReviews, moderationReviews, publicReviewPage, reviewHistory, reviewInteger, reviewLongId, reviewReactions, reviewReceipt, reviewReports, reviewRequestBody } from './reviewContracts'
import type { ReviewIntent } from './types/ReviewIntent'

const options = (signal: AbortSignal) => ({ signal, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const })
const base = (rid: number) => `/restaurants/${reviewInteger(rid)}/reviews`
const query = (cursor?: number, key = 'beforeId') => cursor === undefined ? '' : `?${key}=${reviewInteger(cursor)}`
function operationRoute(intent: ReviewIntent) {
  const path = base(intent.restaurantId), id = reviewInteger(intent.targetId)
  switch (intent.kind) {
    case 'create': return { path, method: 'POST' }
    case 'edit': return { path: `${path}/${id}`, method: 'PUT' }
    case 'delete': return { path: `${path}/${id}/delete`, method: 'POST' }
    case 'like': return { path: `${path}/${id}/like`, method: 'PUT' }
    case 'reply': return { path: `${path}/management/${id}/reply`, method: 'PUT' }
    case 'deleteReply': return { path: `${path}/management/${id}/reply/delete`, method: 'POST' }
    case 'report': return { path: `${path}/management/${id}/report`, method: 'POST' }
    case 'moderate': return { path: `/platform/restaurant-reviews/${intent.restaurantId}/${id}`, method: 'PUT' }
  }
}
function lookupRoute(intent: ReviewIntent) {
  if (intent.kind === 'like') return `${base(intent.restaurantId)}/reactions/operations/${encodeURIComponent(intent.requestId)}`
  const path = intent.kind === 'moderate' ? `/platform/restaurant-reviews/${reviewInteger(intent.restaurantId)}` : base(intent.restaurantId) + (['reply', 'deleteReply', 'report'].includes(intent.kind) ? '/management' : '')
  return `${path}/operations/${encodeURIComponent(intent.requestId)}`
}
export const reviewApi = {
  async publicPage(rid: number, signal: AbortSignal, beforeId?: number) { return publicReviewPage((await httpClient<unknown>(`/public${base(rid)}${query(beforeId)}`, options(signal))).data, beforeId) },
  async customer(rid: number, signal: AbortSignal, beforeVisitId?: number) { return customerReviews((await httpClient<unknown>(`${base(rid)}/me${query(beforeVisitId, 'beforeVisitId')}`, options(signal))).data, beforeVisitId) },
  async reactions(rid: number, reviewIds: number[], signal: AbortSignal) {
    if (!reviewIds.length) return []
    if (reviewIds.length > 20) throw Error('Review reaction batch exceeds contract')
    const params = new URLSearchParams(); reviewIds.forEach(id => params.append('reviewIds', String(reviewInteger(id))))
    return reviewReactions((await httpClient<unknown>(`${base(rid)}/reactions?${params}`, options(signal))).data, reviewIds)
  },
  async manager(rid: number, signal: AbortSignal, beforeId?: number) { return managerReviews((await httpClient<unknown>(`${base(rid)}/management${query(beforeId)}`, options(signal))).data, beforeId) },
  async moderation(signal: AbortSignal, rid?: number, beforeVisitId?: number) {
    const params = new URLSearchParams(); if (rid !== undefined) params.set('restaurantId', String(reviewInteger(rid))); if (beforeVisitId !== undefined) params.set('beforeVisitId', String(reviewInteger(beforeVisitId)))
    return moderationReviews((await httpClient<unknown>(`/platform/restaurant-reviews${params.size ? '?' + params : ''}`, options(signal))).data, beforeVisitId)
  },
  async reports(visitId: number, signal: AbortSignal, beforeId?: number) { return reviewReports((await httpClient<unknown>(`/platform/restaurant-reviews/${reviewInteger(visitId)}/reports${query(beforeId)}`, options(signal))).data, beforeId) },
  async history(visitId: number, signal: AbortSignal, beforeId?: string) { return reviewHistory((await httpClient<unknown>(`/platform/restaurant-reviews/${reviewInteger(visitId)}/history${beforeId === undefined ? '' : '?beforeId=' + encodeURIComponent(reviewLongId(beforeId))}`, options(signal))).data, beforeId) },
  async write(intent: ReviewIntent, signal: AbortSignal) { const route = operationRoute(intent); return reviewReceipt((await httpClient<unknown>(route.path, { ...options(signal), method: route.method, body: JSON.stringify(reviewRequestBody(intent)) })).data, intent) },
  async lookup(intent: ReviewIntent, signal: AbortSignal) { return reviewReceipt((await httpClient<unknown>(lookupRoute(intent), options(signal))).data, intent) },
}
