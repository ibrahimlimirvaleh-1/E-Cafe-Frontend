import { reviewApi } from './reviewApi'
import type { ManagerProfileReviewPage } from './types/ManagerProfileReviewPage'

export async function readManagerProfileReviews(restaurantId: number, signal: AbortSignal, beforeId?: number): Promise<ManagerProfileReviewPage> {
  const [page, management] = await Promise.all([
    reviewApi.publicPage(restaurantId, signal, beforeId),
    reviewApi.manager(restaurantId, signal, beforeId).catch(() => { signal.throwIfAborted(); return null }),
  ])
  signal.throwIfAborted()
  return { ...page, items: page.items.map(review => ({ review, manager: management?.items.find(row => row.review.id === review.id) ?? null })), managementError: management === null }
}
