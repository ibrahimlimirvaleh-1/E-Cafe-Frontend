import { useEffect, useRef } from 'react'
import { subscribeReviewChanges } from './reviewRefresh'

export function usePublicReviewRefresh(restaurantId: number, refresh: () => Promise<unknown>, busy = false) {
  const latest = useRef({ refresh, busy }); latest.current = { refresh, busy }
  useEffect(() => {
    const run = () => { if (document.visibilityState === 'visible' && !latest.current.busy) void latest.current.refresh().catch(() => {}) }
    const unsubscribe = subscribeReviewChanges(restaurantId, run)
    window.addEventListener('focus', run); document.addEventListener('visibilitychange', run)
    return () => { unsubscribe(); window.removeEventListener('focus', run); document.removeEventListener('visibilitychange', run) }
  }, [restaurantId])
}
