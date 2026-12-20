import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { feedbackApi } from './feedbackApi'
import { ownsFeedbackIntent, readFeedbackIntent, removeFeedbackIntent, storeFeedbackIntent } from './feedbackIntentStorage'
import type { FeedbackScope } from './types/FeedbackScope'
import type { FeedbackIntent } from './types/FeedbackIntent'
import type { FeedbackReceipt } from './types/FeedbackReceipt'
import type { FeedbackPhase } from './types/FeedbackPhase'

export function useFeedbackOperation(scope: FeedbackScope, maximumBytes: number | null) {
  const [initial] = useState(() => { try { return { intent: readFeedbackIntent(scope), invalid: false } } catch { return { intent: null, invalid: true } } })
  const pending = useRef(initial.intent), mounted = useRef(false), locked = useRef(false), request = useRef<AbortController | null>(null), owner = useRef(scope)
  owner.current = scope
  const [phase, setPhase] = useState<FeedbackPhase>(initial.invalid ? 'blocked' : initial.intent ? 'unknown' : 'idle')
  const [error, setError] = useState<string | null>(initial.invalid ? 'storageUnavailable' : initial.intent ? 'unknown' : null)
  const [last, setLast] = useState<FeedbackReceipt | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort() } }, [])
  const current = (signal: AbortSignal) => mounted.current && !signal.aborted && owner.current.current() && owner.current.key === scope.key
  async function execute(intent: FeedbackIntent, lookup: boolean) {
    if (locked.current || !mounted.current || !owner.current.current() || !lookup && !maximumBytes) return
    locked.current = true
    const controller = new AbortController(); request.current = controller
    const owns = () => {
      if (!current(controller.signal) || pending.current !== intent) return false
      try { if (ownsFeedbackIntent(scope, intent)) return true } catch { /* Never release a different or unreadable pending operation. */ }
      setPhase('blocked'); setError('storageUnavailable'); return false
    }
    setPhase(lookup ? 'checking' : 'sending'); setError(null)
    let acknowledged = false
    try {
      const receipt = lookup ? await feedbackApi.lookup(scope, intent, controller.signal) : await feedbackApi.write(scope, intent, maximumBytes!, controller.signal)
      acknowledged = true
      if (!owns()) return
      const thread = await feedbackApi.thread(scope, receipt.threadId, controller.signal)
      if (!owns()) return
      if (thread.version < receipt.version) throw Error('Feedback result not current')
      removeFeedbackIntent(scope, intent)
      pending.current = null; setLast(receipt); setPhase('idle')
    } catch (caught) {
      if (!owns()) return
      const code = caught instanceof ApiError ? caught.code : undefined, status = caught instanceof ApiError ? caught.statusCode : 0
      if (!acknowledged && lookup && status === 404 && code === 'FeedbackRequestNotFound') { setPhase('retry'); setError('notRecorded') }
      else if (code === 'FeedbackRequestConflict') { setPhase('blocked'); setError('requestConflict') }
      else if (!acknowledged && !lookup && (code === 'FeedbackChanged' || code === 'FeedbackResolved' || [400, 413].includes(status) && code === 'FeedbackInvalid')) {
        try { removeFeedbackIntent(scope, intent); pending.current = null } catch { setPhase('blocked'); setError('storageUnavailable'); return }
        setPhase(status === 409 ? 'conflict' : 'idle'); setError(status === 409 ? 'conflict' : 'invalid')
      } else { setPhase('unknown'); setError([401, 403].includes(status) ? 'accessLost' : 'unknown') }
    } finally { locked.current = false; if (request.current === controller) request.current = null }
  }
  function start(intent: FeedbackIntent) {
    if (!owner.current.current() || locked.current || pending.current || phase !== 'idle' || !maximumBytes || initial.invalid) return
    if (new TextEncoder().encode(JSON.stringify(intent.body)).byteLength > maximumBytes) { setError('requestTooLarge'); return }
    try { pending.current = storeFeedbackIntent(scope, intent); setLast(null); void execute(pending.current, false) }
    catch { setPhase('blocked'); setError('storageUnavailable') }
  }
  return { phase, error, pending: pending.current, last, busy: phase === 'sending' || phase === 'checking', locked: phase !== 'idle', start,
    check: () => pending.current ? execute(pending.current, true) : Promise.resolve(),
    retry: () => phase === 'retry' && pending.current ? execute(pending.current, false) : Promise.resolve(),
    acceptLatest: () => { if (!pending.current && phase === 'conflict') { setPhase('idle'); setError(null) } },
  }
}
