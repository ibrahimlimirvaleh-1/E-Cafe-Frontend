import { useEffect, useId, useRef, useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { ArrivalConsentHistory } from '../arrivalOffer/ArrivalConsentHistory'
import { ArrivalConsentResult } from '../arrivalOffer/ArrivalConsentResult'
import { customerConsentIsCurrent, customerOfferStatus } from './customerOfferState'
import { CustomerOfferRows } from './CustomerOfferRows'
import { ProductPhoto } from '../productPhotos/ProductPhoto'
import type { CustomerOfferPanelProps } from './types/CustomerOfferPanelProps'
import '../arrivalOffer/arrival-offer.css'

export function CustomerOfferPanel({ state, scope, depositAmount, timeZone, readOnly = false, awaitingConversion = false, onRefresh }: CustomerOfferPanelProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.customerPreselection.' + key), old = (key: string) => t('ui.arrivalOffer.' + key), checkId = useId()
  const root = useRef<HTMLElement>(null), focusAfterWork = useRef(false), removalInFlight = useRef<number | null>(null), cancelledRemoval = useRef<number | null>(null)
  const [removal, setRemoval] = useState<{ itemId: number; offerId: number; revision: number } | null>(null), [removedNotice, setRemovedNotice] = useState(false), [historyOpen, setHistoryOpen] = useState(false)
  const context = state.context, offer = state.review
  const removalId = removal && removal.offerId === offer?.id && removal.revision === offer.revision ? removal.itemId : null
  useEffect(() => {
    if (removalId) root.current?.querySelector<HTMLElement>('[data-confirm-remove]')?.focus({ preventScroll: true })
    else if (cancelledRemoval.current !== null) { root.current?.querySelector<HTMLElement>(`[data-remove-product="${cancelledRemoval.current}"]`)?.focus({ preventScroll: true }); cancelledRemoval.current = null }
  }, [removalId])
  useEffect(() => {
    if (state.busy || state.phase === 'unknown') return
    if (removalInFlight.current !== null) { setRemovedNotice(Boolean(state.context?.offer?.items.some(line => line.itemId === removalInFlight.current && line.excludedByCustomer))); removalInFlight.current = null }
    if (!focusAfterWork.current) return
    const target = ['[data-use-updated]', '[data-check-outcome]', '.arrival-consent input:not(:disabled)', '.arrival-accepted h3', 'h2'].map(selector => root.current?.querySelector<HTMLElement>(selector)).find(Boolean)
    target?.focus({ preventScroll: true }); focusAfterWork.current = false
  }, [state.busy, state.phase, state.context?.offer?.id, state.context?.offer?.revision])
  if (state.phase === 'missing') return null
  if (state.phase === 'loading') return <p role="status">{old('loading')}</p>
  if (!context || state.phase === 'denied') return state.error || state.phase === 'denied' ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{old(state.phase === 'denied' ? 'denied' : 'loadFailed')}</p><Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}>{old('refresh')}</Button></StatusMessage> : null
  if (!context.selectionRevision && !context.offer && !context.consent) return null
  const status = customerOfferStatus(context, state.phase, state.busy, state.error)
  const currentConsent = state.phase === 'ready' && !state.error && customerConsentIsCurrent(context) ? context.consent : null
  const historicalConsent = state.applied && state.applied.id !== currentConsent?.id ? state.applied : !currentConsent ? context.consent : null
  const currentView = Boolean(offer && context.offer?.id === offer.id && context.offer.revision === offer.revision)
  const showConsent = !readOnly && state.phase === 'ready' && state.canReview && !currentConsent && offer?.items.some(line => line.included)
  const canRemove = !readOnly && !currentConsent && state.canQuote && state.phase === 'ready' && currentView
  const needsQuote = !readOnly && context.canRequestQuote && (state.phase === 'stale' || !offer)
  const work = (action: () => void) => { focusAfterWork.current = true; setRemovedNotice(false); action() }
  const refresh = onRefresh || state.refresh
  const cancelRemove = () => { cancelledRemoval.current = removalId; setRemoval(null) }
  return <section ref={root} className="arrival-offer customer-current-offer" aria-label={old('title')} onKeyDown={event => { if (event.key === 'Escape' && removalId && !state.busy) { event.preventDefault(); cancelRemove() } }}>
    <header className="arrival-heading"><h2 tabIndex={-1}>{old('title')}</h2>{context.arrivalConfirmed ? <Badge tone={status === 'confirmed' ? 'success' : status === 'empty' || status === 'inactive' ? 'neutral' : 'warning'}>{readOnly && status === 'confirmed' ? tr('orderCreated') : tr('status.' + status)}</Badge> : null}</header>
    {!context.arrivalConfirmed ? <p className="customer-flow-hint">{old('notArrived')}</p> : <>
      {state.phase === 'unknown' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><p>{old(state.busy ? 'pending' : 'unknown')}</p>{!state.busy ? <div className="arrival-actions"><Button data-check-outcome type="button" variant="secondary" onClick={state.refresh}>{old('check')}</Button>{state.canRetry ? <Button type="button" onClick={state.retry}>{old('retry')}</Button> : null}</div> : null}</StatusMessage> : <>
        {state.phase === 'stale' || state.phase === 'comparison' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><strong>{old('stale')}</strong><p>{state.error || old('staleHint')}</p></StatusMessage> : null}
        {!context.available ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{old('inactive')}</StatusMessage> : null}
        {state.error && !['stale', 'comparison'].includes(state.phase) ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{state.error}</StatusMessage> : null}
        {state.phase === 'comparison' && state.candidate ? <><div className="arrival-comparison"><section><h3>{old('previous')}</h3>{state.previous ? <CustomerOfferRows items={state.previous.items} /> : null}</section><section><h3>{old('updated')}</h3><CustomerOfferRows items={state.candidate.items} /><div className="arrival-total"><span>{old('total')}</span><strong>{state.candidate.total.toFixed(2)} AZN</strong></div></section></div><div className="arrival-actions"><Button data-use-updated type="button" disabled={state.busy} onClick={() => work(state.useCandidate)}>{old('useUpdated')}</Button></div></> : <>
          {currentConsent ? <section className="arrival-accepted"><h3 tabIndex={-1}>{tr('confirmedTitle')}</h3><p>{tr(readOnly ? 'orderCreated' : awaitingConversion ? 'confirmedHint' : 'confirmedSavedHint')}</p>{currentConsent.items.map(line => <div className="customer-accepted-line" key={line.itemId}><div className="customer-product-name"><ProductPhoto itemId={line.itemId} /><span>{line.name} × {line.quantity}</span></div><strong>{line.lineAmount.toFixed(2)} AZN</strong>{line.note ? <p className="customer-product-note">{line.note}</p> : null}</div>)}</section> : offer ? <CustomerOfferRows items={offer.items} busy={state.busy} removalId={removalId} onRemove={canRemove ? id => { setRemoval({ itemId: id, offerId: offer.id, revision: offer.revision }); setRemovedNotice(false) } : undefined} onCancelRemove={cancelRemove} onConfirmRemove={() => { if (removalId !== null) { removalInFlight.current = removalId; setRemoval(null); work(() => state.requestQuote(removalId)) } }} /> : <p>{tr('offerNeededHint')}</p>}
          {offer && !offer.items.some(line => line.included) ? <div className="arrival-empty"><h3>{old('empty')}</h3><p>{tr('emptyHint')}</p></div> : null}
          {removedNotice ? <p className="customer-removal-notice" role="status">{tr('removedNotice')}</p> : null}
          {offer ? <div className="arrival-summary customer-offer-total"><div className="arrival-total"><span>{old(state.phase === 'stale' ? 'previous' : 'total')}</span><strong>{(currentConsent?.total ?? offer.total).toFixed(2)} AZN</strong></div></div> : null}
          {showConsent && offer ? <><p className="customer-flow-hint">{tr('notOrder')}</p><label className="arrival-consent" htmlFor={checkId}><input id={checkId} type="checkbox" checked={state.checked} disabled={!state.canReview || state.busy} onChange={event => state.check(event.target.checked)} /><span>{t('ui.arrivalOffer.consentLabel', { amount: offer.total.toFixed(2) + ' AZN' })}<small>{old('consentHint')}</small></span></label><div className="arrival-actions"><Button type="button" disabled={!state.checked || !state.canReview || state.busy} onClick={() => work(state.confirm)}><Check size={16} />{t('ui.arrivalOffer.confirm', { amount: offer.total.toFixed(2) + ' AZN' })}</Button></div></> : null}
          {offer && offer.items.some(line => line.included) && offer.items.every(line => !line.included || line.currentUnitPrice === line.initialUnitPrice) && !currentConsent ? <p className="customer-flow-hint">{old('samePrice')}</p> : null}
        </>}
        {state.phase !== 'comparison' ? <div className="arrival-actions customer-offer-refresh"><Button type="button" variant="secondary" disabled={needsQuote ? !state.canQuote : state.busy} onClick={() => work(needsQuote ? () => state.requestQuote() : refresh)}><RefreshCw size={16} />{old(needsQuote ? 'recheck' : 'refresh')}</Button></div> : null}
        {historicalConsent ? <details className="customer-product-history"><summary>{old('historical')}</summary><p>{tr('historicalHint')}</p><ArrivalConsentResult consent={historicalConsent} isCurrent={false} timeZone={timeZone} /></details> : null}
        <details className="customer-product-history" onToggle={event => setHistoryOpen(event.currentTarget.open)}><summary>{old('history')}</summary>{historyOpen ? <ArrivalConsentHistory scope={scope} viewer="customer" revision={context.offer?.revision || 0} timeZone={timeZone} /> : null}</details>
      </>}
      <p className="customer-flow-hint">{tr('noteHint')}</p><p className="customer-flow-hint customer-deposit">{t('ui.customerPreselection.depositHint', { amount: depositAmount.toFixed(2) + ' AZN' })}</p>
    </>}
  </section>
}
