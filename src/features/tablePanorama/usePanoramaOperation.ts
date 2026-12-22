import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { panoramaApi, validPanoramaIntent } from './panoramaApi'
import type { PanoramaScope } from './types/PanoramaScope'
import type { PanoramaIntent } from './types/PanoramaIntent'

export function usePanoramaOperation(scope: PanoramaScope, refresh: (signal: AbortSignal) => Promise<unknown>, invalidate: () => void) {
  const [initial] = useState(() => { try { const raw = sessionStorage.getItem(scope.key); const value: unknown = raw ? JSON.parse(raw) : null; if (value !== null && !validPanoramaIntent(value)) throw Error(); return { intent: value as PanoramaIntent | null, blocked: false } } catch { return { intent: null, blocked: true } } })
  const pending = useRef(initial.intent), mounted = useRef(false), lock = useRef(false), request = useRef<AbortController | null>(null), refreshRef = useRef(refresh), invalidateRef = useRef(invalidate)
  const [completed, setCompleted] = useState<PanoramaIntent | null>(null)
  refreshRef.current = refresh
  invalidateRef.current = invalidate
  const [intent, setIntent] = useState(initial.intent), [phase, setPhase] = useState<'idle' | 'busy' | 'unknown' | 'missing' | 'blocked'>(initial.blocked ? 'blocked' : initial.intent ? 'unknown' : 'idle'), [message, setMessage] = useState<string | null>(initial.blocked ? 'storageUnavailable' : initial.intent ? 'unknown' : null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort() } }, [])
  const owns = (value: PanoramaIntent) => {
    if (!mounted.current || !scope.current() || pending.current !== value) return false
    try { if (sessionStorage.getItem(scope.key) === JSON.stringify(value)) return true } catch { /* Never replace a missing or newer stored intent. */ }
    setPhase('blocked'); setMessage('storageUnavailable'); return false
  }
  async function run(value: PanoramaIntent, lookup: boolean) {
    if (lock.current || !owns(value)) return
    lock.current = true; const controller = new AbortController(); request.current = controller; setPhase('busy'); setMessage(null)
    try {
      await panoramaApi.operation(scope, value, controller.signal, lookup)
      if (!owns(value) || controller.signal.aborted) return
      await refreshRef.current(controller.signal)
      if (!owns(value) || controller.signal.aborted) return
      sessionStorage.removeItem(scope.key); pending.current = null; setIntent(null); setPhase('idle'); setMessage('saved'); setCompleted(value)
    } catch (error) {
      if (!mounted.current || !scope.current() || controller.signal.aborted) return
      if (!owns(value)) { setPhase('blocked'); setMessage('storageUnavailable'); return }
      if (error instanceof ApiError && [401, 403].includes(error.statusCode)) invalidateRef.current()
      // A missing receipt is not proof of failure unless the scoped lookup explicitly says so.
      if (lookup && error instanceof ApiError && error.statusCode === 404 && error.code === 'TablePanoramaRequestNotFound') {
        try { await refreshRef.current(controller.signal); if (!owns(value) || controller.signal.aborted) return; setPhase('missing'); setMessage('notRecorded'); return } catch { /* Keep the original intent when readback is not authoritative. */ }
      }
      setPhase('unknown'); setMessage(error instanceof ApiError && error.statusCode === 409 ? 'conflict' : 'unknown')
    } finally { lock.current = false }
  }
  function start(value: PanoramaIntent) {
    if (lock.current || pending.current || phase === 'blocked' || !mounted.current || !scope.current() || !validPanoramaIntent(value)) return
    try {
      if (sessionStorage.getItem(scope.key) !== null) throw Error()
      sessionStorage.setItem(scope.key, JSON.stringify(value)); if (sessionStorage.getItem(scope.key) !== JSON.stringify(value)) throw Error()
    } catch { setPhase('blocked'); setMessage('storageUnavailable'); return }
    pending.current = value; setIntent(value); void run(value, false)
  }
  function discard() {
    const value = pending.current
    if (phase !== 'missing' || !value || !owns(value)) return
    try { sessionStorage.removeItem(scope.key); pending.current = null; setIntent(null); setPhase('idle'); setMessage('reviewDraft') } catch { setPhase('blocked'); setMessage('storageUnavailable') }
  }
  return { intent, phase, message, completed, locked: phase !== 'idle', start, check: () => pending.current && void run(pending.current, true), retrySame: () => phase === 'missing' && pending.current && void run(pending.current, false), discard }
}
