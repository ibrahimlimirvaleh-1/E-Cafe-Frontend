import { useEffect, useRef, useState } from 'react'
import { waitForRequest } from '../../shared/api/requestDeadline'
import { reviewApi } from './reviewApi'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ReviewReaction } from './types/ReviewReaction'
import type { ReviewScope } from './types/ReviewScope'

export function useReviewReactions(scope: ReviewScope | null, page: PublicReviewPage | null) {
  const active = useRef(false), pending = useRef<{ page: PublicReviewPage; controller: AbortController; promise: Promise<ReviewReaction[]> } | null>(null)
  const [result, setResult] = useState<{ page: PublicReviewPage; items: ReviewReaction[] | null } | null>(null)
  const currentResult = useRef<typeof result>(null)
  const rowRequest = useRef<AbortController | null>(null)
  function load(value: PublicReviewPage, signal?: AbortSignal, force = false): Promise<ReviewReaction[]> {
    if (!scope?.current()) return Promise.reject(new DOMException('Review scope changed', 'AbortError'))
    if (!force && pending.current?.page === value && !pending.current.controller.signal.aborted) return waitForRequest(pending.current.promise, signal)
    pending.current?.controller.abort()
    rowRequest.current?.abort()
    const controller = new AbortController()
    currentResult.current = null; setResult(null)
    const current = () => active.current && pending.current?.controller === controller && !controller.signal.aborted && scope.current()
    const promise = Promise.resolve().then(async () => {
      const results: ReviewReaction[] = []
      for (let start = 0; start < value.items.length; start += 20) {
        if (!current()) throw new DOMException('Review scope changed', 'AbortError')
        results.push(...await reviewApi.reactions(scope.restaurantId, value.items.slice(start, start + 20).map(row => row.id), controller.signal))
      }
      if (!current()) throw new DOMException('Review scope changed', 'AbortError')
      const next = { page: value, items: results }; currentResult.current = next; setResult(next)
      return results
    }).catch(error => { if (current()) setResult({ page: value, items: null }); throw error })
    pending.current = { page: value, controller, promise }
    return waitForRequest(promise, signal)
  }
  async function refreshOne(reviewId: number, signal: AbortSignal) {
    signal.throwIfAborted()
    if (!active.current || !scope?.current()) throw new DOMException('Review scope changed', 'AbortError')
    const snapshot = currentResult.current
    // A current scope without an in-place target needs the caller's full server refresh.
    if (!snapshot?.items || snapshot.page !== page || !page?.items.some(row => row.id === reviewId)) return false
    rowRequest.current?.abort()
    const controller = new AbortController(); rowRequest.current = controller
    const cancel = () => controller.abort(signal.reason)
    if (signal.aborted) cancel(); else signal.addEventListener('abort', cancel, { once: true })
    const current = () => active.current && !controller.signal.aborted && rowRequest.current === controller && currentResult.current?.page === snapshot.page && scope.current()
    const apply = (items: ReviewReaction[]) => { const next = { page: snapshot.page, items }; currentResult.current = next; setResult(next) }
    try {
      const items = await reviewApi.reactions(scope.restaurantId, [reviewId], controller.signal)
      if (!current()) throw new DOMException('Review scope changed', 'AbortError')
      apply([...(currentResult.current?.items ?? []).filter(row => row.reviewId !== reviewId), ...items])
      return items.some(row => row.reviewId === reviewId)
    } catch (error) {
      // A target without a fresh readable result must not retain its old public card.
      if (current()) apply((currentResult.current?.items ?? []).filter(row => row.reviewId !== reviewId))
      throw error
    } finally { signal.removeEventListener('abort', cancel); if (rowRequest.current === controller) rowRequest.current = null }
  }
  useEffect(() => { active.current = true; return () => { active.current = false; pending.current?.controller.abort(); rowRequest.current?.abort(); currentResult.current = null } }, [])
  useEffect(() => {
    if (scope && page) void load(page).catch(() => {})
    else { pending.current?.controller.abort(); rowRequest.current?.abort(); pending.current = null; currentResult.current = null; setResult(null) }
  }, [scope?.key, page])
  return {
    data: scope && result?.page === page ? result.items : null,
    error: Boolean(scope && result?.page === page && !result.items),
    load,
    refreshOne,
    get: (reviewId: number) => scope?.current() && currentResult.current?.page === page ? currentResult.current.items?.find(row => row.reviewId === reviewId) : undefined,
    retry: () => { if (scope && page) void load(page, undefined, true).catch(() => {}) },
  }
}
