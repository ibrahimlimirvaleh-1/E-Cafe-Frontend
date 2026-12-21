import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { reviewApi } from './reviewApi'
import { clearReviewIntent, readReviewIntent, saveReviewIntent } from './reviewIntentStorage'
import { publishReviewChange } from './reviewRefresh'
import type { ReviewIntent } from './types/ReviewIntent'
import type { ReviewReceipt } from './types/ReviewReceipt'
import type { ReviewScope } from './types/ReviewScope'

export function useReviewOperation(scope: ReviewScope | null, refresh: (signal: AbortSignal, intent?: ReviewIntent) => Promise<unknown>) {
  const allowed = (intent: Pick<ReviewIntent, 'restaurantId' | 'kind'>) => scope && intent.restaurantId === scope.restaurantId && (scope.mode === 'customer' ? ['create', 'edit', 'delete', 'like'].includes(intent.kind) : scope.mode === 'manager' ? ['reply', 'deleteReply', 'report'].includes(intent.kind) : scope.mode === 'reaction' ? intent.kind === 'like' : intent.kind === 'moderate')
  const [initial] = useState(() => { try { const intent = scope ? readReviewIntent(scope.key) : null; if (intent && !allowed(intent)) throw Error('Review intent scope mismatch'); return { intent, invalid: false } } catch { return { intent: null, invalid: true } } })
  const pending = useRef<ReviewIntent | null>(initial.intent), active = useRef(false), lock = useRef(false), request = useRef<AbortController | null>(null), refreshRef = useRef(refresh)
  refreshRef.current = refresh
  const [phase, setPhase] = useState<'idle' | 'sending' | 'checking' | 'unknown' | 'retry' | 'conflict' | 'blocked'>(initial.invalid ? 'blocked' : initial.intent ? 'unknown' : 'idle')
  const [error, setError] = useState<string | null>(initial.invalid ? 'storageUnavailable' : initial.intent ? 'unknown' : null)
  const [last, setLast] = useState<{ receipt: ReviewReceipt; intent: ReviewIntent } | null>(null)
  const current = (signal: AbortSignal) => active.current && !signal.aborted && scope?.current()
  useEffect(() => { active.current = true; return () => { active.current = false; request.current?.abort() } }, [])
  async function execute(intent: ReviewIntent, mode: 'write' | 'lookup' | 'retry') {
    if (lock.current || !active.current || !scope?.current()) return
    const lookup = mode === 'lookup', recheckReaction = mode === 'retry' && intent.kind === 'like'
    lock.current = true
    const controller = new AbortController(); request.current = controller
    const ownsIntent = () => {
      if (!current(controller.signal) || pending.current !== intent) return false
      try {
        if (JSON.stringify(readReviewIntent(scope.key)) === JSON.stringify(intent)) return true
      } catch { /* Recovery storage must still identify this exact operation. */ }
      setPhase('blocked'); setError('storageUnavailable'); return false
    }
    setPhase(lookup || recheckReaction ? 'checking' : 'sending'); setError(null)
    let acknowledged = false, checkingCapability = recheckReaction
    try {
      if (checkingCapability) {
        const [reaction] = await reviewApi.reactions(intent.restaurantId, [intent.targetId], controller.signal)
        if (!ownsIntent()) return
        if (!reaction?.canLike) { setPhase('unknown'); setError('denied'); return }
        checkingCapability = false
        setPhase('sending')
      }
      const receipt = lookup ? await reviewApi.lookup(intent, controller.signal) : await reviewApi.write(intent, controller.signal)
      acknowledged = true
      if (!ownsIntent()) return
      await refreshRef.current(controller.signal, intent)
      if (!ownsIntent()) return
      clearReviewIntent(scope.key, intent.requestId)
      pending.current = null; setLast({ receipt, intent }); setPhase('idle')
      publishReviewChange(intent.restaurantId)
    } catch (caught) {
      if (!ownsIntent()) return
      const code = caught instanceof ApiError ? caught.code : undefined, status = caught instanceof ApiError ? caught.statusCode : 0
      if (checkingCapability) { setPhase('unknown'); setError('reactionsFailed') }
      else if (!acknowledged && lookup && status === 404 && code === 'ReviewRequestNotFound') {
        if (intent.kind === 'like') {
          // Only an explicit missing receipt plus a fresh denial can release a rejected like.
          try {
            const [reaction] = await reviewApi.reactions(intent.restaurantId, [intent.targetId], controller.signal)
            if (!ownsIntent()) return
            if (reaction?.capabilityKnown && !reaction.canLike) {
              await refreshRef.current(controller.signal)
              if (!ownsIntent()) return
              clearReviewIntent(scope.key, intent.requestId)
              pending.current = null; setLast(null); setPhase('idle'); setError(null); return
            }
          } catch {
            if (ownsIntent()) { setPhase('unknown'); setError('unknown') }
            return
          }
        }
        setPhase('retry'); setError('notRecorded')
      }
      else if (code === 'ReviewRequestConflict') { setPhase('blocked'); setError('requestConflict') }
      else if ([401, 403].includes(status)) { setPhase(intent.kind === 'like' ? 'unknown' : 'blocked'); setError('denied') }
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
    if (!scope?.current() || !allowed(value) || lock.current || pending.current || initial.invalid || phase === 'conflict' || phase === 'blocked') return
    try {
      const intent = saveReviewIntent(scope.key, { ...value, requestId: crypto.randomUUID() })
      pending.current = intent; setLast(null); void execute(intent, 'write')
    } catch { setPhase('blocked'); setError('storageUnavailable') }
  }
  return { phase, error, last, busy: phase === 'sending' || phase === 'checking', locked: phase !== 'idle', pending: pending.current,
    start, check: () => pending.current ? execute(pending.current, 'lookup') : Promise.resolve(),
    retry: () => phase === 'retry' && pending.current ? execute(pending.current, 'retry') : Promise.resolve(),
    acceptLatest: () => { if (!pending.current && phase === 'conflict') { setPhase('idle'); setError(null) } },
  }
}
