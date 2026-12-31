import { RoleIds } from '../../shared/auth/authz'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { conversionApi } from './conversionApi'
import { ConversionRecoveryError } from './ConversionRecoveryError'
import { clearConversionIntent, conversionKey, dispatchKey, readConversionIntent, storeConversionIntent, withConversionLock } from './conversionIntent'
import type { ConversionScope } from './types/ConversionScope'
import type { ConversionContext } from './types/ConversionContext'
import type { ConversionRequest } from './types/ConversionRequest'
import type { ArrivalConsent } from '../arrivalOffer/types/ArrivalConsent'
const denied = (e: unknown) => e instanceof ApiError && [401, 403].includes(e.statusCode)
const missing = (e: unknown) => e instanceof ApiError && e.statusCode === 404
const changed = (e: unknown) => e instanceof ApiError && ['ConversionConsentChanged', '5157'].includes(String(e.code))
const packageUnavailable = 'PackageModuleUnavailable'
export function useOrderConversion(scope: ConversionScope, viewer: 'customer' | 'restaurant' | 'waiter', expectedSessionId?: number | null, canCreateOrders?: boolean) {
  const auth = useAuth(), epoch = auth.scopeRevision.split(':')[0]
  const [context, setContext] = useState<ConversionContext | null>(null), contextRef = useRef(context); contextRef.current = context
  const [review, setReview] = useState<ArrivalConsent | null>(null)
  const reviewRef = useRef(review); reviewRef.current = review
  const [phase, setPhase] = useState<'loading' | 'ready' | 'unknown' | 'denied' | 'missing'>('loading')
  const [busy, setBusy] = useState(false), [errorKey, setErrorKey] = useState('')
  const [retryBody, setRetryBody] = useState<ConversionRequest | null>(null), [restored, setRestored] = useState(false)
  const [sendUnknown, setSendUnknown] = useState(false), [sendFailure, setSendFailure] = useState<unknown>(null)
  const mounted = useRef(false), owner = useRef<symbol | null>(null), controllers = useRef(new Set<AbortController>())
  const sessionCurrent = () => mounted.current && auth.isCurrentSession(scope.userId, epoch, auth.user?.roleId, auth.user?.restaurantId || '')
  async function run(work: (signal: AbortSignal, current: () => boolean) => Promise<void>) {
    if (owner.current || !sessionCurrent()) return
    const op = Symbol(), controller = new AbortController(); owner.current = op; controllers.current.add(controller); setBusy(true); setErrorKey('')
    const current = () => sessionCurrent() && owner.current === op && !controller.signal.aborted
    try { await work(controller.signal, current) }
    catch (e) { if (!current()) return; if (denied(e)) { setPhase('denied'); setContext(null); setReview(null); setRetryBody(null) } else if (missing(e)) { setPhase('missing'); setContext(null); setReview(null) } else { setErrorKey(e instanceof ConversionRecoveryError ? e.key : 'loadFailed'); setPhase(p => p === 'loading' ? 'ready' : p) } }
    finally { controllers.current.delete(controller); if (owner.current === op) { owner.current = null; if (sessionCurrent()) setBusy(false) } }
  }
  function install(value: ConversionContext, recovered = false) {
    contextRef.current = value; setContext(value); setPhase('ready'); setRetryBody(null)
    const previous = reviewRef.current
    if (previous && !value.conversion && (previous.id !== value.candidateConsent?.id || previous.offerId !== value.candidateConsent?.offerId || previous.offerRevision !== value.candidateConsent?.offerRevision)) setErrorKey('changed')
    if (value.conversion) { setReview(null); setRestored(recovered); const order = value.conversion.order, pendingSend = localStorage.getItem(dispatchKey(scope)); if (pendingSend === String(order.id) && order.sentToKitchenAt) localStorage.removeItem(dispatchKey(scope)); setSendUnknown(pendingSend === String(order.id) && !order.sentToKitchenAt) }
  }
  async function recover(body: ConversionRequest, signal: AbortSignal, current: () => boolean) {
    setPhase('unknown'); setRetryBody(null); setReview(null)
    let notFound = false
    try { const receipt = await conversionApi.recover(scope, body, signal); if (current()) { clearConversionIntent(scope, body.requestId); install(receipt.context, true) }; return false }
    catch (e) { if (!current()) return; if (denied(e)) throw e; notFound = missing(e) }
    try {
      const value = await conversionApi.get(scope, viewer, signal)
      if (!current()) return
      if (value.conversion) { clearConversionIntent(scope, body.requestId); install(value, true); return }
      contextRef.current = value; setContext(value); setPhase('unknown'); setErrorKey('unknown'); if (notFound) setRetryBody(body)
      return notFound
    } catch (e) { if (!current()) return; if (denied(e)) throw e; setErrorKey('unknown') }
  }
  async function sendCreate(body: ConversionRequest, signal: AbortSignal, current: () => boolean) {
    if (!current()) return
    storeConversionIntent(scope, body); setPhase('unknown'); setRetryBody(null); setReview(null)
    try { const receipt = await conversionApi.create(scope, body, signal); if (current()) { clearConversionIntent(scope, body.requestId); install(receipt.context, receipt.isReplay) } }
    catch (e) {
      if (!current()) return
      const packageDenied = e instanceof ApiError && [400, 403, 409, 422].includes(e.statusCode) && [packageUnavailable, '5213'].includes(String(e.code))
      if (denied(e) && !packageDenied) throw e
      if (packageDenied || e instanceof ApiError && [400, 409].includes(e.statusCode)) {
        const value = await conversionApi.get(scope, viewer, signal)
        if (!current()) return
        clearConversionIntent(scope, body.requestId)
        install(packageDenied && !value.conversion ? { ...value, canConvert: false, unavailableReasonCode: packageUnavailable } : value, Boolean(value.conversion))
        if (!value.conversion && !packageDenied) setErrorKey(changed(e) ? 'customerOnlyConsent' : 'changed')
      } else setErrorKey('unknown')
    }
  }
  async function load(signal: AbortSignal, current: () => boolean) {
    const pending = viewer === 'waiter' ? readConversionIntent(scope) : null
    if (pending) { await recover(pending, signal, current); return }
    const value = await conversionApi.get(scope, viewer, signal); if (current()) install(value, Boolean(value.conversion))
  }
  useEffect(() => { mounted.current = true; void run(load); return () => { mounted.current = false; owner.current = null; for (const c of controllers.current) c.abort(); controllers.current.clear() } }, [])
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (viewer === 'waiter' && event.key === conversionKey(scope) && !owner.current && sessionCurrent()) void run(load) }
    window.addEventListener('storage', onStorage); return () => window.removeEventListener('storage', onStorage)
  }, [])
  const matchingSession = expectedSessionId === undefined || expectedSessionId === context?.tableSessionId
  const packageBlocked = !context?.conversion && (canCreateOrders === false || context?.unavailableReasonCode === packageUnavailable)
  const canCreate = Boolean(!packageBlocked && viewer === 'waiter' && auth.user?.roleId === RoleIds.Waiter && matchingSession && context?.canConvert && context.candidateConsent && context.tableSessionId && !context.conversion && !busy && phase === 'ready')
  const reviewCurrent = Boolean(review && context?.candidateConsent?.id === review.id && context.candidateConsent.offerId === review.offerId && context.candidateConsent.offerRevision === review.offerRevision && context.candidateConsent.selectionRevision === review.selectionRevision)
  const confirm = () => {
    const value = contextRef.current
    if (!canCreate || !reviewCurrent || !review || !value?.tableSessionId) return
    const body = { requestId: crypto.randomUUID(), expectedTableSessionId: value.tableSessionId, expectedSelectionRevision: review.selectionRevision, offerId: review.offerId, expectedOfferRevision: review.offerRevision, consentId: review.id }
    void run((signal, current) => withConversionLock(scope, async () => { if (!current()) return; const pending = readConversionIntent(scope); if (pending) await recover(pending, signal, current); else await sendCreate(body, signal, current) }))
  }
  const retry = () => { if (!retryBody || packageBlocked || viewer !== 'waiter') return; void run((signal, current) => withConversionLock(scope, async () => { if (!current()) return; const body = readConversionIntent(scope); if (!body || JSON.stringify(body) !== JSON.stringify(retryBody)) return; const notApplied = await recover(body, signal, current); if (current() && notApplied && !contextRef.current?.conversion && contextRef.current?.unavailableReasonCode !== packageUnavailable) await sendCreate(body, signal, current) })) }
  const send = () => {
    const saved = context?.conversion
    if (viewer !== 'waiter' || !matchingSession || !context?.canSendToKitchen || !saved || busy || phase !== 'ready') return
    void run((signal, current) => withConversionLock(scope, async () => {
      if (!current()) return
      localStorage.setItem(dispatchKey(scope), String(saved.order.id)); setSendFailure(null); setSendUnknown(true)
      try {
        await conversionApi.send(scope, saved, signal)
        if (!current()) return
        const value = await conversionApi.get(scope, viewer, signal)
        if (!current()) return
        if (value.conversion?.order.id !== saved.order.id || !value.conversion.order.sentToKitchenAt) throw new Error('Unverified dispatch readback')
        localStorage.removeItem(dispatchKey(scope)); install(value, true); setSendUnknown(false)
      } catch (e) {
        if (!current()) return
        if (denied(e)) throw e
        if (e instanceof ApiError && [400, 404, 409, 422].includes(e.statusCode)) { localStorage.removeItem(dispatchKey(scope)); setSendUnknown(false); setSendFailure(e) }
        else setSendUnknown(true)
      }
    }))
  }
  return { context, review, phase, busy, errorKey, restored, sendUnknown, sendFailure, canCreate, packageBlocked, matchingSession, canSend: Boolean(viewer === 'waiter' && matchingSession && context?.canSendToKitchen), reviewCurrent, canRetry: Boolean(retryBody && !packageBlocked), refresh: () => void run(load), openReview: () => { if (canCreate) setReview(context!.candidateConsent) }, closeReview: () => { if (!busy) setReview(null) }, confirm, retry, send }
}
