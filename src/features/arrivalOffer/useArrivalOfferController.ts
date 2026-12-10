import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { i18n } from '../../shared/i18n/i18n'
import { arrivalOfferApi } from './arrivalOfferApi'
import { arrivalOfferPointerKey, clearArrivalIntent, readArrivalIntent, readArrivalPointer, storeArrivalIntent, withArrivalOfferLock } from './arrivalOfferIntent'
import { ArrivalOfferRecoveryError } from './ArrivalOfferRecoveryError'
import { arrivalOfferRejectionKey } from './arrivalOfferMessages'
import type { ArrivalOfferScope } from './types/ArrivalOfferScope'
import type { ArrivalOfferContext } from './types/ArrivalOfferContext'
import type { ArrivalOfferSnapshot } from './types/ArrivalOfferSnapshot'
import type { ArrivalConsent } from './types/ArrivalConsent'
import type { ArrivalQuoteReceipt } from './types/ArrivalQuoteReceipt'
import type { ArrivalConsentReceipt } from './types/ArrivalConsentReceipt'
import type { ArrivalOfferIntent } from './types/ArrivalOfferIntent'
import type { ArrivalOfferPointer } from './types/ArrivalOfferPointer'

const denied = (e: unknown) => e instanceof ApiError && [401, 403].includes(e.statusCode)
const missing = (e: unknown) => e instanceof ApiError && e.statusCode === 404
const tr = (key: string) => i18n.t('ui.arrivalOffer.' + key)
const sameOffer = (a: ArrivalOfferSnapshot | null, b: ArrivalOfferSnapshot | null) => Boolean(a && b && a.id === b.id && a.revision === b.revision)
const sameIntent = (a: ArrivalOfferPointer, b: ArrivalOfferPointer) => a.kind === b.kind && JSON.stringify(a.body) === JSON.stringify(b.body)

export function useArrivalOfferController(scope: ArrivalOfferScope, viewer: 'customer' | 'restaurant' | 'waiter') {
  const auth = useAuth(), epoch = auth.scopeRevision.split(':')[0]
  const [context, setContext] = useState<ArrivalOfferContext | null>(null)
  const [review, setReview] = useState<ArrivalOfferSnapshot | null>(null)
  const reviewRef = useRef(review); reviewRef.current = review
  const [previous, setPrevious] = useState<ArrivalOfferSnapshot | null>(null)
  const [candidate, setCandidate] = useState<ArrivalOfferSnapshot | null>(null)
  const [applied, setApplied] = useState<ArrivalConsent | null>(null)
  const [checked, setChecked] = useState(false), [busy, setBusy] = useState(false)
  const [errorKey, setErrorKey] = useState('')
  const [phase, setPhase] = useState<'loading' | 'ready' | 'unknown' | 'stale' | 'comparison' | 'denied' | 'missing'>('loading')
  const [retryIntent, setRetryIntent] = useState<ArrivalOfferIntent | null>(null)
  const mounted = useRef(false), inFlight = useRef<symbol | null>(null), controllers = useRef(new Set<AbortController>())
  const currentSession = () => mounted.current && auth.isCurrentSession(scope.userId, epoch, auth.user?.roleId, auth.user?.restaurantId || '')
  async function run(work: (signal: AbortSignal, current: () => boolean) => Promise<void>) {
    if (inFlight.current || !currentSession()) return
    const owner = Symbol(), controller = new AbortController()
    inFlight.current = owner; controllers.current.add(controller); setBusy(true); setChecked(false); setErrorKey('')
    const current = () => currentSession() && inFlight.current === owner && !controller.signal.aborted
    try { await work(controller.signal, current) }
    catch (e) {
      if (!current()) return
      if (denied(e)) { setPhase('denied'); setContext(null); setReview(null); setPrevious(null); setCandidate(null); setApplied(null); setRetryIntent(null) }
      else if (missing(e)) { setPhase('missing'); setContext(null); setReview(null); setApplied(null) }
      else { setPhase(p => p === 'loading' ? 'ready' : p); setErrorKey(e instanceof ArrivalOfferRecoveryError ? e.key : 'loadFailed') }
    } finally { controllers.current.delete(controller); if (inFlight.current === owner) { inFlight.current = null; if (currentSession()) setBusy(false) } }
  }
  function install(value: ArrivalOfferContext) {
    setContext(value); setChecked(false); setApplied(value.consent); setCandidate(null)
    const old = reviewRef.current
    if (old && (!sameOffer(old, value.offer) || !value.offer?.termsCurrent)) { setPrevious(old); setPhase('stale') }
    else { reviewRef.current = value.offer; setReview(value.offer); setPhase(value.offer && !value.offer.termsCurrent ? 'stale' : 'ready') }
  }
  function acceptQuote(receipt: ArrivalQuoteReceipt, purpose: 'initial' | 'remove' | 'recheck', current: () => boolean) {
    if (!current()) return
    clearArrivalIntent(scope, receipt.requestId)
    const offer = receipt.context.offer
    const old = reviewRef.current
    setContext(receipt.context); setApplied(receipt.context.consent); setChecked(false); setRetryIntent(null)
    if (!offer) { setPhase('ready'); return }
    const appliedIsCurrent = offer.id === receipt.appliedOfferId && offer.revision === receipt.appliedOfferRevision
    if (!appliedIsCurrent || old && !sameOffer(old, offer) && purpose === 'recheck') { setPrevious(old); setCandidate(offer); setPhase('comparison') }
    else { reviewRef.current = offer; setReview(offer); setPrevious(null); setCandidate(null); setPhase(offer.termsCurrent ? 'ready' : 'stale') }
  }
  function acceptConsent(receipt: ArrivalConsentReceipt, current: () => boolean) {
    if (!current()) return
    clearArrivalIntent(scope, receipt.requestId)
    setContext(receipt.context); setApplied(receipt.consent); setChecked(false); setRetryIntent(null)
    if (!sameOffer(reviewRef.current, receipt.context.offer) || !receipt.context.offer?.termsCurrent) { setPrevious(reviewRef.current); setPhase('stale') }
    else setPhase('ready')
  }
  async function recover(pointer: ArrivalOfferPointer, signal: AbortSignal, current: () => boolean) {
    setPhase('unknown'); setRetryIntent(null); setChecked(false)
    const stored = readArrivalIntent(scope), local = stored && sameIntent(stored, pointer) ? stored : null
    try {
      if (pointer.kind === 'quote') { const r = await arrivalOfferApi.recoverQuote(scope, pointer.body, signal); acceptQuote(r, local?.kind === 'quote' ? local.purpose || 'recheck' : 'recheck', current) }
      else { const r = await arrivalOfferApi.recoverConsent(scope, pointer.body, local?.kind === 'consent' ? local.review : undefined, signal); acceptConsent(r, current) }
    } catch (e) { if (!current()) return; if (denied(e)) throw e; if (missing(e)) setRetryIntent(local); setErrorKey('unknown') }
  }
  async function send(intent: ArrivalOfferIntent, signal: AbortSignal, current: () => boolean) {
    if (!current()) return
    storeArrivalIntent(scope, intent); setPhase('unknown'); setRetryIntent(null); setChecked(false)
    try {
      if (intent.kind === 'quote') { const r = await arrivalOfferApi.quote(scope, intent.body, signal); acceptQuote(r, intent.purpose || 'recheck', current) }
      else { const r = await arrivalOfferApi.consent(scope, intent.body, intent.review, signal); acceptConsent(r, current) }
    } catch (e) {
      if (!current()) return
      if (denied(e)) throw e
      if (e instanceof ApiError && [400, 409].includes(e.statusCode)) {
        // A rejected intent must not become success by looking up a different original body.
        const value = await arrivalOfferApi.get(scope, viewer, signal)
        if (!current()) return
        clearArrivalIntent(scope, intent.body.requestId); setContext(value); setApplied(value.consent); setPrevious(reviewRef.current); setCandidate(null); setPhase(value.consentCurrent && sameOffer(reviewRef.current, value.offer) && value.offer?.termsCurrent ? 'ready' : 'stale'); setChecked(false); setErrorKey(value.consentCurrent ? '' : arrivalOfferRejectionKey(e))
      } else setErrorKey('unknown')
    }
  }
  useEffect(() => {
    mounted.current = true
    void run(async (signal, current) => {
      const value = await arrivalOfferApi.get(scope, viewer, signal)
      if (!current()) return
      install(value)
      if (viewer === 'customer') { const pending = readArrivalPointer(scope); if (pending) await recover(pending, signal, current) }
    })
    return () => { mounted.current = false; inFlight.current = null; for (const controller of controllers.current) controller.abort(); controllers.current.clear() }
  }, [])
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (viewer !== 'customer' || event.key !== arrivalOfferPointerKey(scope) || !currentSession() || inFlight.current) return
      void run(async (signal, current) => {
        const pending = readArrivalPointer(scope)
        if (pending) { await recover(pending, signal, current); return }
        const value = await arrivalOfferApi.get(scope, viewer, signal)
        if (current()) install(value)
      })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const customer = viewer === 'customer' && auth.user?.roleId === '5'
  const canQuote = Boolean(customer && context?.canRequestQuote && context.available && !busy && phase !== 'unknown' && ['ready', 'stale'].includes(phase))
  const canReview = Boolean(customer && context?.canConsent && context.available && review?.termsCurrent && context.offer?.termsCurrent && sameOffer(review, context.offer) && review.selectionRevision === context.selectionRevision && review.items.some(l => l.included) && !context.consentCurrent && phase === 'ready' && !busy && !errorKey)
  const requestQuote = (removeId?: number) => {
    if (!canQuote || !context || removeId !== undefined && (!review || phase !== 'ready' || !sameOffer(review, context.offer) || review.items.find(l => l.itemId === removeId)?.excludedByCustomer !== false)) return
    void run((signal, current) => withArrivalOfferLock(scope, async () => {
      if (!current()) return
      const pending = readArrivalPointer(scope)
      if (pending) { await recover(pending, signal, current); return }
      const excluded = context.offer?.items.filter(l => l.excludedByCustomer).map(l => l.itemId) || []
      if (removeId !== undefined && !excluded.includes(removeId)) excluded.push(removeId)
      await send({ kind: 'quote', purpose: removeId !== undefined ? 'remove' : review ? 'recheck' : 'initial', body: { requestId: crypto.randomUUID(), expectedSelectionRevision: context.selectionRevision, expectedOfferRevision: context.offer?.revision || 0, excludedItemIds: excluded.sort((a, b) => a - b) } }, signal, current)
    }))
  }
  const confirm = () => {
    if (!checked || !canReview || !review) return
    void run((signal, current) => withArrivalOfferLock(scope, async () => {
      if (!current()) return
      const pending = readArrivalPointer(scope)
      if (pending) { await recover(pending, signal, current); return }
      await send({ kind: 'consent', body: { requestId: crypto.randomUUID(), offerId: review.id, expectedOfferRevision: review.revision, accepted: true }, review }, signal, current)
    }))
  }
  const refresh = () => void run(async (signal, current) => {
    const pending = customer ? readArrivalPointer(scope) : null
    if (pending) { await recover(pending, signal, current); return }
    const value = await arrivalOfferApi.get(scope, viewer, signal)
    if (current()) install(value)
  })
  const retry = () => {
    if (!retryIntent) return
    void run((signal, current) => withArrivalOfferLock(scope, async () => {
      if (!current()) return
      const pointer = readArrivalPointer(scope)
      if (!pointer || !sameIntent(pointer, retryIntent)) return
      try {
        if (pointer.kind === 'quote') { const r = await arrivalOfferApi.recoverQuote(scope, pointer.body, signal); acceptQuote(r, retryIntent.kind === 'quote' ? retryIntent.purpose || 'recheck' : 'recheck', current) }
        else { const r = await arrivalOfferApi.recoverConsent(scope, pointer.body, retryIntent.kind === 'consent' ? retryIntent.review : undefined, signal); acceptConsent(r, current) }
      } catch (e) { if (current() && missing(e)) await send(retryIntent, signal, current); else throw e }
    }))
  }
  return { context, review, previous, candidate, applied, checked, busy, phase, error: errorKey ? tr(errorKey) : '', canQuote, canReview, canRetry: Boolean(retryIntent), requestQuote, confirm, refresh, retry,
    check: (value: boolean) => { if (canReview) setChecked(value) },
    useCandidate: () => { if (!busy && candidate && sameOffer(candidate, context?.offer || null)) { reviewRef.current = candidate; setReview(candidate); setPrevious(null); setCandidate(null); setChecked(false); setErrorKey(''); setPhase(candidate.termsCurrent ? 'ready' : 'stale') } },
  }
}
