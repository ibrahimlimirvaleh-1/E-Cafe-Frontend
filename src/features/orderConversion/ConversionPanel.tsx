import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronDown, Clock3, LockKeyhole, RefreshCw, SendHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { Badge } from '../../shared/ui/Badge'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { orderKitchenLabel, orderStatusId } from '../../shared/lib/orderStatus'
import { ConversionTerms } from './ConversionTerms'
import { ConversionReview } from './ConversionReview'
import { ConversionCurrentOrder } from './ConversionCurrentOrder'
import { useOrderConversion } from './useOrderConversion'
import type { ConversionPanelProps } from './types/ConversionPanelProps'

export function ConversionPanel({ scope, viewer, depositAmount, timeZone, tableSessionId, onOrderChanged, dispatchOrderIds = [], canCreateOrders }: ConversionPanelProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.orderConversion.' + key), state = useOrderConversion(scope, viewer, tableSessionId, canCreateOrders)
  const root = useRef<HTMLElement>(null), changedSignature = useRef(''), focusResult = useRef(false), focusBack = useRef(false)
  const [tab, setTab] = useState<'accepted' | 'order' | 'history'>('accepted')
  const [expanded, setExpanded] = useState(false)
  const saved = state.context?.conversion, order = saved?.order, signature = saved ? JSON.stringify([saved.id, order?.statusId, order?.sentToKitchenAt, order?.subtotal]) : ''
  useEffect(() => { if (signature && signature !== changedSignature.current && !state.busy) { changedSignature.current = signature; onOrderChanged?.() } }, [signature, state.busy, onOrderChanged])
  useEffect(() => {
    if (state.busy) return
    if (focusBack.current && !state.review) { root.current?.querySelector<HTMLElement>('[data-convert]')?.focus({ preventScroll: true }); focusBack.current = false }
    else if (focusResult.current) { ['[data-result-heading]', '[data-check-conversion]', 'h2'].map(selector => root.current?.querySelector<HTMLElement>(selector)).find(Boolean)?.focus({ preventScroll: true }); focusResult.current = false }
  }, [state.busy, state.phase, state.review])
  if (state.phase === 'missing' || state.phase === 'denied' && viewer === 'waiter') return null
  if (state.phase === 'loading') return <p role="status">{tr('loading')}</p>
  if (state.phase === 'denied' || !state.context) return state.errorKey || state.phase === 'denied' ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{tr(state.phase === 'denied' ? 'denied' : state.errorKey || 'loadFailed')}</p><Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}>{tr('refresh')}</Button></StatusMessage> : null
  const context = state.context, terms = saved?.accepted || context.candidateConsent
  const compact = viewer === 'waiter'
  if (!terms && !saved && (!compact || state.phase !== 'unknown')) return null
  const reason = context.unavailableReasonCode
  const reasonText = reason === 'ConversionAlreadyExists' ? tr('noReconversion') : reason === 'ConversionConsentChanged' ? tr('customerOnlyConsent') : tr(reason ? 'unavailable' : 'assignedOnly')
  const sendFeedback = state.sendFailure ? normalizeCaughtApiError(state.sendFailure, tr('stockBlocked')) : null
  const shortage = state.sendFailure instanceof ApiError && ['KitchenOrderStockInsufficient', '5107'].includes(String(state.sendFailure.code))
  const details = sendFeedback?.details.map(d => { const field = d.field?.toLowerCase() || ''; return { ...d, label: shortage && ['ingredient', 'required', 'available', 'unit'].includes(field) ? t('ui.stockReservation.' + field) : d.label } })
  const history = saved ? [[tr('consentStage'), saved.accepted.acceptedAt], [tr('conversionStage'), saved.createdAt], ...(order?.sentToKitchenAt ? [[tr('sendStage'), order.sentToKitchenAt]] : []), ...(order?.cancelledAt ? [[t('ui.orderStatus.cancelled'), order.cancelledAt]] : [])] : []
  const canStart = compact && !saved && state.canCreate && state.phase === 'ready'
  const dispatchHere = Boolean(saved && order && state.canSend && !dispatchOrderIds.includes(order.id))
  const forceOpen = state.phase === 'unknown' || state.busy || Boolean(state.review && !state.packageBlocked) || dispatchHere || Boolean(state.sendFailure || state.sendUnknown)
  const showDetails = !compact || expanded || forceOpen
  const status = saved
    ? <Badge tone={order?.statusId === orderStatusId.cancelled ? 'warning' : 'info'}>{orderKitchenLabel(order!.statusId, order!.sentToKitchenAt)}</Badge>
    : terms ? <Badge tone="info">{tr('consentStage')}</Badge> : null
  return <section className={`order-conversion${compact ? ' order-conversion-compact' : ''}`} ref={root} aria-label={tr('title')}>
    {compact ? <header className="conversion-compact-heading">
      <h2 tabIndex={-1}><button type="button" aria-expanded={showDetails} disabled={forceOpen} onClick={() => setExpanded(value => !value)}>
        <ChevronDown size={17} aria-hidden="true" />{t('ui.bookingJourney.waiterPreselection')}
      </button></h2>
      {status}
      {canStart && !showDetails ? <Button data-convert type="button" onClick={() => { setExpanded(true); state.openReview() }}>{tr('convert')}</Button> : null}
    </header> : <header className="conversion-heading"><h2 tabIndex={-1}>{tr('title')}</h2>{status}</header>}
    {state.packageBlocked && terms ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{tr('packageConversionBlocked')}</StatusMessage> : null}
    {showDetails ? <>
    <div className="arrival-tabs" role="group" aria-label={tr('title')}><button type="button" aria-pressed={tab === 'accepted'} disabled={state.busy} onClick={() => setTab('accepted')}>{tr('products')}</button>{saved ? <><button type="button" aria-pressed={tab === 'order'} disabled={state.busy} onClick={() => setTab('order')}>{tr('orderTab')}</button><button type="button" aria-pressed={tab === 'history'} disabled={state.busy} onClick={() => setTab('history')}>{tr('history')}</button></> : null}</div>
    {state.phase === 'unknown' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><p>{tr(state.busy ? 'pending' : 'unknown')}</p>{!state.busy ? <div className="conversion-actions"><Button data-check-conversion type="button" variant="secondary" onClick={() => { setExpanded(true); state.refresh() }}>{tr('check')}</Button>{state.canRetry ? <Button type="button" onClick={() => { setExpanded(true); state.retry() }}>{tr('retry')}</Button> : null}</div> : null}</StatusMessage> : null}
    {state.errorKey && state.phase !== 'unknown' ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr(state.errorKey)}</StatusMessage> : null}
    {tab === 'history' && saved ? <ol className="conversion-history">{history.map(([name, timestamp]) => <li key={name}><strong>{name}</strong><time dateTime={timestamp}>{formatReservationDateTime(timestamp, timeZone || undefined)}</time></li>)}</ol> : <div className="conversion-layout"><div>
      {saved ? <><div className="conversion-heading"><div><h3 data-result-heading tabIndex={-1}><CheckCircle2 size={18} aria-hidden="true" /> {t('ui.orderConversion.order', { id: order!.id })}</h3><p className="conversion-hint">{tr(state.restored ? 'restored' : 'saved')}</p></div></div><p className="conversion-hint">{tr('noReconversion')}</p>{order?.statusId === orderStatusId.cancelled ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('ordinaryOrder')}</StatusMessage> : null}</> : null}
      {!saved && !state.packageBlocked && (!context.canConvert || !state.matchingSession) ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{!state.matchingSession ? tr('unavailable') : reasonText}</StatusMessage> : null}
      {tab === 'order' && order ? <ConversionCurrentOrder order={order} /> : state.review && !state.packageBlocked ? <ConversionReview items={state.review.items} total={state.review.total} busy={state.busy} disabled={!state.canCreate || !state.reviewCurrent} error="" onCancel={() => { focusBack.current = true; state.closeReview() }} onConfirm={() => { focusResult.current = true; state.confirm() }} /> : terms ? <><ConversionTerms items={terms.items} total={terms.total} historical={Boolean(saved)} />{!saved && !state.packageBlocked && viewer === 'waiter' && state.phase !== 'unknown' ? <div className="conversion-actions"><Button data-convert type="button" disabled={!state.canCreate} onClick={state.openReview}>{tr('convert')}</Button></div> : null}</> : <p className="conversion-hint">{tr('empty')}</p>}
      {saved && viewer === 'waiter' && state.phase === 'ready' ? <>
        {sendFeedback ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false} details={details}><p>{shortage ? tr('stockBlocked') : sendFeedback.message}</p></StatusMessage> : null}
        {state.sendUnknown ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('unknown')}</StatusMessage> : null}
        <div className="conversion-actions">{state.canSend && !dispatchOrderIds.includes(order!.id) ? <Button type="button" variant="secondary" disabled={state.busy} onClick={() => { setExpanded(true); focusResult.current = true; state.send() }}><SendHorizontal size={16} />{t(state.sendUnknown || shortage ? 'ui.pages.staff.waiter_session_orders_page.eyni_sifarisi_tekrar_gonder_a76b51' : 'ui.pages.staff.waiter_session_orders_page.metbexe_gonder_784c49')}</Button> : null}<ButtonLink to={`/waiter/restaurants/${scope.restaurantId}/sessions/${saved.tableSessionId}/orders?orderId=${order!.id}`} variant="secondary">{tr('openOrder')}</ButtonLink></div>
      </> : null}
    </div><aside className="conversion-side"><h3>{tr('stages')}</h3><dl className="conversion-facts"><div><dt>{tr('consentStage')}</dt><dd>{terms ? `#${terms.id}` : '—'}</dd></div><div><dt>{tr('conversionStage')}</dt><dd>{saved ? `#${order!.id}` : '—'}</dd></div><div><dt>{tr('sendStage')}</dt><dd>{order?.sentToKitchenAt ? tr('sent') : order?.statusId === orderStatusId.created ? tr('notSent') : '—'}</dd></div></dl>
      <p className="conversion-hint"><Clock3 size={16} aria-hidden="true" /> {tr('stockHint')}</p>
      {depositAmount !== undefined ? <div className="conversion-total"><span>{tr('deposit')}</span><b>{depositAmount.toFixed(2)} AZN</b></div> : null}<p className="conversion-hint">{tr('depositHint')}</p><p className="conversion-hint"><LockKeyhole size={16} aria-hidden="true" /> {tr('future')}</p>
    </aside></div>}
    <div className="conversion-actions">{state.phase !== 'unknown' ? <Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}><RefreshCw size={16} />{tr('refresh')}</Button> : null}</div>
    </> : null}
  </section>
}
