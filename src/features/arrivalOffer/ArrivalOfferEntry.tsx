import { useEffect, useId, useRef, useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { Button } from '../../shared/ui/Button'
import { Badge } from '../../shared/ui/Badge'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { SelectionRows } from '../reservationSelection/SelectionRows'
import { ArrivalOfferRows } from './ArrivalOfferRows'
import { ArrivalOfferSummary } from './ArrivalOfferSummary'
import { ArrivalConsentResult } from './ArrivalConsentResult'
import { ArrivalConsentHistory } from './ArrivalConsentHistory'
import { useArrivalOfferController } from './useArrivalOfferController'
import type { ArrivalOfferEntryProps } from './types/ArrivalOfferEntryProps'
import type { ArrivalOfferScope } from './types/ArrivalOfferScope'
import type { ArrivalOfferSnapshot } from './types/ArrivalOfferSnapshot'
import type { ArrivalOfferRowView } from './types/ArrivalOfferRowView'
import './arrival-offer.css'

const rows = (offer: ArrivalOfferSnapshot): ArrivalOfferRowView[] => offer.items.map(l => ({ itemId: l.itemId, name: l.name, currentName: l.currentName, quantity: l.quantity, note: l.note, initialUnitPrice: l.initialUnitPrice, currentUnitPrice: l.currentUnitPrice, lineTotal: l.included ? l.lineAmount : null, excluded: l.excludedByCustomer, status: l.availability === 'notOnSale' ? 'removed' : l.availability }))
export function ArrivalOfferEntry(props: ArrivalOfferEntryProps) {
  const auth = useAuth(), claims = decodeJwtPayload(getAccessToken()), role = auth.user?.roleId
  const sameRestaurant = auth.user?.restaurantId === String(props.restaurantId)
  const allowed = auth.isAuthReady && auth.isProfileVerified && (props.viewer === 'customer' ? role === '5' : props.viewer === 'waiter' ? role === '4' && sameRestaurant && Number.isSafeInteger(props.tableSessionId) && Number(props.tableSessionId) > 0 : ['2', '3'].includes(role || '') && sameRestaurant && hasPermission(auth.user, 'ManageReservations'))
  if (!allowed || !auth.user || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, restaurantId: props.restaurantId, reservationId: props.reservationId }
  return <ArrivalOfferPanel key={`${auth.scopeRevision}:${props.viewer}:${JSON.stringify(scope)}`} {...props} scope={scope} />
}
function ArrivalOfferPanel({ scope, viewer, depositAmount, timeZone }: ArrivalOfferEntryProps & { scope: ArrivalOfferScope }) {
  const { t } = useTranslation(), tr = (k: string) => t('ui.arrivalOffer.' + k), state = useArrivalOfferController(scope, viewer), checkId = useId()
  const [tab, setTab] = useState<'current' | 'original' | 'history'>('current')
  const root = useRef<HTMLElement>(null), focusAfterWork = useRef(false)
  useEffect(() => {
    if (!focusAfterWork.current || state.busy) return
    const target = ['[data-use-updated]', '[data-check-outcome]', '.arrival-consent input:not(:disabled)', '.arrival-accepted h3', 'h2'].map(selector => root.current?.querySelector<HTMLElement>(selector)).find(Boolean)
    target?.focus({ preventScroll: true })
    focusAfterWork.current = false
  }, [state.busy, state.phase, state.review?.id, state.review?.revision])
  if (state.phase === 'missing' || viewer === 'waiter' && state.phase === 'denied') return null
  if (state.phase === 'loading') return <p role="status">{tr('loading')}</p>
  if (state.phase === 'denied' || !state.context && state.error) return <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{tr(state.phase === 'denied' ? 'denied' : 'loadFailed')}</p><Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}>{tr('refresh')}</Button></StatusMessage>
  const context = state.context
  if (!context || !context.selectionRevision && !context.offer && !context.consent) return null
  const offer = state.review, accepted = state.applied || context.consent
  const acceptedCurrent = Boolean(accepted && context.consentCurrent && accepted.id === context.consent?.id)
  const status = context.consentCurrent ? 'currentConsent' : accepted ? context.available ? 'newConsent' : 'historical' : 'awaiting'
  const showConsent = viewer === 'customer' && context.canConsent && context.available && offer && state.phase === 'ready' && !context.consentCurrent
  return <section ref={root} className="arrival-offer" aria-label={tr('title')}><header className="arrival-heading"><div><h2 tabIndex={-1}>{tr('title')}</h2><p>{t('ui.arrivalOffer.version', { count: offer?.selectionRevision ?? context.selectionRevision })}</p></div>{context.arrivalConfirmed ? <Badge tone={context.consentCurrent ? 'success' : 'warning'}>{tr(status)}</Badge> : null}</header>
    {!context.arrivalConfirmed ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{tr('notArrived')}</StatusMessage> : <>
      {viewer !== 'customer' ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{tr('customerOnly')}</StatusMessage> : null}
      {!context.available ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('inactive')}</StatusMessage> : null}
      <div className="arrival-tabs" role="group" aria-label={tr('title')}><button type="button" aria-pressed={tab === 'current'} disabled={state.busy} onClick={() => setTab('current')}>{tr('current')}</button>{offer ? <button type="button" aria-pressed={tab === 'original'} disabled={state.busy} onClick={() => setTab('original')}>{tr('original')}</button> : null}{viewer !== 'waiter' ? <button type="button" aria-pressed={tab === 'history'} disabled={state.busy} onClick={() => setTab('history')}>{tr('history')}</button> : null}</div>
      {tab === 'history' && viewer !== 'waiter' ? <ArrivalConsentHistory scope={scope} viewer={viewer} revision={context.offer?.revision || 0} timeZone={timeZone} /> : tab === 'original' && offer ? <SelectionRows lines={offer.items.map(l => ({ itemId: l.itemId, name: l.name, initialUnitPrice: l.initialUnitPrice, quantity: l.quantity, note: l.note, excluded: false, lineAmount: l.initialUnitPrice * l.quantity }))} /> : <>
        {accepted ? <ArrivalConsentResult consent={accepted} isCurrent={acceptedCurrent} timeZone={timeZone} /> : null}
        {state.phase === 'stale' || state.phase === 'comparison' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><strong>{tr('stale')}</strong><p>{state.error || tr('staleHint')}</p></StatusMessage> : null}
        {state.phase === 'comparison' && state.candidate ? <><div className="arrival-comparison"><section><h3>{tr('previous')}</h3>{state.previous ? <ArrivalOfferRows rows={rows(state.previous)} /> : null}</section><section><h3>{tr('updated')}</h3><ArrivalOfferRows rows={rows(state.candidate)} /><div className="arrival-total"><span>{tr('total')}</span><strong>{state.candidate.total.toFixed(2)} AZN</strong></div></section></div><div className="arrival-actions"><Button data-use-updated type="button" disabled={state.busy} onClick={() => { focusAfterWork.current = true; state.useCandidate() }}>{tr('useUpdated')}</Button></div></> : offer ? <div className="arrival-layout"><div><ArrivalOfferRows rows={rows(offer)} busy={state.busy} onRemove={viewer === 'customer' && state.canQuote && state.phase === 'ready' && !context.consentCurrent ? id => { focusAfterWork.current = true; state.requestQuote(id) } : undefined} />
          <div className="arrival-meta"><span>{tr('terms')} #{offer.id}/v{offer.revision}</span><time dateTime={offer.createdAt}>{formatReservationDateTime(offer.createdAt, timeZone || undefined)}</time></div>
          <p className="arrival-hint">{tr('noteHint')}</p>{!offer.items.some(l => l.included) ? <div className="arrival-empty"><h3>{tr('empty')}</h3><p>{tr('emptyHint')}</p></div> : null}
          {offer.items.some(l => l.included) && offer.items.every(l => !l.included || l.currentUnitPrice === l.initialUnitPrice) && !context.consentCurrent ? <p className="arrival-hint">{tr('samePrice')}</p> : null}
          {showConsent ? <><label className="arrival-consent" htmlFor={checkId}><input id={checkId} type="checkbox" checked={state.checked} disabled={!state.canReview || state.busy} onChange={e => state.check(e.target.checked)} /><span>{t('ui.arrivalOffer.consentLabel', { amount: offer.total.toFixed(2) + ' AZN' })}<small>{tr('consentHint')}</small></span></label><div className="arrival-actions"><Button type="button" disabled={!state.checked || !state.canReview || state.busy} onClick={() => { focusAfterWork.current = true; state.confirm() }}><Check size={16} />{t('ui.arrivalOffer.confirm', { amount: offer.total.toFixed(2) + ' AZN' })}</Button></div></> : null}
        </div><ArrivalOfferSummary offer={offer} depositAmount={depositAmount} /></div> : <p className="arrival-hint">{viewer === 'customer' ? tr('recheck') : tr('customerOnly')}</p>}
      </>}
      {state.phase === 'unknown' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><p>{tr(state.busy ? 'pending' : 'unknown')}</p>{!state.busy ? <div className="arrival-actions"><Button data-check-outcome type="button" variant="secondary" onClick={state.refresh}>{tr('check')}</Button>{state.canRetry ? <Button type="button" onClick={state.retry}>{tr('retry')}</Button> : null}</div> : null}</StatusMessage> : state.busy ? <p role="status">{tr('loading')}</p> : null}
      {state.error && !['unknown', 'stale', 'comparison'].includes(state.phase) ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{state.error}</p><Button type="button" variant="secondary" onClick={state.refresh} disabled={state.busy}>{tr('refresh')}</Button></StatusMessage> : null}
      <div className="arrival-actions">{viewer === 'customer' && context.canRequestQuote && state.phase !== 'unknown' && state.phase !== 'comparison' ? <Button type="button" variant="secondary" disabled={!state.canQuote} onClick={() => { focusAfterWork.current = true; state.requestQuote() }}><RefreshCw size={16} />{tr('recheck')}</Button> : null}{state.phase !== 'unknown' ? <Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}>{tr('refresh')}</Button> : null}</div>
      <p className="arrival-hint">{tr('notOrder')} · {tr('subsetHint')}</p>
    </>}
  </section>
}
