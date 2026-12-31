import { RoleIds } from '../../shared/auth/authz'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { initialSelectionApi } from './initialSelectionApi'
import { parseInitialSelectionRequest } from './initialSelectionContracts'
import { clearInitialIntent, initialSelectionKey, readInitialIntent, readInitialPointer, storeInitialIntent, withInitialSelectionLock } from './initialSelectionIntent'
import { InitialSelectionRecoveryError } from './InitialSelectionRecoveryError'
import type { InitialSelectionScope } from './types/InitialSelectionScope'
import type { InitialSelectionRequest } from './types/InitialSelectionRequest'
import type { InitialSelectionDraftRequest } from './types/InitialSelectionDraftRequest'
import type { InitialSelectionReceipt } from './types/InitialSelectionReceipt'
import { validSelectionRequestId } from '../reservationSelection/selectionContracts'
const denied = (e: unknown) => e instanceof ApiError && [401, 403].includes(e.statusCode)
const missing = (e: unknown) => e instanceof ApiError && e.statusCode === 404
export function useInitialSelectionCreation(scope: InitialSelectionScope, onSaved: (receipt: InitialSelectionReceipt) => void, onRejected: () => void, recoveryRequestId?: string) {
  const auth = useAuth(), epoch = auth.scopeRevision.split(':')[0], callbacks = useRef({ onSaved, onRejected }); callbacks.current = { onSaved, onRejected }
  const [phase, setPhase] = useState<'idle' | 'unknown' | 'blocked' | 'denied'>('idle'), [busy, setBusy] = useState(false), [errorKey, setErrorKey] = useState(''), [retryBody, setRetryBody] = useState<InitialSelectionRequest | null>(null)
  const owner = useRef<symbol | null>(null), mounted = useRef(false), controllers = useRef(new Set<AbortController>())
  const pendingRequest = useRef<string | null>(null)
  const currentSession = () => mounted.current && auth.isCurrentSession(scope.userId, epoch, RoleIds.Customer, '')
  async function run(work: (signal: AbortSignal, current: () => boolean) => Promise<void>) {
    if (owner.current || !currentSession()) return
    const token = Symbol(), controller = new AbortController(); owner.current = token; controllers.current.add(controller); setBusy(true); setErrorKey('')
    const current = () => currentSession() && owner.current === token && !controller.signal.aborted
    try { await work(controller.signal, current) } catch (e) { if (current()) { if (denied(e)) setPhase('denied'); setErrorKey(denied(e) ? 'denied' : e instanceof InitialSelectionRecoveryError ? e.key : 'failed') } }
    finally { controllers.current.delete(controller); if (owner.current === token) { owner.current = null; if (currentSession()) setBusy(false) } }
  }
  async function finish(receipt: InitialSelectionReceipt, body: InitialSelectionRequest | undefined, signal: AbortSignal, current: () => boolean) {
    if (!current()) return
    await initialSelectionApi.verify(receipt, signal, body)
    if (!current()) return
    // Storage cleanup cannot turn a verified committed reservation back into an unknown outcome.
    try { clearInitialIntent(scope, receipt.requestId) } catch { /* A retained pointer can only recover this same committed result. */ }
    setRetryBody(null); callbacks.current.onSaved(receipt)
  }
  async function recover(requestId: string, signal: AbortSignal, current: () => boolean) {
    pendingRequest.current = requestId
    setPhase('unknown'); setRetryBody(null)
    const stored = readInitialIntent(scope), body = stored?.preselectionRequestId === requestId ? stored : undefined
    let receipt: InitialSelectionReceipt
    try { receipt = await initialSelectionApi.lookup(scope.restaurantId, requestId, signal) }
    catch (e) {
      if (!current()) return false
      if (denied(e)) throw e
      setErrorKey('unknown')
      if (missing(e)) { if (recoveryRequestId === undefined) setRetryBody(body || null); return true }
      return false
    }
    // A found UUID proves application. A later missing snapshot cannot authorize another POST or clear this intent.
    try { await finish(receipt, body, signal, current) }
    catch (e) { if (!current()) return false; if (denied(e)) throw e; setErrorKey('unknown') }
    return false
  }
  async function send(body: InitialSelectionRequest, signal: AbortSignal, current: () => boolean) {
    if (!current()) return
    storeInitialIntent(scope, body); setPhase('unknown'); setRetryBody(null)
    try { const receipt = await initialSelectionApi.create(scope.restaurantId, body, signal); await finish(receipt, body, signal, current) }
    catch (e) {
      if (!current()) return
      if (denied(e)) throw e
      if (e instanceof ApiError && ['PreselectionRequestConflict', '5143'].includes(String(e.code))) { setPhase('blocked'); setErrorKey('keyConflict'); return }
      if (e instanceof ApiError && [400, 409, 422].includes(e.statusCode)) {
        const notApplied = await recover(body.preselectionRequestId, signal, current)
        if (!current() || !notApplied) return
        clearInitialIntent(scope, body.preselectionRequestId); setPhase('idle'); setRetryBody(null)
        setErrorKey(['PreselectionDisabled', '5139', 'PreselectionFlowNotReady', '5138', 'PackageModuleUnavailable', '5213'].includes(String(e.code)) ? 'disabled' : 'reviewRequired'); callbacks.current.onRejected()
      } else setErrorKey('unknown')
    }
  }
  async function checkPending(signal: AbortSignal, current: () => boolean) {
    const storedId = readInitialPointer(scope)
    if (recoveryRequestId !== undefined && storedId !== recoveryRequestId) {
      setPhase('unknown')
      setRetryBody(null)
      setErrorKey('unknown')
      return
    }
    const requestId = storedId || pendingRequest.current
    if (requestId) await recover(requestId, signal, current)
  }
  useEffect(() => {
    mounted.current = true; void run(checkPending)
    return () => { mounted.current = false; owner.current = null; for (const controller of controllers.current) controller.abort(); controllers.current.clear() }
  }, [])
  useEffect(() => {
    if (recoveryRequestId !== undefined) return
    const onStorage = (event: StorageEvent) => { if (event.key !== initialSelectionKey(scope) || owner.current || !currentSession()) return; void run(async (signal, current) => { const id = readInitialPointer(scope) || (validSelectionRequestId(event.oldValue) ? event.oldValue : null); if (id) await recover(id, signal, current) }) }
    window.addEventListener('storage', onStorage); return () => window.removeEventListener('storage', onStorage)
  }, [])
  return { phase, busy, errorKey, canRetry: Boolean(retryBody),
    create: (draft: InitialSelectionDraftRequest) => { if (recoveryRequestId !== undefined || phase !== 'idle') return; void run((signal, current) => withInitialSelectionLock(scope, async () => { if (!current()) return; const pending = readInitialPointer(scope); if (pending) await recover(pending, signal, current); else await send(parseInitialSelectionRequest({ ...draft, preselectionRequestId: crypto.randomUUID() }), signal, current) })) },
    check: () => void run(checkPending),
    retry: () => { if (recoveryRequestId !== undefined || !retryBody || phase !== 'unknown') return; void run((signal, current) => withInitialSelectionLock(scope, async () => { if (!current() || readInitialPointer(scope) !== retryBody.preselectionRequestId) return; const notApplied = await recover(retryBody.preselectionRequestId, signal, current); if (current() && notApplied) await send(retryBody, signal, current) })) },
  }
}
