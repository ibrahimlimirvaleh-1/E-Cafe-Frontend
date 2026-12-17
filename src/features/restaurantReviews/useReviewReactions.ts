import { useEffect, useRef, useState } from 'react'
import { waitForRequest } from '../../shared/api/requestDeadline'
import { reviewApi } from './reviewApi'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ReviewReaction } from './types/ReviewReaction'

export function useReviewReactions(restaurantId: number, page: PublicReviewPage | null) {
  const active = useRef(false), pending = useRef<{ page: PublicReviewPage; controller: AbortController; promise: Promise<ReviewReaction[]> } | null>(null)
  const [result, setResult] = useState<{ page: PublicReviewPage; items: ReviewReaction[] } | null>(null), [error, setError] = useState(false)
  function load(value: PublicReviewPage, signal?: AbortSignal): Promise<ReviewReaction[]> {
    if (pending.current?.page === value) return waitForRequest(pending.current.promise, signal)
    pending.current?.controller.abort()
    const controller = new AbortController()
    setError(false)
    const promise = (async () => {
      const results: ReviewReaction[] = []
      for (let start = 0; start < value.items.length; start += 20) results.push(...await reviewApi.reactions(restaurantId, value.items.slice(start, start + 20).map(row => row.id), controller.signal))
      controller.signal.throwIfAborted()
      if (active.current && pending.current?.controller === controller) setResult({ page: value, items: results })
      return results
    })().catch(error => { if (active.current && !controller.signal.aborted) setError(true); throw error })
    pending.current = { page: value, controller, promise }
    return waitForRequest(promise, signal)
  }
  useEffect(() => { active.current = true; return () => { active.current = false; pending.current?.controller.abort() } }, [])
  useEffect(() => { if (page) void load(page).catch(() => {}); else { pending.current?.controller.abort(); pending.current = null; setResult(null) } }, [page])
  return { data: result?.page === page ? result.items : null, error, load, retry: () => { if (page) { pending.current = null; void load(page).catch(() => {}) } } }
}
