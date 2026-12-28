import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import type { ReviewScope } from '../restaurantReviews/types/ReviewScope'
import { publishReviewChange } from '../restaurantReviews/reviewRefresh'
import { visitFeedbackApi } from './visitFeedbackApi'
import { parseVisitFeedbackIntent } from './visitFeedbackContracts'
import type { VisitFeedbackAction } from './types/VisitFeedbackAction'
import type { VisitFeedbackIntent } from './types/VisitFeedbackIntent'
import type { VisitFeedbackPhase } from './types/VisitFeedbackPhase'

export const visitFeedbackChannel = 'ecafe:visit-feedback-changed'

export function useVisitFeedbackOperation(scope: ReviewScope, zone: string, allows: (intent: VisitFeedbackIntent) => boolean,
  refresh: (signal: AbortSignal, intent: VisitFeedbackIntent) => Promise<unknown>) {
  const key = `${scope.key}:visit-feedback:${zone}`
  const allowed = (intent: VisitFeedbackIntent) => (scope.mode === 'admin' || scope.restaurantId === intent.restaurantId) && allows(intent)
  const stored = () => {
    const value = sessionStorage.getItem(key)
    if (value === null) return null
    const intent = parseVisitFeedbackIntent(JSON.parse(value))
    if (!allowed(intent)) throw Error('Pending visit review has a different scope')
    return intent
  }
  const [initial] = useState(() => { try { return { intent: stored(), invalid: false } } catch { return { intent: null, invalid: true } } })
  const pending = useRef(initial.intent), active = useRef(false), lock = useRef(false), request = useRef<AbortController | null>(null)
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh
  const [phase, setPhase] = useState<VisitFeedbackPhase>(initial.invalid ? 'blocked' : initial.intent ? 'unknown' : 'idle')
  const [message, setMessage] = useState(initial.invalid ? 'storageUnavailable' : initial.intent ? 'unknown' : '')
  const [last, setLast] = useState<VisitFeedbackIntent | null>(null)
  useEffect(() => { active.current = true; return () => { active.current = false; request.current?.abort() } }, [])

  function status(value: VisitFeedbackPhase, text: string) { setPhase(value); setMessage(text) }
  function persist(intent: VisitFeedbackIntent) {
    if (stored()) throw Error('Check the pending visit review before sending another one')
    sessionStorage.setItem(key, JSON.stringify(intent))
    if (JSON.stringify(stored()) !== JSON.stringify(intent)) throw Error('Visit review recovery not available')
  }
  function clear() { sessionStorage.removeItem(key); pending.current = null }
  async function execute(intent: VisitFeedbackIntent, mode: 'send' | 'check' | 'retry') {
    if (lock.current || !active.current || !scope.current()) return
    const controller = new AbortController()
    lock.current = true
    request.current = controller
    const owns = () => {
      if (!active.current || controller.signal.aborted || !scope.current() || pending.current !== intent) return false
      try { if (JSON.stringify(stored()) === JSON.stringify(intent)) return true } catch { /* Stop without replacing the intent. */ }
      status('blocked', 'storageUnavailable')
      return false
    }
    const check = mode === 'check'
    const recheckLike = mode === 'retry' && intent.kind === 'like'
    status(check || recheckLike ? 'checking' : 'sending', '')
    let acknowledged = false, checkingLike = recheckLike
    try {
      if (!owns()) return
      if (recheckLike) {
        const [reaction] = await visitFeedbackApi.reactions(intent.restaurantId, [intent.reviewId], controller.signal)
        if (!owns()) return
        if (!reaction?.canLike) { status('retry', 'denied'); return }
        checkingLike = false
        status('sending', '')
      }
      if (check) await visitFeedbackApi.lookup(intent, controller.signal)
      else await visitFeedbackApi.write(intent, controller.signal)
      acknowledged = true
      if (!owns()) return
      await refreshRef.current(controller.signal, intent)
      if (!owns()) return
      clear()
      setLast(intent)
      status('idle', 'recorded')
      publishReviewChange(intent.restaurantId, visitFeedbackChannel)
    } catch (error) {
      if (!owns()) return
      const code = error instanceof ApiError ? error.code : undefined
      const http = error instanceof ApiError ? error.statusCode : undefined
      if (checkingLike) status('unknown', 'reactionsFailed')
      else if (code === 'ReviewRequestConflict') status('blocked', 'requestConflict')
      else if (http === 401 || http === 403) status('blocked', 'denied')
      else if (!acknowledged && check && http === 404 && code === 'ReviewRequestNotFound') {
        if (intent.kind === 'like') {
          // The completed lookup proves the prior write did not apply; hide a target that can no longer be liked.
          try {
            const result = await visitFeedbackApi.reactions(intent.restaurantId, [intent.reviewId], controller.signal)
            if (!owns()) return
            if (!result[0]?.canLike && (result.length === 0 || result[0].capabilityKnown)) {
              await refreshRef.current(controller.signal, intent)
              if (!owns()) return
              clear()
              status('idle', 'denied')
              return
            }
          } catch { if (owns()) status('unknown', 'reactionsFailed'); return }
        }
        status('retry', 'notRecorded')
      } else if (!acknowledged && !check && (http === 400 || http === 404 || http === 409)) {
        try { clear() } catch { status('blocked', 'storageUnavailable'); return }
        status(http === 409 ? 'conflict' : 'idle', http === 409 ? 'changed' : 'invalid')
      } else status('unknown', 'unknown')
    } finally {
      if (request.current === controller) request.current = null
      lock.current = false
    }
  }
  return {
    phase, message, last, pending: pending.current, busy: phase === 'sending' || phase === 'checking', locked: phase !== 'idle',
    start: (restaurantId: number, action: VisitFeedbackAction) => {
      if (!scope.current() || !active.current || phase !== 'idle' || pending.current || lock.current) return
      try {
        const intent = parseVisitFeedbackIntent({ ...action, restaurantId, requestId: crypto.randomUUID() })
        if (!allowed(intent)) return
        persist(intent)
        pending.current = intent
        setLast(null)
        void execute(intent, 'send')
      } catch { status('blocked', 'storageUnavailable') }
    },
    check: () => { if (pending.current && phase !== 'blocked') void execute(pending.current, 'check') },
    retry: () => { if (pending.current && phase === 'retry') void execute(pending.current, 'retry') },
    acceptLatest: () => { if (!pending.current && phase === 'conflict') status('idle', '') },
  }
}
