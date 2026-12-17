import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { reviewApi } from './reviewApi'
import { clearReviewIntent, readReviewIntent, saveReviewIntent } from './reviewIntentStorage'
import { publishReviewChange } from './reviewRefresh'
import type { ReviewIntent } from './types/ReviewIntent'
import type { ReviewReceipt } from './types/ReviewReceipt'
import type { ReviewScope } from './types/ReviewScope'

export function useReviewOperation(scope: ReviewScope, refresh: (signal: AbortSignal) => Promise<unknown>) {
  const allowed = (intent: Pick<ReviewIntent, 'restaurantId' | 'kind'>) => intent.restaurantId === scope.restaurantId && (scope.mode === 'customer' ? ['create', 'edit', 'delete', 'like'].includes(intent.kind) : scope.mode === 'manager' ? ['reply', 'deleteReply', 'report'].includes(intent.kind) : intent.kind === 'moderate')
  const [initial] = useState(() => { try { const intent = readReviewIntent(scope.key); if (intent && !allowed(intent)) throw Error('Review intent scope mismatch'); return { intent, invalid: false } } catch { return { intent: null, invalid: true } } })
  const pending = useRef<ReviewIntent | null>(initial.intent), active = useRef(false), lock = useRef(false), request = useRef<AbortController | null>(null), refreshRef = useRef(refresh)
  refreshRef.current = refresh
  const [phase, setPhase] = useState<'idle' | 'sending' | 'checking' | 'unknown' | 'retry' | 'conflict' | 'blocked'>(initial.invalid ? 'blocked' : initial.intent ? 'unknown' : 'idle')
  const [error, setError] = useState<string | null>(initial.invalid ? 'storageUnavailable' : initial.intent ? 'unknown' : null)
  const [last, setLast] = useState<{ receipt: ReviewReceipt; intent: ReviewIntent } | null>(null)
  const current = (signal: AbortSignal) => active.current && !signal.aborted && scope.current()
  useEffect(() => { active.current = true; return () => { active.current = false; request.current?.abort() } }, [])
  async function execute(intent: ReviewIntent, lookup: boolean) {
    if (lock.current || !active.current || !scope.current()) return
    lock.current = true
    const controller = new AbortController(); request.current = controller
    setPhase(lookup ? 'checking' : 'sending'); setError(null)
    let acknowledged = false
    try {
      const receipt = lookup ? await reviewApi.lookup(intent, controller.signal) : await reviewApi.write(intent, controller.signal)
      acknowledged = true
      if (!current(controller.signal)) return
      await refreshRef.current(controller.signal)
      if (!current(controller.signal)) return
      clearReviewIntent(scope.key, intent.requestId)
      pending.current = null; setLast({ receipt, intent }); setPhase('idle')
      publishReviewChange(intent.restaurantId)
    } catch (caught) {
      if (!current(controller.signal)) return
      const code = caught instanceof ApiError ? caught.code : undefined, status = caught instanceof ApiError ? caught.statusCode : 0
      if (!acknowledged && lookup && status === 404 && code === 'ReviewRequestNotFound') { setPhase('retry'); setError('notRecorded') }
      else if (code === 'ReviewRequestConflict') { setPhase('blocked'); setError('requestConflict') }
      else if ([401, 403].includes(status)) { setPhase('blocked'); setError('denied') }
      else if (!acknowledged && !lookup && [400, 404, 409].includes(status)) {
        try { clearReviewIntent(scope.key, intent.requestId); pending.current = null } catch { setPhase('blocked'); setError('storageUnavailable'); return }
        setPhase(status === 409 ? 'conflict' : 'idle'); setError(status === 409 ? 'changed' : 'invalid')
      } else { setPhase('unknown'); setError('unknown') }
    } finally {
      lock.current = false
      if (request.current === controller) request.current = null
    }
  }
  function start(value: Omit<ReviewIntent, 'requestId'>) {
    if (!allowed(value) || lock.current || pending.current || initial.invalid || phase === 'conflict' || phase === 'blocked' || !scope.current()) return
    try {
      const intent = saveReviewIntent(scope.key, { ...value, requestId: crypto.randomUUID() })
      pending.current = intent; setLast(null); void execute(intent, false)
    } catch { setPhase('blocked'); setError('storageUnavailable') }
  }
  return { phase, error, last, busy: phase === 'sending' || phase === 'checking', locked: phase !== 'idle', pending: pending.current,
    start, check: () => pending.current ? execute(pending.current, true) : Promise.resolve(),
    retry: () => phase === 'retry' && pending.current ? execute(pending.current, false) : Promise.resolve(),
    acceptLatest: () => { if (!pending.current && phase === 'conflict') { setPhase('idle'); setError(null) } },
  }
}
