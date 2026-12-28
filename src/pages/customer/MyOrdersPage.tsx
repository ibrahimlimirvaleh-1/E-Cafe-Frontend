import { i18n } from '../../shared/i18n/i18n'
import { ArrowLeft, ArrowRight, Ban, CalendarClock, Check, Clock3, ReceiptText, RefreshCw, Table2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { StatusTone } from '../../entities/types'
import { ecafeApi, type CustomerSessionOrderResponse, type CustomerTableSessionResponse } from '../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import type { PaginatedResponse } from '../../shared/api/responseUtils'
import { useAuth } from '../../shared/auth/AuthContext'
import { useOrderItemCancellation } from '../../features/orders/useOrderItemCancellation'
import { OrderItemCancellationDialog } from '../../features/orders/OrderItemCancellationDialog'
import { OrderLineQuantity } from '../../features/orders/OrderLineQuantity'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useOrderInvalidation } from '../../shared/realtime/useOrderInvalidation'
import { SessionBillPanel } from '../../features/settlement/SessionBillPanel'
import { CustomerOrderComposer } from '../../features/orders/CustomerOrderComposer'
import { OrderCancellationDialog } from '../../features/orders/OrderCancellationDialog'
import { CancellationRequestDialog } from '../../features/orders/CancellationRequestDialog'
import { CancellationRequestInfo } from '../../features/orders/CancellationRequestInfo'
import { hasCurrentCancellationRequest } from '../../features/orders/cancellationRequest'
import { useCancellationRequestAction } from '../../features/orders/useCancellationRequestAction'
import { useOrderCancellation } from '../../features/orders/useOrderCancellation'
import { RoleIds, isInRole } from '../../shared/auth/authz'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { orderKitchenLabel, orderStatusId } from '../../shared/lib/orderStatus'
import { Badge } from '../../shared/ui/Badge'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { PageHeader } from '../../shared/ui/PageHeader'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { CustomerVisitReviews } from '../../features/visitReviews/CustomerVisitReviews'
import './customer-orders.css'

type QueryError = { statusCode?: number; message: string }
type QueryState<T> = { scope: string; data: T | null; error: QueryError | null; loading: boolean; fetching: boolean }

// Sorğu konteksti dəyişəndə əvvəlki müştəri və ya sessiyanın cavabını göstərmir.
function useScopedQuery<T>(scope: string, enabled: boolean, refresh: number, loader: (signal: AbortSignal) => Promise<T>) {
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const [state, setState] = useState<QueryState<T>>({ scope: '', data: null, error: null, loading: false, fetching: false })

  useEffect(() => {
    if (!enabled) {
      setState((previous) => previous.data === null && previous.error === null && !previous.loading && !previous.fetching
        ? previous : { scope, data: null, error: null, loading: false, fetching: false })
      return
    }
    const controller = new AbortController()
    let active = true
    // Eyni kontekstdə fon yoxlaması mövcud məzmunu və onun ölçülərini dəyişmir.
    setState((previous) => {
      if (previous.scope === scope && previous.data !== null) return { ...previous, fetching: true }
      if (previous.scope === scope && previous.loading) return previous
      return { scope, data: null, error: null, loading: true, fetching: true }
    })
    void loaderRef.current(controller.signal).then((data) => {
      if (active) setState((previous) => {
        if (previous.scope === scope && previous.error === null && !previous.loading && JSON.stringify(previous.data) === JSON.stringify(data)) {
          return { ...previous, fetching: false }
        }
        return { scope, data, error: null, loading: false, fetching: false }
      })
    }).catch((error: unknown) => {
      if (!active || controller.signal.aborted) return
      const normalized = normalizeCaughtApiError(error, i18n.t('ui.orders.loadFailed'))
      const restricted = error instanceof ApiError && (error.statusCode === 403 || error.statusCode === 404)
      setState((previous) => ({
        scope,
        data: restricted ? null : previous.scope === scope ? previous.data : null,
        error: { statusCode: normalized.statusCode, message: normalized.message },
        loading: false,
        fetching: false,
      }))
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [scope, enabled, refresh])

  return state.scope === scope && enabled
    ? state
    : { scope, data: null, error: null, loading: enabled, fetching: enabled } as QueryState<T>
}

// URL-dən yalnız təhlükəsiz, müsbət ID qəbul edir.
function positiveId(value: string | null) {
  if (!value || !/^[1-9]\d*$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) ? number : null
}

// İcazə və tapılmama xətalarını müştəriyə aydın şəkildə təqdim edir.
function errorMessage(error: QueryError, resource: string) {
  if (error.statusCode === 403) return i18n.t('ui.orders.forbidden')
  if (error.statusCode === 404) return i18n.t('ui.orders.notFound', { resource })
  return error.message
}

// Masa sessiyasının server statusunu qısa təqdimata çevirir.
function sessionStatus(statusId: number): { label: string; tone: StatusTone } {
  if (statusId === 7001) return { label: i18n.t('ui.orders.sessionActive'), tone: 'success' }
  if (statusId === 7002) return { label: i18n.t('ui.orders.sessionClosed'), tone: 'neutral' }
  if (statusId === 7003) return { label: i18n.t('ui.orders.sessionCancelled'), tone: 'danger' }
  return { label: i18n.t('ui.orders.sessionUpdating'), tone: 'neutral' }
}

// Sifariş statusunun vizual tonunu təyin edir.
function orderTone(statusId: number): StatusTone {
  if (statusId === orderStatusId.cancelled) return 'danger'
  if (statusId === orderStatusId.ready || statusId === orderStatusId.served || statusId === orderStatusId.closed) return 'success'
  if (statusId === orderStatusId.preparing || statusId === orderStatusId.accepted) return 'info'
  return 'warning'
}

// Sifarişdəki məhsulların cəmini AZN formatında göstərir.
function money(amount: number) {
  return `${amount.toFixed(2)} AZN`
}

// Yalnız serverdə vaxtı olan mərhələlər tamamlanmış kimi görünür.
function OrderDetail({ order, timeZone, onClose }: { order: CustomerSessionOrderResponse; timeZone: string; onClose: () => void }) {
  const milestones = [
    { label: i18n.t('ui.orders.created'), at: order.openedAt },
    { label: i18n.t('ui.orders.sentToKitchen'), at: order.sentToKitchenAt },
    { label: i18n.t('ui.orders.kitchenAccepted'), at: order.acceptedAt },
    { label: i18n.t('ui.orders.preparingStarted'), at: order.preparingAt },
    { label: i18n.t('ui.orders.prepared'), at: order.readyAt },
    { label: i18n.t('ui.orders.served'), at: order.servedAt },
    { label: i18n.t('ui.orders.closed'), at: order.closedAt },
    { label: i18n.t('ui.orderStatus.cancelled'), at: order.cancelledAt },
  ].filter((step) => Boolean(step.at))

  return <section className="customer-order-detail" aria-label={i18n.t('ui.order.viewDetails', { id: order.id })}>
    <div className="customer-order-detail-heading">
      <div><span className="customer-orders-kicker">{i18n.t('ui.pages.customer.my_orders_page.sifaris_96cfd8')}{order.id}</span><h3>{i18n.t('ui.pages.customer.my_orders_page.sifaris_detali_f143a4')}</h3></div>
      <button aria-label={i18n.t('ui.pages.customer.my_orders_page.sifaris_detalini_bagla_06f965')} onClick={onClose} title={i18n.t('ui.pages.customer.my_orders_page.bagla_c1cf91')} type="button"><X size={18} /></button>
    </div>
    <div className="customer-order-detail-summary">
      <Badge tone={orderTone(order.statusId)}>{orderKitchenLabel(order.statusId, order.sentToKitchenAt)}</Badge>
      <span className="customer-order-amount"><small>{i18n.t('ui.pages.customer.my_orders_page.mehsul_cemi_82c1ba')}</small><strong>{money(order.subtotal)}</strong></span>
    </div>
    <ul className="customer-order-lines">
      {order.items.map((item) => <li key={item.id}>
        <span><strong><OrderLineQuantity line={item} name={item.name} /></strong><small>{money(item.unitPrice)} {i18n.t('ui.pages.customer.my_orders_page.eded_1287c3')}</small></span>
        <strong>{money(item.lineTotal)}</strong>
      </li>)}
    </ul>
    <div className="customer-order-progress">
      <h4>{i18n.t('ui.pages.customer.my_orders_page.gedisat_6d8883')}</h4>
      <ol>{milestones.map((step) => <li key={step.label}><Check size={15} aria-hidden="true" /><span>{step.label}</span><time>{formatReservationDateTime(step.at, timeZone)}</time></li>)}</ol>
      {order.statusId === orderStatusId.created && !order.sentToKitchenAt ? <p>{i18n.t('ui.pages.customer.my_orders_page.metbexe_gonderilmesini_gozleyir_6bb1aa')}</p> : null}
      {order.statusId === orderStatusId.pendingWaiterConfirmation ? <p>{i18n.t('ui.customerOrder.awaitingWaiter')}</p> : null}
      {order.cancellationReason ? <p><strong>{i18n.t('ui.orderCancel.cancelledReason')}</strong> {order.cancellationReason}</p> : null}
    </div>
    {order.cancellationRequest ? <CancellationRequestInfo request={order.cancellationRequest} timeZone={timeZone} /> : null}
  </section>
}

// Müştərinin öz masa sessiyalarını və sifarişlərini yalnız oxumaq üçün göstərir.
export function MyOrdersPage() {
  useTranslation()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [sessionPage, setSessionPage] = useState(1)
  const [orderPage, setOrderPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [settlementRevision, setSettlementRevision] = useState(0)
  const [cancelledOrders, setCancelledOrders] = useState<Record<string, CustomerSessionOrderResponse>>({})
  const [requestOrders, setRequestOrders] = useState<Record<string, CustomerSessionOrderResponse>>({})
  const [autoSession, setAutoSession] = useState<{ scope: string; id: number } | null>(null)
  const lastRefreshRef = useRef(0)
  const workspaceRef = useRef<HTMLElement | null>(null)
  const isCustomer = isInRole(user, [RoleIds.Customer])
  const userScope = `${user?.userId ?? ''}:${user?.roleId ?? ''}`
  const requestedSessionId = positiveId(searchParams.get('sessionId'))
  const requestedOrderId = positiveId(searchParams.get('orderId'))

  useEffect(() => {
    if (!isCustomer) return
    const refresh = () => {
      if (document.hidden || Date.now() - lastRefreshRef.current < 1000) return
      lastRefreshRef.current = Date.now()
      setRevision((value) => value + 1)
    }
    const onVisible = () => { if (!document.hidden) refresh() }
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('ecafe:notifications-refresh', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('ecafe:notifications-refresh', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [isCustomer])

  const sessions = useScopedQuery<PaginatedResponse<CustomerTableSessionResponse>>(
    `${userScope}:sessions:${sessionPage}`, isCustomer, revision,
    (signal) => ecafeApi.customerTableSessions.listMine(sessionPage, 10, signal),
  )
  const selectionScope = `${userScope}:sessions:${sessionPage}`
  const sessionId = requestedSessionId ?? (sessions.data?.items.length
    ? autoSession?.scope === selectionScope ? autoSession.id : sessions.data.items[0].id
    : null)
  useEffect(() => {
    const first = sessions.data?.items[0]?.id
    if (!isCustomer || first === undefined) return
    // Yeni sessiya siyahının əvvəlinə gələndə artıq seçilmiş sessiyanı dəyişmir.
    setAutoSession((previous) => previous?.scope === selectionScope ? previous : { scope: selectionScope, id: first })
  }, [isCustomer, selectionScope, sessions.data])
  const selectedSession = useScopedQuery<CustomerTableSessionResponse>(
    `${userScope}:session:${sessionId}`, isCustomer && sessionId !== null, revision,
    (signal) => ecafeApi.customerTableSessions.getById(sessionId!, signal),
  )
  const validSession = selectedSession.data?.id === sessionId ? selectedSession.data : null
  const orders = useScopedQuery<PaginatedResponse<CustomerSessionOrderResponse>>(
    `${userScope}:orders:${sessionId}:${orderPage}`, isCustomer && validSession !== null, revision,
    (signal) => ecafeApi.customerTableSessions.listOrders(sessionId!, orderPage, 10, signal),
  )
  const selectedOrder = useScopedQuery<CustomerSessionOrderResponse>(
    `${userScope}:order:${sessionId}:${requestedOrderId}`, isCustomer && validSession !== null && requestedOrderId !== null, revision,
    (signal) => ecafeApi.customerTableSessions.getOrder(sessionId!, requestedOrderId!, signal),
  )
  useOrderInvalidation(String(validSession?.restaurantId ?? ''), sessionId, isCustomer && validSession !== null,
    sessions.fetching || selectedSession.fetching || orders.fetching || selectedOrder.fetching,
    () => setRevision((value) => value + 1))
  const cancelScope = `${userScope}:${sessionId}:${orderPage}`
  const itemCancel = useOrderItemCancellation<CustomerSessionOrderResponse>(`${userScope}:${sessionId}`,
    (id, body) => ecafeApi.customerTableSessions.cancelOrderItems(sessionId!, id, body),
    id => ecafeApi.customerTableSessions.getOrder(sessionId!, id),
    () => { setRevision(value => value + 1); setSettlementRevision(value => value + 1) },
    () => setRevision(value => value + 1))
  const cancel = useOrderCancellation<CustomerSessionOrderResponse>(
    cancelScope,
    (orderId, reason) => ecafeApi.customerTableSessions.cancelOrder(sessionId!, orderId, reason),
    (orderId) => ecafeApi.customerTableSessions.getOrder(sessionId!, orderId),
    (order) => {
      setCancelledOrders((current) => ({ ...current, [`${userScope}:${sessionId}:${order.id}`]: order }))
      setRevision((value) => value + 1)
      setSettlementRevision((value) => value + 1)
    },
    () => setRevision((value) => value + 1),
  )
  const cancellationRequest = useCancellationRequestAction<CustomerSessionOrderResponse>(
    cancelScope,
    (orderId, _operation, reason) => ecafeApi.customerTableSessions.requestCancellation(sessionId!, orderId, reason),
    (orderId) => ecafeApi.customerTableSessions.getOrder(sessionId!, orderId),
    (order) => {
      setRequestOrders((current) => ({ ...current, [`${userScope}:${sessionId}:${order.id}`]: order }))
      setRevision((value) => value + 1)
    },
    () => setRevision((value) => value + 1),
  )
  function displayOrder(record: CustomerSessionOrderResponse) {
    const key = `${userScope}:${sessionId}:${record.id}`
    const cancelled = cancelledOrders[key]
    if (cancelled && record.statusId !== orderStatusId.cancelled) return cancelled
    const pending = requestOrders[key]
    if (!pending || hasCurrentCancellationRequest(record.cancellationRequest, pending.cancellationRequest)) return record
    return pending
  }

  useEffect(() => {
    if (!cancel.intent?.uncertainReason) return
    const fromDetail = selectedOrder.data?.id === cancel.intent.order.id && !selectedOrder.error ? selectedOrder.data : null
    const fromList = !orders.error ? orders.data?.items.find((order) => order.id === cancel.intent?.order.id) ?? null : null
    cancel.reconcile(fromDetail ?? fromList)
  })
  useEffect(() => {
    if (!cancellationRequest.intent?.uncertain) return
    const fromDetail = selectedOrder.data?.id === cancellationRequest.intent.order.id && !selectedOrder.error ? selectedOrder.data : null
    const fromList = !orders.error ? orders.data?.items.find((order) => order.id === cancellationRequest.intent?.order.id) ?? null : null
    cancellationRequest.reconcile(fromDetail ?? fromList)
  })

  useEffect(() => { setOrderPage(1) }, [sessionId])
  useEffect(() => {
    if (!sessions.loading && sessions.data && sessionPage > sessions.data.totalPages && sessions.data.totalPages > 0) setSessionPage(sessions.data.totalPages)
  }, [sessions.data, sessions.loading, sessionPage])
  useEffect(() => {
    if (!orders.loading && orders.data && orderPage > orders.data.totalPages && orders.data.totalPages > 0) setOrderPage(orders.data.totalPages)
  }, [orders.data, orders.loading, orderPage])

  // Yeni sessiya seçiləndə köhnə sifariş detalını URL-dən çıxarır.
  function chooseSession(id: number) {
    if (id === sessionId) return
    setOrderPage(1)
    const next = new URLSearchParams(searchParams)
    next.set('sessionId', String(id))
    next.delete('orderId')
    setSearchParams(next)
    if (window.matchMedia('(max-width: 850px)').matches) {
      window.requestAnimationFrame(() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }

  // Sifariş detalını paylaşılabilən URL ilə açır və bağlayır.
  function chooseOrder(id: number | null) {
    const next = new URLSearchParams(searchParams)
    if (sessionId) next.set('sessionId', String(sessionId))
    if (id) next.set('orderId', String(id))
    else next.delete('orderId')
    setSearchParams(next)
    if (id && window.matchMedia('(max-width: 850px)').matches) {
      window.requestAnimationFrame(() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }

  return <main className="page customer-orders-page">
    {itemCancel.notice ? <StatusMessage tone={itemCancel.notice.tone} autoHideMs={false}>{itemCancel.notice.message}</StatusMessage> : null}
    {itemCancel.pending && !itemCancel.visible ? <div className="item-cancel-resume"><span>{i18n.t('ui.itemCancel.uncertain')}</span><Button type="button" variant="secondary" disabled={itemCancel.busy || cancel.busy || cancellationRequest.busy || !validSession || Boolean(selectedSession.error)} onClick={() => void itemCancel.resume()}>{i18n.t('ui.orderCancel.retry')}</Button></div> : null}
    <PageHeader eyebrow={i18n.t('ui.pages.customer.my_orders_page.hesab_18adfa')} title={i18n.t('ui.pages.customer.my_orders_page.sifarislerim_6a2086')} description={i18n.t('ui.pages.customer.my_orders_page.masa_sessiyalarinizi_ve_sifarislerin_h_3e326d')}
      action={<Button aria-label={i18n.t('ui.pages.customer.my_orders_page.sifarisleri_yenile_870c48')} title={i18n.t('ui.pages.customer.my_orders_page.sifarisleri_yenile_870c48')} variant="secondary" onClick={() => setRevision((value) => value + 1)} type="button"><RefreshCw size={17} /><span>{i18n.t('ui.pages.customer.my_orders_page.yenile_da261c')}</span></Button>} />

    <div className="customer-orders-layout">
      <section className="customer-order-sessions" aria-label={i18n.t('ui.pages.customer.my_orders_page.masa_sessiyalari_7f0e15')}>
        <div className="customer-orders-section-heading"><div><span className="customer-orders-kicker">{i18n.t('ui.pages.customer.my_orders_page.tarixce_ee0b11')}</span><h2>{i18n.t('ui.pages.customer.my_orders_page.masa_sessiyalari_7f0e15')}</h2></div>{sessions.data ? <small>{i18n.t('ui.count.sessions', { count: sessions.data.totalCount })}</small> : null}</div>
        {sessions.error ? <p className="customer-orders-error" role="alert">{errorMessage(sessions.error, i18n.t('ui.orders.sessions'))}</p> : null}
        {sessions.loading && !sessions.data ? <p className="customer-orders-muted" role="status">{i18n.t('ui.pages.customer.my_orders_page.sessiyalar_yuklenir_34070b')}</p> : null}
        {sessions.data?.items.length === 0 ? <div className="customer-orders-empty"><Table2 size={24} /><h3>{i18n.t('ui.pages.customer.my_orders_page.hele_masa_sessiyaniz_yoxdur_f9b7e8')}</h3><p>{i18n.t('ui.pages.customer.my_orders_page.restoranda_masa_sessiyaniz_acildiqda_s_3d3065')}</p><ButtonLink to="/reservations" variant="secondary">{i18n.t('ui.pages.customer.my_orders_page.rezervasiyalarima_bax_60ad5c')}</ButtonLink></div> : null}
        {sessions.data?.items.length ? <div className="customer-order-session-picker">
          <label htmlFor="customer-order-session-select">{i18n.t('ui.pages.customer.my_orders_page.restoran_ve_masa_4ce19f')}</label>
          <select id="customer-order-session-select" value={sessionId ?? ''} onChange={(event) => chooseSession(Number(event.target.value))}>
            {sessionId !== null && !sessions.data.items.some((session) => session.id === sessionId) ? <option value={sessionId}>{validSession ? `${validSession.restaurantName} · ${validSession.tableName}` : `Sessiya #${sessionId}`}</option> : null}
            {sessions.data.items.map((session) => <option key={session.id} value={session.id}>{session.restaurantName || `Restoran #${session.restaurantId}`} · {session.tableName || `Masa #${session.tableId}`} · #{session.id}</option>)}
          </select>
        </div> : null}
        <div className="customer-order-session-items">{sessions.data?.items.map((session) => {
          const status = sessionStatus(session.statusId)
          return <button className={`customer-order-session${session.id === sessionId ? ' is-selected' : ''}`} type="button" key={session.id} aria-pressed={session.id === sessionId} onClick={() => chooseSession(session.id)}>
            <span className="customer-order-session-top"><strong>{session.restaurantName || `Restoran #${session.restaurantId}`}</strong><Badge tone={status.tone}>{status.label}</Badge></span>
            <span className="customer-order-session-meta"><Table2 size={15} />{session.tableName || `Masa #${session.tableId}`}</span>
            <span className="customer-order-session-meta"><CalendarClock size={15} />{formatReservationDateTime(session.openedAt, session.timeZone)}</span>
          </button>
        })}</div>
        {sessions.data ? <PaginationControls ariaLabel={i18n.t('ui.pages.customer.my_orders_page.masa_sessiyalari_sehifelemesi_30a46c')} hasNextPage={sessions.data.hasNextPage} hasPreviousPage={sessions.data.hasPreviousPage} pageIndex={sessions.data.pageIndex} totalPages={sessions.data.totalPages} totalCount={sessions.data.totalCount} pageSize={10} onPageChange={setSessionPage} /> : null}
      </section>

      <section className={`customer-order-workspace${requestedOrderId !== null ? ' has-open-detail' : ''}`} aria-label={i18n.t('ui.pages.customer.my_orders_page.sessiyanin_sifarisleri_73fe44')} ref={workspaceRef}>
        {sessionId === null ? <div className="customer-orders-placeholder"><ReceiptText size={28} /><h2>{i18n.t('ui.pages.customer.my_orders_page.sifarisleriniz_burada_gorunecek_e42384')}</h2><p>{i18n.t('ui.pages.customer.my_orders_page.masa_sessiyasi_secin_ve_sifarislerin_g_0df36b')}</p></div> : null}
        {sessionId !== null && selectedSession.loading && !validSession ? <p className="customer-orders-muted" role="status">{i18n.t('ui.pages.customer.my_orders_page.sessiya_yuklenir_4a51fa')}</p> : null}
        {sessionId !== null && selectedSession.error && !validSession ? <div className="customer-orders-empty"><h2>{i18n.t('ui.pages.customer.my_orders_page.sessiya_elcatan_deyil_07dfff')}</h2><p role="alert">{errorMessage(selectedSession.error, i18n.t('ui.orders.session'))}</p><Button variant="secondary" onClick={() => { if (requestedSessionId) { const next = new URLSearchParams(searchParams); next.delete('sessionId'); next.delete('orderId'); setSearchParams(next) } else setRevision((value) => value + 1) }} type="button">{requestedSessionId ?i18n.t('ui.pages.customer.my_orders_page.siyahiya_qayit_f779ce') :i18n.t('ui.pages.customer.my_orders_page.yeniden_yoxla_9c69a3')}</Button></div> : null}
        {validSession ? <>
          <div className="customer-orders-section-heading customer-order-workspace-heading"><div><span className="customer-orders-kicker">{validSession.restaurantName || 'Restoran'}</span><h2>{validSession.tableName || `Masa #${validSession.tableId}`}</h2><p><Clock3 size={15} /> {i18n.t('ui.pages.customer.my_orders_page.acilis_59e910')} {formatReservationDateTime(validSession.openedAt, validSession.timeZone)}</p></div><Badge tone={sessionStatus(validSession.statusId).tone}>{sessionStatus(validSession.statusId).label}</Badge></div>
          <CustomerOrderComposer key={`${userScope}:${validSession.id}`} session={validSession} userId={user?.userId || ''}
            disabled={Boolean(selectedSession.error || orders.error)} onRefresh={() => setRevision((value) => value + 1)}
            onCreated={(orderId) => {
              setOrderPage(1)
              setRevision((value) => value + 1)
              setSettlementRevision((value) => value + 1)
              const next = new URLSearchParams(searchParams)
              next.set('sessionId', String(validSession.id))
              next.set('orderId', String(orderId))
              setSearchParams(next)
            }} />
          <SessionBillPanel key={`${userScope}:${validSession.id}`} restaurantId={String(validSession.restaurantId)} sessionId={validSession.id} revision={settlementRevision} />
          {validSession.statusId === 7002 && !selectedSession.error ? <CustomerVisitReviews restaurantId={validSession.restaurantId} visitId={validSession.id}
            restaurantName={validSession.restaurantName || i18n.t('ui.orders.session')} /> : null}
          {cancel.notice ? <p className={cancel.noticeTone === 'success' ? 'customer-orders-cancel-success' : 'customer-orders-error'} role="status">{cancel.notice}</p> : null}
          {cancellationRequest.notice ? <p className={cancellationRequest.noticeTone === 'success' ? 'customer-orders-cancel-success' : 'customer-orders-error'} role="status">{cancellationRequest.notice}</p> : null}
          {selectedSession.error ? <p className="customer-orders-error" role="alert">{i18n.t('ui.pages.customer.my_orders_page.sessiya_yenilenmedi_son_yuklenmis_melu_64874d')}</p> : null}
          {requestedOrderId !== null ? <button className="customer-order-detail-back" onClick={() => chooseOrder(null)} type="button"><ArrowLeft size={17} />{i18n.t('ui.pages.customer.my_orders_page.sifarislere_qayit_afeddb')}</button> : null}
          {requestedOrderId !== null && selectedOrder.loading && !selectedOrder.data ? <p className="customer-orders-muted" role="status">{i18n.t('ui.pages.customer.my_orders_page.sifaris_detali_yuklenir_d98e58')}</p> : null}
          {requestedOrderId !== null && selectedOrder.error ? <p className="customer-orders-error" role="alert">{errorMessage(selectedOrder.error, i18n.t('ui.orders.order'))}</p> : null}
          {selectedOrder.data ? <OrderDetail order={displayOrder(selectedOrder.data)} timeZone={validSession.timeZone} onClose={() => chooseOrder(null)} /> : null}
          <div className="customer-order-list-area">
            {orders.error ? <p className="customer-orders-error" role="alert">{errorMessage(orders.error, i18n.t('ui.orders.orders'))}</p> : null}
            {orders.loading && !orders.data ? <p className="customer-orders-muted" role="status">{i18n.t('ui.pages.customer.my_orders_page.sifarisler_yuklenir_917624')}</p> : null}
            {orders.data?.items.length === 0 ? <div className="customer-orders-empty"><ReceiptText size={25} /><h3>{i18n.t('ui.pages.customer.my_orders_page.bu_sessiyada_hele_sifaris_yoxdur_647a47')}</h3><p>{i18n.t('ui.pages.customer.my_orders_page.sifaris_yaradildiqda_onun_gedisati_bur_262595')}</p></div> : null}
            {orders.data && orders.data.items.length > 0 ? <div className="customer-order-list"><h3>{i18n.t('ui.pages.customer.my_orders_page.sifarisler_0b5f10')} <span>{orders.data.totalCount}</span></h3>{orders.data.items.map((record) => { const order = displayOrder(record); return <article className="customer-order-row" key={order.id}>
              <div className="customer-order-row-main"><span className="customer-orders-kicker">{i18n.t('ui.pages.customer.my_orders_page.sifaris_96cfd8')}{order.id}</span><strong>{order.items.length ? order.items.map((item) => item.name).join(', ') :i18n.t('ui.pages.customer.my_orders_page.mehsul_melumati_yoxdur_a5371c')}</strong><small>{formatReservationDateTime(order.openedAt, validSession.timeZone)} · {i18n.t('ui.count.items', { count: order.items.length })}</small></div>
              <div className="customer-order-row-action"><span className="customer-order-amount"><small>{i18n.t('ui.pages.customer.my_orders_page.mehsul_cemi_82c1ba')}</small><strong>{money(order.subtotal)}</strong></span><Badge tone={orderTone(order.statusId)}>{orderKitchenLabel(order.statusId, order.sentToKitchenAt)}</Badge><button aria-label={i18n.t('ui.order.viewDetails', { id: order.id })} onClick={() => chooseOrder(order.id)} title={i18n.t('ui.pages.customer.my_orders_page.detallara_bax_38343d')} type="button"><ArrowRight size={18} /></button></div>
              {order.cancellationRequest ? <CancellationRequestInfo request={order.cancellationRequest} timeZone={validSession.timeZone} /> : null}
              {order.canCancel || cancel.intent?.uncertainReason && cancel.intent.order.id === order.id ? <div className="customer-order-row-cancel">{order.canCancel || order.canRequestCancellation ? <Button type="button" variant="secondary" disabled={itemCancel.blocked || Boolean(orders.error || selectedSession.error) || cancel.busy || Boolean(cancel.intent) || cancellationRequest.busy || Boolean(cancellationRequest.intent)} onClick={() => itemCancel.open(order)}><Ban size={16} />{i18n.t('ui.itemCancel.action')}</Button> : null}<Button type="button" variant="secondary" disabled={itemCancel.blocked || Boolean(orders.error || selectedSession.error) || cancel.busy || cancellationRequest.busy || Boolean(cancel.intent?.uncertainReason && cancel.intent.order.id !== order.id)} onClick={() => cancel.open(order, validSession.tableName || `Masa #${validSession.tableId}`)}><Ban size={16} />{i18n.t('ui.orderCancel.action')}</Button></div>
                : order.canRequestCancellation || cancellationRequest.intent?.uncertain && cancellationRequest.intent.order.id === order.id ? <div className="customer-order-row-cancel">{order.canCancel || order.canRequestCancellation ? <Button type="button" variant="secondary" disabled={itemCancel.blocked || Boolean(orders.error || selectedSession.error) || cancel.busy || Boolean(cancel.intent) || cancellationRequest.busy || Boolean(cancellationRequest.intent)} onClick={() => itemCancel.open(order)}><Ban size={16} />{i18n.t('ui.itemCancel.action')}</Button> : null}<Button type="button" variant="secondary" disabled={itemCancel.blocked || Boolean(orders.error || selectedSession.error) || cancel.busy || cancellationRequest.busy} onClick={() => cancellationRequest.open(order, 'request')}><Ban size={16} />{i18n.t('ui.cancellationRequest.action')}</Button></div> : null}
            </article> })}</div> : null}
            {orders.data ? <PaginationControls ariaLabel={i18n.t('ui.pages.customer.my_orders_page.sifarisler_sehifelemesi_4d0d57')} hasNextPage={orders.data.hasNextPage} hasPreviousPage={orders.data.hasPreviousPage} pageIndex={orders.data.pageIndex} totalPages={orders.data.totalPages} totalCount={orders.data.totalCount} pageSize={10} onPageChange={setOrderPage} /> : null}
          </div>
        </> : null}
      </section>
    </div>
    {cancel.intent?.visible && validSession && !selectedSession.error ? <OrderCancellationDialog key={`${cancelScope}:${cancel.intent.order.id}`} order={cancel.intent.order} tableName={cancel.intent.tableName} busy={cancel.busy} error={cancel.error} uncertainReason={cancel.intent.uncertainReason} onClose={cancel.close} onConfirm={(reason) => void cancel.submit(reason)} /> : null}
    {itemCancel.visible && itemCancel.order && validSession && !selectedSession.error ? <OrderItemCancellationDialog key={`${sessionId}:${itemCancel.order.id}`} order={itemCancel.order} pending={itemCancel.pending} busy={itemCancel.busy} error={itemCancel.error} onClose={itemCancel.close} onConfirm={(reason, items) => void itemCancel.submit(reason, items)} /> : null}
    {cancellationRequest.intent?.visible && validSession && !selectedSession.error ? <CancellationRequestDialog key={`${cancelScope}:${cancellationRequest.intent.order.id}`} order={cancellationRequest.intent.order} operation="request" busy={cancellationRequest.busy} error={cancellationRequest.error} uncertainReason={cancellationRequest.intent.uncertain ? cancellationRequest.intent.reason : null} onClose={cancellationRequest.close} onConfirm={(reason) => void cancellationRequest.submit(reason)} /> : null}
  </main>
}
