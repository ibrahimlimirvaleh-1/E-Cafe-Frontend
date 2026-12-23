import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { manualPaymentApi } from './manualPaymentApi'
import { clearManualPaymentPending, manualPaymentStorageKey, ownsManualPaymentPending, readManualPaymentPending, storeManualPaymentPending, withManualPaymentLock } from './manualPaymentStorage'
import type { ManualPaymentScope } from './types/ManualPaymentScope'
import type { ManualPaymentPending } from './types/ManualPaymentPending'
import type { ManualPaymentPhase } from './types/ManualPaymentPhase'
import type { ManualPaymentRequest } from './types/ManualPaymentRequest'
import type { ManualPaymentReceipt } from './types/ManualPaymentReceipt'
import type { ManualPaymentContext } from './types/ManualPaymentContext'

export function useManualPaymentOperation(scope: ManualPaymentScope, reconcile: (signal: AbortSignal) => Promise<ManualPaymentContext>, setLock: (locked: boolean) => void, accessLost: () => void) {
  const [initial] = useState(() => { try { return { pending: readManualPaymentPending(scope), invalid: false } } catch { return { pending: null, invalid: true } } })
  const pending = useRef<ManualPaymentPending | null>(initial.pending), mounted = useRef(false), running = useRef(false), request = useRef<AbortController | null>(null), owner = useRef(scope)
  owner.current = scope
  const lockSupported = typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function'
  const [phase, setPhase] = useState<ManualPaymentPhase>(initial.invalid ? 'blocked' : initial.pending ? 'unknown' : lockSupported ? 'idle' : 'blocked')
  const [message, setMessage] = useState<string | null>(initial.invalid ? 'storageUnavailable' : initial.pending ? 'unknown' : lockSupported ? null : 'storageUnavailable')
  const [last, setLast] = useState<ManualPaymentReceipt | null>(null)
  const current = () => mounted.current && owner.current.key === scope.key && owner.current.current()
  const changePhase = (value: ManualPaymentPhase) => { setPhase(value); setLock(value !== 'idle') }
  useEffect(() => {
    mounted.current = true; setLock(initial.invalid || Boolean(initial.pending))
    const storage = (event: StorageEvent) => {
      if (!current() || running.current || event.key !== null && event.key !== manualPaymentStorageKey(scope)) return
      changePhase('unknown'); setMessage('changed')
      try { pending.current = readManualPaymentPending(scope) } catch { changePhase('blocked'); setMessage('storageUnavailable') }
    }
    window.addEventListener('storage', storage)
    return () => { mounted.current = false; request.current?.abort(); window.removeEventListener('storage', storage) }
  }, [])
  async function execute(lookup: boolean, fresh?: () => ManualPaymentRequest) {
    if (!current() || running.current) return
    running.current = true
    const controller = new AbortController(); request.current = controller
    changePhase(lookup ? 'checking' : 'sending'); setMessage(null); setLast(null)
    let acknowledged = false, value: ManualPaymentPending | null = null
    const owns = () => {
      if (!current() || controller.signal.aborted || !value || pending.current !== value) return false
      try { if (ownsManualPaymentPending(scope, value)) return true } catch { /* A different or unreadable intent must never be cleared. */ }
      changePhase('blocked'); setMessage('storageUnavailable'); return false
    }
    try {
      await withManualPaymentLock(scope, async () => {
        if (!current()) return
        if (fresh && readManualPaymentPending(scope)) throw Error('Pending manual payment')
        value = fresh ? storeManualPaymentPending(scope, fresh()) : readManualPaymentPending(scope)
        pending.current = value
        if (!value) {
          await reconcile(controller.signal)
          if (current() && !controller.signal.aborted) { changePhase('idle'); setMessage(null) }
          return
        }
        changePhase(lookup ? 'checking' : 'sending'); setMessage(null); setLast(null)
        if (!lookup && !value.body) { changePhase('blocked'); setMessage('storageUnavailable'); return }
        const receipt = lookup ? await manualPaymentApi.lookup(scope.tableSessionId, value.pointer.requestId, controller.signal, value.body ?? undefined) : await manualPaymentApi.record(scope.tableSessionId, value.body!, controller.signal)
        acknowledged = true
        if (!owns()) return
        await reconcile(controller.signal)
        if (!owns()) return
        clearManualPaymentPending(scope, value)
        pending.current = null; setLast(receipt); changePhase('idle'); setMessage('saved')
      })
    } catch (caught) {
      if (!current() || controller.signal.aborted) return
      if (!value) {
        let empty = false
        try { pending.current = readManualPaymentPending(scope); empty = pending.current === null } catch { /* An unreadable slot remains blocked. */ }
        changePhase(pending.current ? 'unknown' : 'blocked'); setMessage(pending.current ? 'unknown' : 'storageUnavailable')
        if (empty) setLock(false)
        return
      }
      if (!owns()) return
      const code = caught instanceof ApiError ? caught.code : undefined, status = caught instanceof ApiError ? caught.statusCode : 0
      if ([401, 403].includes(status)) accessLost()
      if (!acknowledged && lookup && status === 404 && ['ManualPaymentRequestNotFound', '5192'].includes(code || '')) { changePhase('retry'); setMessage('notRecorded') }
      else if (!acknowledged && !lookup && (status === 400 && ['ManualPaymentInvalid', '5189'].includes(code || '') || status === 409 && ['ManualPaymentChanged', '5190'].includes(code || ''))) {
        try { clearManualPaymentPending(scope, value); pending.current = null } catch { changePhase('blocked'); setMessage('storageUnavailable'); return }
        changePhase('conflict'); setMessage(status === 409 ? 'changed' : 'invalid')
      } else { changePhase('unknown'); setMessage(['ManualPaymentRequestConflict', '5191'].includes(code || '') ? 'requestConflict' : [401, 403].includes(status) ? 'accessLost' : 'unknown') }
    } finally { running.current = false; if (request.current === controller) request.current = null }
  }
  return { phase, message, last, pending: pending.current, busy: phase === 'sending' || phase === 'checking', locked: phase !== 'idle',
    start: (createBody: () => ManualPaymentRequest) => phase === 'idle' && !pending.current ? execute(false, createBody) : Promise.resolve(),
    check: () => execute(true), retry: () => phase === 'retry' && pending.current?.body ? execute(false) : Promise.resolve(),
    acceptLatest: async () => {
      if (!current() || running.current || pending.current || phase !== 'conflict') return
      running.current = true; const controller = new AbortController(); request.current = controller
      try { await reconcile(controller.signal); if (current() && !controller.signal.aborted) { changePhase('idle'); setMessage(null) } }
      catch { if (current()) setMessage('loadFailed') }
      finally { running.current = false; if (request.current === controller) request.current = null }
    },
  }
}
