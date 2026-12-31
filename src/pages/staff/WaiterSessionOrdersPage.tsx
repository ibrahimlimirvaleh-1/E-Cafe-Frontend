import { i18n } from '../../shared/i18n/i18n'
import { ArrowLeft, Ban, Check, CircleCheck, Clock3, LoaderCircle, Minus, Plus, ReceiptText, RefreshCw, Search, SendHorizontal, ShoppingBasket, Table2, Trash2, UsersRound, UtensilsCrossed, Wallet, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { MenuItem } from '../../entities/types'
import { clearPendingOrderIntent, pendingOrderStorageKey, readPendingOrderIntent, savePendingOrderIntent, type PendingOrderIntent } from '../../features/orders/pendingOrderIntent'
import { buildOrderBody, validateOrderCart } from '../../features/orders/orderCart'
import { clearWaiterOrderDraft, readWaiterOrderDraft, saveWaiterOrderDraft, waiterOrderDraftKey, type WaiterDraftLine } from '../../features/orders/waiterOrderDraft'
import { serveWaiterOrder } from '../../features/orders/serveWaiterOrder'
import { useWaiterOrderReady } from '../../features/orders/useWaiterOrderReady'
import { OrderCancellationDialog } from '../../features/orders/OrderCancellationDialog'
import { CancellationRequestDialog } from '../../features/orders/CancellationRequestDialog'
import { CancellationRequestInfo } from '../../features/orders/CancellationRequestInfo'
import { hasCurrentCancellationRequest } from '../../features/orders/cancellationRequest'
import { useCancellationRequestAction } from '../../features/orders/useCancellationRequestAction'
import { useOrderCancellation } from '../../features/orders/useOrderCancellation'
import { useOrderItemCancellation } from '../../features/orders/useOrderItemCancellation'
import { OrderItemCancellationDialog } from '../../features/orders/OrderItemCancellationDialog'
import { OrderLineQuantity } from '../../features/orders/OrderLineQuantity'
import { SessionCloseReviewActions } from '../../features/reservations/SessionCloseReviewActions'
import { OrderConversionEntry } from '../../features/orderConversion/OrderConversionEntry'
import { ecafeApi, type CreateSessionOrderRequest, type SessionBillResponse, type SessionOrderResponse, type WaiterTableSessionResponse } from '../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError, type ApiErrorDetail } from '../../shared/api/httpClient'
import type { PaginatedResponse } from '../../shared/api/responseUtils'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds, isInRole } from '../../shared/auth/authz'
import { useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { orderKitchenLabel, orderStatusId } from '../../shared/lib/orderStatus'
import { paymentStatusId } from '../../shared/lib/paymentStatus'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { Badge } from '../../shared/ui/Badge'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useOrderInvalidation } from '../../shared/realtime/useOrderInvalidation'
import './waiter-orders.css'
import { walkInSessionStatus } from '../../features/walkIn/walkInIntent'
import './waiter-workspace.css'

type CartLine = WaiterDraftLine
type OrderDetail = { kind: 'found'; order: SessionOrderResponse } | { kind: 'missing' }

const emptyOrders: PaginatedResponse<SessionOrderResponse> = {
  items: [], pageIndex: 1, totalPages: 1, totalCount: 0, hasPreviousPage: false, hasNextPage: false,
}

// Bir masa sifarişinin məbləğini yalnız məhsul cəmi kimi göstərir.
function money(amount: number) {
  return `${amount.toFixed(2)} AZN`
}

function isPendingCustomerOrder(order: SessionOrderResponse) {
  return order.sourceId === 1 && order.statusId === orderStatusId.pendingWaiterConfirmation && !order.sentToKitchenAt
}

function waiterOrderStatus(order: SessionOrderResponse, sentAt = order.sentToKitchenAt) {
  return order.usesWaiterPreparation && order.statusId === orderStatusId.created
    ? i18n.t('ui.waiterPreparation.awaiting')
    : orderKitchenLabel(order.statusId, sentAt)
}

function OrderContents({ order, sentAt }: { order: SessionOrderResponse; sentAt: string | null }) {
  const stages: number[] = [orderStatusId.created, orderStatusId.accepted, orderStatusId.preparing, orderStatusId.ready, orderStatusId.served]
  const position = order.statusId === orderStatusId.closed ? stages.length - 1 : stages.indexOf(order.statusId)
  const labels = ['ui.workspace.sent', 'ui.orderStatus.accepted', 'ui.orderStatus.preparing', 'ui.orderStatus.ready', 'ui.orderStatus.served']
  return <div className="waiter-order-contents">
    {!order.usesWaiterPreparation && sentAt && position >= 0 ? <ol className="waiter-order-stages" aria-label={i18n.t('ui.workspace.stages')}>{labels.map((key, index) => <li key={key} className={index < position || order.statusId === orderStatusId.closed ? 'is-past' : index === position ? 'is-current' : ''} aria-current={index === position ? 'step' : undefined}>{index < position ? <Check size={12} aria-hidden="true" /> : null}<span>{i18n.t(key)}</span></li>)}</ol> : null}
    <table className="waiter-order-products"><caption className="visually-hidden">{i18n.t('ui.workspace.products')} #{order.id}</caption><thead><tr><th scope="col">{i18n.t('ui.workspace.products')}</th><th scope="col">{i18n.t('ui.workspace.quantity')}</th><th scope="col" className="waiter-product-unit">{i18n.t('ui.pages.admin.menu_management_page.qiymet_67850f')}</th><th scope="col">{i18n.t('ui.pages.staff.waiter_session_orders_page.mebleg_3d95ed')}</th></tr></thead><tbody>{order.items.map(line => <tr key={line.id}><td><strong>{line.name}</strong><small className="waiter-product-mobile-price">{money(line.unitPrice)}</small>{line.note ? <small>{line.note}</small> : null}</td><td><OrderLineQuantity line={line} /></td><td className="waiter-product-unit">{money(line.unitPrice)}</td><td>{money(line.lineTotal)}</td></tr>)}</tbody></table>
    {order.note ? <p className="waiter-order-card-note">{order.note}</p> : null}
  </div>
}

// Seçilmiş sifarişin dəyişməz məzmununu göstərir; onClose yalnız detalı bağlayır.
function OrderSummary({ order, timeZone, onClose }: { order: SessionOrderResponse; timeZone?: string; onClose: () => void }) {
  return <div className="waiter-order-summary">
    <div className="waiter-order-summary-heading"><div><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_cccd19')}{order.id}</span><h3>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_detali_f143a4')}</h3></div><div><strong>{money(order.subtotal)}</strong><button type="button" aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_detalini_bagla_06f965')} title={i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_detalini_bagla_06f965')} onClick={onClose}><X size={16} /></button></div></div>
    <p>{formatReservationDateTime(order.openedAt, timeZone)} · <strong>{waiterOrderStatus(order)}</strong></p>
    {!order.usesWaiterPreparation && order.sentToKitchenAt ? <p>{i18n.t('ui.pages.staff.waiter_session_orders_page.metbexe_gonderilib_80fafd')} {formatReservationDateTime(order.sentToKitchenAt, timeZone)}</p> : null}
    {order.servedAt ? <p>{i18n.t('ui.pages.staff.waiter_session_orders_page.teqdim_edilib_00b1bf')} {formatReservationDateTime(order.servedAt, timeZone)}</p> : null}
    {order.cancelledAt ? <p>{i18n.t('ui.orderCancel.cancelledAt')} {formatReservationDateTime(order.cancelledAt, timeZone)}</p> : null}
    {order.cancellationReason ? <p className="waiter-order-note">{i18n.t('ui.orderCancel.cancelledReason')} {order.cancellationReason}</p> : null}
    {order.cancellationRequest ? <CancellationRequestInfo request={order.cancellationRequest} timeZone={timeZone} /> : null}
    <ul>{order.items.map((line) => <li key={line.id}><span><strong><OrderLineQuantity line={line} name={line.name} /></strong>{line.note ? <small>{line.note}</small> : null}</span><strong>{money(line.lineTotal)}</strong></li>)}</ul>
    {order.note ? <p className="waiter-order-note">{i18n.t('ui.pages.staff.waiter_session_orders_page.qeyd_2d4f8a')} {order.note}</p> : null}
  </div>
}

export function WaiterSessionOrdersPage() {
  const { user, selectProfile, scopeRevision } = useAuth()
  const { restaurantId = '', sessionId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const parsedSessionId = Number(sessionId)
  const requestedOrderId = searchParams.get('orderId')
  const readyOrderId = requestedOrderId && Number.isSafeInteger(Number(requestedOrderId)) && Number(requestedOrderId) > 0
    ? requestedOrderId : null
  const readyLinkKey = `${restaurantId}:${sessionId}:${readyOrderId}`
  const profileSelectionKeyRef = useRef('')
  const hasWaiterProfile = isInRole(user, [RoleIds.Waiter], restaurantId)

  useEffect(() => {
    if (!user || !readyOrderId || !hasWaiterProfile || !Number.isSafeInteger(parsedSessionId) || parsedSessionId <= 0 ||
      profileSelectionKeyRef.current === readyLinkKey) return
    profileSelectionKeyRef.current = readyLinkKey
    if (user.restaurantId !== restaurantId || user.roleId !== RoleIds.Waiter) {
      selectProfile({ restaurantId, roleId: RoleIds.Waiter })
    }
  }, [user, readyOrderId, readyLinkKey, hasWaiterProfile, parsedSessionId, restaurantId, selectProfile])

  if (!user || !hasWaiterProfile || !Number.isSafeInteger(parsedSessionId) || parsedSessionId <= 0) {
    return <Navigate to="/waiter?view=tables" replace />
  }
  if (user.restaurantId !== restaurantId || user.roleId !== RoleIds.Waiter) {
    return readyOrderId ? <main className="staff-page" role="status">{i18n.t('ui.pages.staff.waiter_session_orders_page.restoran_konteksti_yuklenir_4dcead')}</main> : <Navigate to="/waiter?view=tables" replace />
  }

  return <SessionOrderWorkspace key={`${scopeRevision}:${user.userId}:${restaurantId}:${parsedSessionId}`} userId={user.userId} restaurantId={restaurantId} sessionId={parsedSessionId} />
}

function SessionOrderWorkspace({ userId, restaurantId, sessionId }: { userId: string; restaurantId: string; sessionId: number }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestedOrderId = searchParams.get('orderId')
  const parsedRequestedOrderId = Number(requestedOrderId)
  const validRequestedOrderId = requestedOrderId && Number.isSafeInteger(parsedRequestedOrderId) && parsedRequestedOrderId > 0 ? parsedRequestedOrderId : null
  const storageKey = pendingOrderStorageKey(userId, restaurantId, sessionId)
  const draftKey = waiterOrderDraftKey(userId, restaurantId, sessionId)
  const [initialDraft] = useState(() => readWaiterOrderDraft(draftKey))
  const [pendingIntent, setPendingIntent] = useState<PendingOrderIntent | null>(() => readPendingOrderIntent(storageKey))
  const [cart, setCart] = useState<CartLine[]>(initialDraft.cart)
  const [note, setNote] = useState(initialDraft.note)
  const [draftError, setDraftError] = useState('')
  const [activeTab, setActiveTab] = useState<'orders' | 'new' | 'bill'>(() => searchParams.get('tab') === 'new' ? 'new' : searchParams.get('tab') === 'bill' ? 'bill' : 'orders')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [page, setPage] = useState(1)
  const [orderFilter, setOrderFilter] = useState<'all' | 'ready' | 'active' | 'served'>('all')
  const [reloadKey, setReloadKey] = useState(0)
  const [menuRevision, setMenuRevision] = useState(0)
  const [ordersRevision, setOrdersRevision] = useState(0)
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(validRequestedOrderId)
  const [actionNotice, setActionNotice] = useState('')
  const ready = useWaiterOrderReady(userId, restaurantId, sessionId, () => setOrdersRevision(value => value + 1), setActionNotice)
  const [feedback, setFeedback] = useState(pendingIntent ? 'Əvvəlki sifariş cəhdinin nəticəsi bilinmir. Eyni cəhdi yenidən yoxlayın.' : '')
  const [priceConflict, setPriceConflict] = useState(false)
  const [keyConflict, setKeyConflict] = useState(false)
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sendingOrderId, setSendingOrderId] = useState<number | null>(null)
  const [uncertainOrderId, setUncertainOrderId] = useState<number | null>(null)
  const [dispatchError, setDispatchError] = useState('')
  const [dispatchErrorDetails, setDispatchErrorDetails] = useState<ApiErrorDetail[]>([])
  const [sentOrderTimes, setSentOrderTimes] = useState<Record<number, string>>({})
  const [servingOrderId, setServingOrderId] = useState<number | null>(null)
  const [uncertainServedId, setUncertainServedId] = useState<number | null>(null)
  const [serveError, setServeError] = useState('')
  const [servedOrders, setServedOrders] = useState<Record<number, SessionOrderResponse>>({})
  const [cancelledOrders, setCancelledOrders] = useState<Record<number, SessionOrderResponse>>({})
  const [requestOrders, setRequestOrders] = useState<Record<number, SessionOrderResponse>>({})
  const [serveAccessDenied, setServeAccessDenied] = useState(false)
  const [bill, setBill] = useState<SessionBillResponse | null>(null)
  const [billLoading, setBillLoading] = useState(true)
  const [paymentCheckRequired, setPaymentCheckRequired] = useState(false)
  const billTabRef = useRef<HTMLButtonElement>(null)
  const inFlightRef = useRef(false)
  const sendInFlightRef = useRef(false)
  const serveInFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const scopeKey = `${restaurantId}:${sessionId}`
  const itemCancel = useOrderItemCancellation<SessionOrderResponse>(scopeKey,
    (id, body) => ecafeApi.tableSessions.cancelOrderItems(restaurantId, sessionId, id, body),
    id => ecafeApi.tableSessions.getOrder(restaurantId, sessionId, id),
    () => { setOrdersRevision(value => value + 1); setReloadKey(value => value + 1); window.dispatchEvent(new Event('ecafe:notifications-refresh')) },
    () => setOrdersRevision(value => value + 1))
  const cancel = useOrderCancellation<SessionOrderResponse>(
    `${userId}:${scopeKey}:${page}`,
    (orderId, reason) => ecafeApi.tableSessions.cancelOrder(restaurantId, sessionId, orderId, reason),
    (orderId) => ecafeApi.tableSessions.getOrder(restaurantId, sessionId, orderId),
    (order) => {
      setActionNotice(i18n.t('ui.orderCancel.success', { id: order.id }))
      setCancelledOrders((current) => ({ ...current, [order.id]: order }))
      setOrdersRevision((value) => value + 1)
      setReloadKey((value) => value + 1)
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
    },
    () => { setOrdersRevision((value) => value + 1); setReloadKey((value) => value + 1) },
  )
  const cancellationRequest = useCancellationRequestAction<SessionOrderResponse>(
    `${userId}:${scopeKey}:${page}`,
    (orderId, operation, reason) => operation === 'forward'
      ? ecafeApi.tableSessions.forwardCancellationRequest(restaurantId, sessionId, orderId)
      : ecafeApi.tableSessions.requestCancellation(restaurantId, sessionId, orderId, reason),
    (orderId) => ecafeApi.tableSessions.getOrder(restaurantId, sessionId, orderId),
    (order, operation) => {
      setActionNotice(i18n.t(`ui.cancellationRequest.success.${operation}`, { id: order.id }))
      setRequestOrders((current) => ({ ...current, [order.id]: order }))
      setOrdersRevision((value) => value + 1)
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
    },
    () => setOrdersRevision((value) => value + 1),
  )
  function displayOrder(record: SessionOrderResponse) {
    const cancelled = cancelledOrders[record.id]
    if (cancelled && record.statusId !== orderStatusId.cancelled) return cancelled
    const served = servedOrders[record.id]
    if (served && !record.servedAt && record.statusId === orderStatusId.ready) return served
    const pending = requestOrders[record.id]
    if (!pending || hasCurrentCancellationRequest(record.cancellationRequest, pending.cancellationRequest)) return record
    return pending
  }
  const cancellationBlocksSend = (orderId: number) => itemCancel.blocked || cancel.intent?.order.id === orderId &&
    (cancel.busy || cancel.intent.visible || Boolean(cancel.intent.uncertainReason))
  const requestBlocksOrder = (orderId: number) => cancellationRequest.intent?.order.id === orderId &&
    (cancellationRequest.busy || cancellationRequest.intent.visible || cancellationRequest.intent.uncertain)
  const readyBlocksOrder = (orderId: number) => ready.busyId === orderId || ready.checkId === orderId

  useEffect(() => {
    if (validRequestedOrderId !== null) setSelectedOrderId(validRequestedOrderId)
  }, [validRequestedOrderId])

  useEffect(() => {
    try { saveWaiterOrderDraft(draftKey, { cart, note }); setDraftError('') }
    catch { setDraftError(i18n.t('ui.waiter.draftUnavailable')) }
  }, [draftKey, cart, note])

  useEffect(() => {
    mountedRef.current = true
    const refresh = () => setReloadKey((value) => value + 1)
    window.addEventListener('ecafe:notifications-refresh', refresh)
    const timer = window.setInterval(() => { if (!document.hidden) refresh() }, 30_000)
    return () => {
      mountedRef.current = false
      window.removeEventListener('ecafe:notifications-refresh', refresh)
      window.clearInterval(timer)
    }
  }, [])

  const session = useKeyedAsyncData<WaiterTableSessionResponse | null>(
    async () => {
      try { return await ecafeApi.tableSessions.getMineById(restaurantId, sessionId) }
      catch (error) { if (error instanceof ApiError && error.statusCode === 404) return null; throw error }
    }, null, scopeKey, [reloadKey],
  )
  const menu = useKeyedAsyncData(
    () => ecafeApi.menu.publicMenuStrict(restaurantId),
    { categories: [], items: [] } as Awaited<ReturnType<typeof ecafeApi.menu.publicMenuStrict>>,
    restaurantId, [menuRevision],
  )
  const ordersKey = `${scopeKey}:${page}`
  const orders = useKeyedAsyncData<PaginatedResponse<SessionOrderResponse> | null>(
    async () => {
      try { return await ecafeApi.tableSessions.listOrders(restaurantId, sessionId, page) }
      catch (error) { if (error instanceof ApiError && error.statusCode === 404) return null; throw error }
    },
    emptyOrders, ordersKey, [reloadKey, ordersRevision],
  )
  const detailKey = selectedOrderId === null ? '' : `${scopeKey}:${selectedOrderId}`
  const detail = useKeyedAsyncData<OrderDetail | null>(
    async () => {
      if (selectedOrderId === null) return null
      try { return { kind: 'found', order: await ecafeApi.tableSessions.getOrder(restaurantId, sessionId, selectedOrderId) } }
      catch (error) { if (error instanceof ApiError && error.statusCode === 404) return { kind: 'missing' }; throw error }
    }, null, detailKey, [reloadKey, ordersRevision],
  )
  useOrderInvalidation(restaurantId, sessionId, true,
    session.isLoading || session.isRefreshing || orders.isLoading || orders.isRefreshing || detail.isLoading || detail.isRefreshing,
    () => setReloadKey((value) => value + 1))

  useEffect(() => {
    if (!detail.hasData || detail.data?.kind !== 'missing') return
    setSelectedOrderId(null)
    setFeedback('Sifariş artıq bu sessiyada tapılmır. Siyahı yeniləndi.')
    setOrdersRevision((value) => value + 1)
  }, [detail.data, detail.hasData])

  useEffect(() => {
    if (orders.hasData && orders.data && page > orders.data.totalPages) {
      setPage(Math.max(1, orders.data.totalPages))
      setSelectedOrderId(null)
    }
  }, [orders.data, orders.hasData, page])

  const sessionUnavailable = closed || serveAccessDenied || (session.hasData && !session.data && !session.error) || (orders.hasData && !orders.data && !orders.error)
  const billPaymentPending = bill?.latestPayment?.statusId === paymentStatusId.pending
  const currentBill = !session.error && !billLoading && !paymentCheckRequired && bill?.tableSessionId === sessionId && bill.restaurantId === Number(restaurantId) ? bill : null
  const billStatusKey = !session.error && paymentCheckRequired ? 'ui.paymentsReports.unknown'
    : !session.error && billLoading ? 'ui.features.settlement.session_bill_panel.hesab_yuklenir_d11ae9'
      : 'ui.orderDetailState.payment.unavailable'
  const canEdit = Boolean(session.hasData && session.data && !session.error && bill?.isOpen && !billPaymentPending && !pendingIntent && !busy && !sessionUnavailable)
  const visibleItems = useMemo(() => menu.hasData && !menu.error
    ? menu.data.items.filter((item) => item.isActive && (categoryId === 'all' || item.categoryId === categoryId) &&
      item.name.toLocaleLowerCase('az').includes(search.trim().toLocaleLowerCase('az')))
    : [], [menu.hasData, menu.error, menu.data.items, categoryId, search])
  const subtotal = cart.reduce((sum, line) => sum + line.item.price * line.quantity, 0)
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const selectedOrderRecord = detail.hasData && detail.data?.kind === 'found' ? detail.data.order : null
  const selectedOrder = selectedOrderRecord && sentOrderTimes[selectedOrderRecord.id]
    ? displayOrder({ ...selectedOrderRecord, sentToKitchenAt: sentOrderTimes[selectedOrderRecord.id] })
    : selectedOrderRecord ? displayOrder(selectedOrderRecord) : null
  const orderPage = orders.hasData ? orders.data : null
  const selectedOutsidePage = selectedOrder && !orderPage?.items.some((order) => order.id === selectedOrder.id) ? [selectedOrder] : []
  const visibleOrders = [...selectedOutsidePage, ...(orderPage?.items || [])].sort((left, right) => {
    const priority = (order: SessionOrderResponse) => isPendingCustomerOrder(order) ? 0
      : order.statusId === orderStatusId.ready ? 1
        : order.statusId === orderStatusId.created && !order.sentToKitchenAt ? 2
          : order.statusId === orderStatusId.served || order.statusId === orderStatusId.closed || order.statusId === orderStatusId.cancelled ? 4 : 3
    return priority(left) - priority(right)
  })
  const pendingCustomerCount = visibleOrders.filter(isPendingCustomerOrder).length
  const filterOrders = (filter: typeof orderFilter) => visibleOrders.filter(record => {
    const order = displayOrder(record)
    const activeStatuses: number[] = [orderStatusId.created, orderStatusId.accepted, orderStatusId.preparing, orderStatusId.pendingWaiterConfirmation, orderStatusId.scheduled]
    return filter === 'all' || (filter === 'ready' ? order.statusId === orderStatusId.ready : filter === 'served' ? order.statusId === orderStatusId.served || order.statusId === orderStatusId.closed : activeStatuses.includes(order.statusId))
  })
  const filteredOrders = filterOrders(orderFilter)
  const pendingBody = pendingIntent ? JSON.parse(pendingIntent.payload) as CreateSessionOrderRequest : null
  const uncertainOrderConfirmed = uncertainOrderId !== null && Boolean(
    (selectedOrderRecord?.id === uncertainOrderId && selectedOrderRecord.sentToKitchenAt) ||
    orderPage?.items.find((order) => order.id === uncertainOrderId)?.sentToKitchenAt,
  )

  useEffect(() => {
    if (!cancel.intent?.uncertainReason) return
    const confirmed = selectedOrderRecord?.id === cancel.intent.order.id ? selectedOrderRecord
      : orderPage?.items.find((order) => order.id === cancel.intent?.order.id) ?? null
    cancel.reconcile(confirmed)
  })
  useEffect(() => {
    if (!cancellationRequest.intent?.uncertain) return
    const confirmed = selectedOrderRecord?.id === cancellationRequest.intent.order.id ? selectedOrderRecord
      : orderPage?.items.find((order) => order.id === cancellationRequest.intent?.order.id) ?? null
    cancellationRequest.reconcile(confirmed)
  })

  useEffect(() => {
    if (!uncertainOrderConfirmed || uncertainOrderId === null) return
    setUncertainOrderId(null)
    setDispatchError('')
    setDispatchErrorDetails([])
    setActionNotice(`Sifariş #${uncertainOrderId} mətbəxə göndərildi.`)
  }, [uncertainOrderConfirmed, uncertainOrderId])

  const uncertainServeConfirmed = uncertainServedId !== null && Boolean(
    (selectedOrderRecord?.id === uncertainServedId && selectedOrderRecord.servedAt) ||
    orderPage?.items.find((order) => order.id === uncertainServedId)?.servedAt,
  )
  useEffect(() => {
    if (!uncertainServeConfirmed || uncertainServedId === null) return
    setUncertainServedId(null)
    setServeError('')
    setActionNotice(`Sifariş #${uncertainServedId} təqdim edildi.`)
  }, [uncertainServeConfirmed, uncertainServedId])

  // Cavabı itmiş göndərmə yalnız həmin sifariş ID-si ilə təkrarlanır; yeni sifariş yaradılmır.
  async function sendToKitchen(orderId: number) {
    if (sendInFlightRef.current || sessionUnavailable || session.error || busy || cancellationBlocksSend(orderId) || requestBlocksOrder(orderId)) return
    const order = visibleOrders.find(record => record.id === orderId)
    if (!order || order.usesWaiterPreparation) return
    const customerApproval = isPendingCustomerOrder(order)
    sendInFlightRef.current = true
    setSendingOrderId(orderId)
    setDispatchError('')
    setDispatchErrorDetails([])
    setActionNotice('')
    try {
      const updated = await ecafeApi.tableSessions.sendOrderToKitchen(restaurantId, sessionId, orderId)
      if (updated.id !== orderId || !updated.sentToKitchenAt) throw new Error('Göndərmə cavabı təsdiqlənmədi.')
      if (!mountedRef.current) return
      setSentOrderTimes((current) => ({ ...current, [orderId]: updated.sentToKitchenAt! }))
      setUncertainOrderId(null)
      setActionNotice(customerApproval ? i18n.t('ui.waiter.approvedAndSent', { id: orderId }) : `Sifariş #${orderId} mətbəxə göndərildi.`)
      setOrdersRevision((value) => value + 1)
    } catch (error) {
      if (!mountedRef.current) return
      if (error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.statusCode)) {
        setUncertainOrderId(null)
        const feedback = normalizeCaughtApiError(error, 'Sifariş mətbəxə göndərilə bilmədi.')
        const stockError = ['KitchenOrderStockInsufficient', '5107'].includes(String(error.code))
        const labels: Record<string, string> = { ingredient: 'ingredient', required: 'required', available: 'available', unit: 'unit' }
        setDispatchError(feedback.message)
        setDispatchErrorDetails(feedback.details.map(detail => stockError && labels[detail.field?.toLowerCase() || ''] ? { ...detail, label: i18n.t(`ui.stockReservation.${labels[detail.field!.toLowerCase()]}`) } : detail))
        setOrdersRevision((value) => value + 1)
      } else {
        setUncertainOrderId(orderId)
        setDispatchError(`Sifariş #${orderId} üçün göndərmənin nəticəsi bilinmir. Eyni sifarişi təkrar göndərə bilərsiniz; yeni sifariş yaratmayın.`)
        setOrdersRevision((value) => value + 1)
      }
    } finally {
      sendInFlightRef.current = false
      if (mountedRef.current) setSendingOrderId(null)
    }
  }

  // Nəticəsi itən təqdimetmə eyni sifarişə təkrarlanır; yeni sifariş və ödəniş yaratmır.
  async function markServed(orderId: number) {
    if (serveInFlightRef.current || sessionUnavailable || session.error || busy || requestBlocksOrder(orderId) || readyBlocksOrder(orderId)) return
    serveInFlightRef.current = true
    setServingOrderId(orderId)
    setServeError('')
    setActionNotice('')
    try {
      const updated = await serveWaiterOrder(restaurantId, sessionId, orderId)
      if (!mountedRef.current) return
      setServedOrders((current) => ({ ...current, [orderId]: updated }))
      setUncertainServedId(null)
      setActionNotice(`Sifariş #${orderId} təqdim edildi.`)
      setOrdersRevision((value) => value + 1)
    } catch (error) {
      if (!mountedRef.current) return
      if (error instanceof ApiError && (error.statusCode === 403 || error.statusCode === 404)) {
        setServeAccessDenied(true)
        setUncertainServedId(null)
        setServedOrders({})
        setSelectedOrderId((current) => current === orderId ? null : current)
        setServeError('Bu sifariş və ya masa sessiyası artıq sizə əlçatan deyil.')
        setReloadKey((value) => value + 1)
      } else if (error instanceof ApiError && [400, 409, 422].includes(error.statusCode)) {
        setUncertainServedId(null)
        setServeError(normalizeCaughtApiError(error, 'Sifariş təqdim edildi kimi qeyd oluna bilmədi.').message)
        setOrdersRevision((value) => value + 1)
      } else {
        setUncertainServedId(orderId)
        setServeError(`Sifariş #${orderId} üçün təqdimetmənin nəticəsi bilinmir. Eyni sifarişin nəticəsini yenidən yoxlayın.`)
        setOrdersRevision((value) => value + 1)
      }
    } finally {
      serveInFlightRef.current = false
      if (mountedRef.current) setServingOrderId(null)
    }
  }

  // Nəticəsi bilinməyən POST-u yalnız əvvəlcədən saxlanmış açar və payload ilə təkrarlayır.
  async function sendIntent(intent: PendingOrderIntent) {
    if (inFlightRef.current || sessionUnavailable || session.error) return
    inFlightRef.current = true
    setBusy(true)
    setFeedback('')
    try {
      const order = await ecafeApi.tableSessions.createOrder(restaurantId, sessionId, intent.key, intent.payload)
      if (!Number.isSafeInteger(order.id) || order.id <= 0) throw new Error('Sifariş cavabı təsdiqlənmədi.')
      clearPendingOrderIntent(storageKey)
      clearWaiterOrderDraft(draftKey)
      if (!mountedRef.current) return
      setPendingIntent(null)
      setKeyConflict(false)
      setPriceConflict(false)
      setActionNotice(`${i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_96cfd8')}${order.id} ${i18n.t('ui.pages.staff.waiter_session_orders_page.yaradildi_mehsul_cemi_3ed07a')} ${money(order.subtotal)}${i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_metbexe_gonderilmeyib_e3d65a')}`)
      setCart([])
      setNote('')
      setSelectedOrderId(order.id)
      setActiveTab('orders')
      setOrdersRevision((value) => value + 1)
    } catch (error) {
      if (!mountedRef.current) return
      if (error instanceof ApiError && (error.code === 'OrderItemPriceChanged' || error.code === 'OrderItemUnavailable')) {
        clearPendingOrderIntent(storageKey)
        setPendingIntent(null)
        setPriceConflict(true)
        setMenuRevision((value) => value + 1)
        setFeedback(error.code === 'OrderItemPriceChanged'
          ? 'Məhsulun qiyməti dəyişib. Yeni qiyməti yoxlayıb təsdiqləyin.'
          : 'Seçilən məhsul artıq əlçatan deyil. Menyunu yoxlayıb səbəti düzəldin.')
      } else if (error instanceof ApiError && error.code === 'OrderRequestKeyConflict') {
        setKeyConflict(true)
        setFeedback('Bu cəhdin açarı başqa məzmunla istifadə olunub. Avtomatik yeni sifariş göndərilməyəcək; menecer ilə yoxlayın.')
      } else if (error instanceof ApiError && error.statusCode === 404) {
        setClosed(true)
        setFeedback('Masa sessiyası artıq açıq deyil. Sifariş göndərilmədi; siyahını yoxlayın.')
      } else if (error instanceof ApiError && (error.statusCode === 400 || error.statusCode === 422)) {
        clearPendingOrderIntent(storageKey)
        setPendingIntent(null)
        setFeedback(normalizeCaughtApiError(error).message)
      } else if (error instanceof ApiError && error.statusCode === 403) {
        setFeedback('Bu masa üçün sifariş icazəniz yoxdur. Restoran və rolunuzu yoxlayın.')
      } else {
        setFeedback('Sifarişin nəticəsi bilinmir. Yeni sifariş yaratmayın; eyni cəhdi təkrar yoxlayın.')
      }
    } finally {
      inFlightRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }

  // Yeni UUID-ni yalnız yeni, istifadəçi tərəfindən təsdiqlənmiş sifariş üçün yaradır.
  function submitNewOrder() {
    if (!canEdit || inFlightRef.current || !menu.hasData || menu.error) return
    if (validateOrderCart(cart, note) === 'empty') { setFeedback('Əvvəl məhsul seçin.'); return }
    if (validateOrderCart(cart, note) === 'invalid') {
      setFeedback('Məhsul sayı, miqdar və ya qeyd limitini yoxlayın.')
      return
    }
    const changed = cart.some((line) => {
      const current = menu.data.items.find((item) => item.id === line.item.id && item.isActive)
      return !current || Math.abs(current.price - line.item.price) > 0.001
    })
    if (changed) {
      setPriceConflict(true)
      setFeedback('Menyu dəyişib. Qiymətləri və məhsul əlçatanlığını təsdiqləyin.')
      return
    }
    const intent = { key: crypto.randomUUID(), payload: JSON.stringify(buildOrderBody(cart, note)), createdAt: Date.now() }
    try { savePendingOrderIntent(storageKey, intent) }
    catch { setFeedback('Sifariş cəhdi təhlükəsiz saxlanmadı. Brauzer yaddaşını yoxlayın.'); return }
    setActionNotice('')
    setPendingIntent(intent)
    void sendIntent(intent)
  }

  // Yeni qiyməti qəbul etmək ayrıca istifadəçi hərəkətidir; çatışmayan məhsul səbətdə qalır.
  function acceptCurrentPrices() {
    if (!menu.hasData || menu.isRefreshing || menu.error) return
    setCart((current) => current.map((line) => {
      const latest = menu.data.items.find((item) => item.id === line.item.id && item.isActive)
      return latest ? { ...line, item: latest } : line
    }))
    setPriceConflict(false)
    setFeedback('Qiymətlər yeniləndi. Əlçatan olmayan məhsulları səbətdən çıxarın və sifarişi yenidən təsdiqləyin.')
  }

  function addItem(item: MenuItem) {
    if (!canEdit) return
    const existing = cart.find((line) => line.item.id === item.id)
    if ((existing?.quantity ?? 0) >= 100 || (!existing && cart.length >= 100)) {
      setFeedback('Məhsul və ya miqdar limiti dolub.')
      return
    }
    setCart((current) => existing
      ? current.map((line) => line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current, { item, quantity: 1, note: '' }])
    setFeedback('')
  }

  function changeQuantity(itemId: string, delta: number) {
    if (!canEdit) return
    setCart((current) => current.map((line) => line.item.id === itemId
      ? { ...line, quantity: Math.min(100, line.quantity + delta) } : line).filter((line) => line.quantity > 0))
  }

  return <main className="staff-page waiter-orders-page">
    {itemCancel.notice ? <StatusMessage tone={itemCancel.notice.tone} autoHideMs={false}>{itemCancel.notice.message}</StatusMessage> : null}
    {itemCancel.pending && !itemCancel.visible ? <div className="item-cancel-resume"><span>{i18n.t('ui.itemCancel.uncertain')}</span><Button type="button" variant="secondary" disabled={itemCancel.busy || cancel.busy || cancellationRequest.busy || sessionUnavailable} onClick={() => void itemCancel.resume()}>{i18n.t('ui.orderCancel.retry')}</Button></div> : null}
    <header className="waiter-orders-heading">
      <ButtonLink to="/waiter?view=tables" variant="ghost" className="waiter-orders-back"><ArrowLeft size={17} />{i18n.t('ui.pages.staff.waiter_session_orders_page.aciq_masalar_94a704')}</ButtonLink>
      <div><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.masa_sifarisleri_8cfcea')}</span><h1>{session.data ? session.data.tableName || `Masa-${session.data.tableNo}` : i18n.t('ui.pages.staff.waiter_session_orders_page.masa_sifarisleri_a21dba')}</h1></div>
    </header>
    {session.isLoading ? <p role="status">{i18n.t('ui.pages.staff.waiter_session_orders_page.masa_sessiyasi_yuklenir_48c96c')}</p> : null}
    {session.error ? <StatusMessage tone="danger" autoHideMs={false}>{session.error}</StatusMessage> : null}
    {sessionUnavailable ? <StatusMessage tone="warning" autoHideMs={false}>{i18n.t('ui.pages.staff.waiter_session_orders_page.bu_masa_sessiyasi_size_aid_deyil_ve_ya_88d546')}{pendingIntent ?i18n.t('ui.pages.staff.waiter_session_orders_page.evvelki_cehdin_neticesini_menecer_ile__5b1cad') : ''}</StatusMessage> : null}
    {sessionUnavailable && orders.error ? <StatusMessage tone="danger" autoHideMs={false}>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_siyahisi_yenilenmedi_085ed1')} {orders.error}</StatusMessage> : null}
    {sessionUnavailable && detail.error ? <StatusMessage tone="danger" autoHideMs={false}>{detail.error}</StatusMessage> : null}
    {sessionUnavailable && menu.error ? <StatusMessage tone="danger" autoHideMs={false}>{menu.error}</StatusMessage> : null}
    {session.data && !sessionUnavailable ? <div className="waiter-orders-session">
      {session.data.reservationId === null || session.data.customerName ? <span>{session.data.reservationId === null ? i18n.t('ui.walkIn.label') : session.data.customerName}</span> : null}
      <span><UsersRound size={16} aria-hidden="true" />{session.data.peopleCount == null ? i18n.t('ui.pages.staff.waiter_session_orders_page.qonaq_sayi_qeyd_olunmayib_98c6e4') : i18n.t('ui.count.guests', { count: session.data.peopleCount })}</span>
      {session.data.reservationId === null && session.data.mustVacateAt ? <span>{i18n.t('ui.walkIn.departBy')} {formatReservationDateTime(session.data.mustVacateAt, session.data.timeZone)}</span> : null}
      {bill?.isOpen && !session.error ? <Badge tone="success">{i18n.t('ui.bookingJourney.inService')}</Badge> : null}
    </div> : null}
    {session.data && !sessionUnavailable ? <section className="waiter-bill-shortcut" aria-labelledby="waiter-bill-shortcut-label">
      <div className="waiter-bill-shortcut-balance">
        <h2 id="waiter-bill-shortcut-label">{i18n.t('ui.workspace.remaining')}</h2>
        <div role="status">
          {currentBill ? <strong>{currentBill.remainingAmount.toFixed(2)} {currentBill.currencyCode === 'AZN' ? '\u20bc' : currentBill.currencyCode}</strong>
            : <span>{i18n.t(billStatusKey)}</span>}
        </div>
      </div>
      <Button type="button" variant="secondary" aria-controls="waiter-session-bill" onClick={() => { setActiveTab('bill'); billTabRef.current?.focus({ preventScroll: true }) }}>
        <Wallet size={17} aria-hidden="true" />{i18n.t('ui.workspace.viewBill')}
      </Button>
    </section> : null}
    {session.data && !sessionUnavailable ? <div className="waiter-workspace-tabs" role="group" aria-label={i18n.t('ui.waiter.workspaceTabs')}>
      <button type="button" aria-pressed={activeTab === 'orders'} className={activeTab === 'orders' ? 'is-active' : ''} onClick={() => setActiveTab('orders')}><ReceiptText size={16} aria-hidden="true" /><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisler_0b5f10')}</span></button>
      <button type="button" aria-pressed={activeTab === 'new'} className={activeTab === 'new' ? 'is-active' : ''} onClick={() => setActiveTab('new')}><Plus size={16} aria-hidden="true" /><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.yeni_sifaris_aac4a7')}{itemCount ? ` · ${itemCount}` : ''}</span></button>
      <button ref={billTabRef} type="button" aria-controls="waiter-session-bill" aria-pressed={activeTab === 'bill'} className={activeTab === 'bill' ? 'is-active' : ''} onClick={() => setActiveTab('bill')}><Wallet size={16} aria-hidden="true" /><span>{i18n.t('ui.waiter.bill')}</span></button>
    </div> : null}
    <div className={`waiter-orders-layout${activeTab !== 'orders' ? ' is-wide' : ''}`}><div className="waiter-orders-main">
    {session.data && !sessionUnavailable ? <section id="waiter-session-bill" className="waiter-orders-bill" hidden={activeTab !== 'bill'} aria-label={i18n.t('ui.waiter.bill')}>
      <SessionCloseReviewActions restaurantId={restaurantId} reservationId={session.data.reservationId} sessionId={sessionId} canComplete={session.data.reservationId !== null || session.data.statusId === walkInSessionStatus.open} completeAs="waiter" canContinue={false} requiresReview={session.data.requiresCloseReview} reviewDueAt={session.data.closeReviewDueAt} reviewConfirmedAt={session.data.closeReviewConfirmedAt} timeZone={session.data.timeZone} billRevision={ordersRevision} onBillChange={setBill} onBillLoadingChange={setBillLoading} onPaymentCheckRequiredChange={setPaymentCheckRequired} onChanged={() => navigate('/waiter?view=tables')} />
    </section> : null}
    {billPaymentPending ? <StatusMessage tone="warning" autoHideMs={false}>{i18n.t('ui.pages.staff.waiter_session_orders_page.odenis_gozlemededir_yeni_sifaris_ucun__fe73dd')}</StatusMessage> : null}
    {activeTab === 'new' && session.data && !sessionUnavailable && !bill ? <StatusMessage tone="warning" autoHideMs={false}>{i18n.t('ui.waiter.billUnavailable')}</StatusMessage> : null}
    {actionNotice ? <StatusMessage tone="success" className="staff-action-toast">{actionNotice}</StatusMessage> : null}
    {ready.error ? <StatusMessage details={ready.details} tone={ready.checkId === null ? 'danger' : 'warning'} autoHideMs={false} dismissible={ready.checkId === null}>
      {ready.error}
    </StatusMessage> : null}
    {ready.checkId !== null ? <Button type="button" variant="secondary" disabled={sessionUnavailable || Boolean(session.error) || ready.busyId !== null}
      onClick={() => { if (ready.checkId !== null) void ready.run(ready.checkId, true) }}><RefreshCw size={16} aria-hidden="true" />{i18n.t('ui.waiterPreparation.check')}</Button> : null}
    {dispatchError ? <StatusMessage details={dispatchErrorDetails} tone={uncertainOrderId !== null ? 'warning' : 'danger'} autoHideMs={false}>{dispatchError}</StatusMessage> : null}
    {serveError ? <StatusMessage tone={uncertainServedId !== null ? 'warning' : 'danger'} autoHideMs={false}>{serveError}</StatusMessage> : null}
    {cancel.notice && cancel.noticeTone !== 'success' ? <StatusMessage tone="warning" autoHideMs={false}>{cancel.notice}</StatusMessage> : null}
    {cancellationRequest.notice && cancellationRequest.noticeTone !== 'success' ? <StatusMessage tone="warning" autoHideMs={false}>{cancellationRequest.notice}</StatusMessage> : null}
    {feedback && !sessionUnavailable ? <StatusMessage tone={pendingIntent || priceConflict || keyConflict ? 'warning' : 'danger'} autoHideMs={false}>{feedback}</StatusMessage> : null}
    {draftError && !sessionUnavailable ? <StatusMessage tone="warning" autoHideMs={false}>{draftError}</StatusMessage> : null}
    {pendingIntent && !sessionUnavailable ? <div className="waiter-order-pending">
      <div><strong>{i18n.t('ui.pages.staff.waiter_session_orders_page.neticesi_bilinmeyen_cehd_8d8644')}</strong><p>{i18n.t('ui.pages.staff.waiter_session_orders_page.bu_cehd_avtomatik_tekrarlanmir_tekrar__7f930a')}</p>
        {pendingBody ? <ul>{pendingBody.items.map((line) => <li key={line.itemId}>{menu.data.items.find((item) => Number(item.id) === line.itemId)?.name || `Məhsul #${line.itemId}`} · {i18n.t('ui.count.items', { count: line.quantity })} · {money(line.expectedUnitPrice)}{line.note ? ` · ${line.note}` : ''}</li>)}</ul> : null}
        {pendingBody?.note ? <p>{i18n.t('ui.pages.staff.waiter_session_orders_page.umumi_qeyd_bf8c91')} {pendingBody.note}</p> : null}
      </div>
      <Button type="button" disabled={busy || keyConflict || Boolean(session.error)} onClick={() => void sendIntent(pendingIntent)}><RefreshCw size={17} />{i18n.t('ui.pages.staff.waiter_session_orders_page.eyni_cehdi_yoxla_668041')}</Button>
    </div> : null}
    {priceConflict && !pendingIntent ? <div className="waiter-order-price-review"><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.qiymet_ve_elcatanligi_yeniden_yoxlayin_357c7b')}</span><Button type="button" variant="secondary" disabled={!menu.hasData || menu.isRefreshing || Boolean(menu.error)} onClick={acceptCurrentPrices}>{i18n.t('ui.pages.staff.waiter_session_orders_page.yeni_qiymetleri_qebul_et_c0371c')}</Button></div> : null}
    {activeTab === 'orders' && session.data?.reservationId && !sessionUnavailable ? <OrderConversionEntry restaurantId={Number(restaurantId)} reservationId={session.data.reservationId} tableSessionId={sessionId} timeZone={session.data.timeZone} viewer="waiter" canCreateOrders={session.data.canCreateOrders} dispatchOrderIds={filteredOrders.map(order => order.id)} onOrderChanged={() => setOrdersRevision(value => value + 1)} /> : null}
    {!sessionUnavailable && !session.error && activeTab === 'new' ? <div className="waiter-orders-compose">
      <section className="waiter-orders-menu" aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.restoran_menyusu_6b012b')}>
        <div className="waiter-orders-section-heading"><h2>{i18n.t('ui.pages.staff.waiter_session_orders_page.menyu_da3241')}</h2><Button type="button" variant="secondary" title={i18n.t('ui.pages.staff.waiter_session_orders_page.menyunu_yenile_a50a44')} aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.menyunu_yenile_a50a44')} onClick={() => setMenuRevision((value) => value + 1)}><RefreshCw size={17} /></Button></div>
        <div className="waiter-orders-menu-filters"><label>{i18n.t('ui.pages.staff.waiter_session_orders_page.mehsul_axtar_b645b4')}<span className="waiter-orders-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={i18n.t('ui.pages.staff.waiter_session_orders_page.mehsul_adi_24606f')} /></span></label><label>{i18n.t('ui.pages.staff.waiter_session_orders_page.kateqoriya_2812c5')}<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="all">{i18n.t('ui.pages.staff.waiter_session_orders_page.hamisi_fba8f8')}</option>{menu.data.categories.filter((category) => category.isActive).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>
        {menu.isLoading ? <p role="status">{i18n.t('ui.pages.staff.waiter_session_orders_page.menyu_yuklenir_b8bb64')}</p> : null}
        {menu.error ? <StatusMessage tone="danger" autoHideMs={false}>{menu.error}</StatusMessage> : null}
        {menu.hasData && !menu.error && visibleItems.length === 0 ? <p className="waiter-orders-muted">{i18n.t('ui.pages.staff.waiter_session_orders_page.uygun_mehsul_tapilmadi_5efc83')}</p> : null}
        <div className="waiter-orders-menu-list">{visibleItems.map((item) => <div className="waiter-orders-menu-item" key={item.id}><span className="waiter-product-art"><UtensilsCrossed size={24} aria-hidden="true" />{item.image && !item.image.startsWith('https://images.unsplash.com/photo-1546069901-ba9599a7e63c') ? <img key={item.image} src={item.image} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} /> : null}</span><div><strong>{item.name}</strong><span>{item.categoryName || 'Menyu'}</span></div><strong>{money(item.price)}</strong><Button type="button" variant="secondary" disabled={!canEdit} onClick={() => addItem(item)} title={`${item.name} əlavə et`} aria-label={`${item.name} əlavə et`}><Plus size={17} /></Button></div>)}</div>
      </section>
      <section className="waiter-orders-cart" aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.yeni_sifaris_aac4a7')}>
        <div className="waiter-orders-section-heading"><div><h2>{i18n.t('ui.pages.staff.waiter_session_orders_page.yeni_sifaris_aac4a7')}</h2><span>{i18n.t('ui.count.items', { count: itemCount })}</span></div><ShoppingBasket size={18} aria-hidden="true" /></div>
        {cart.length === 0 ? <p className="waiter-orders-muted">{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_ucun_menyudan_mehsul_elave_edi_a35435')}</p> : <div className="waiter-orders-cart-lines">{cart.map((line) => <div className="waiter-orders-cart-line" key={line.item.id}>
          <div className="waiter-orders-cart-line-main"><strong>{line.item.name}</strong><div className="waiter-orders-stepper"><button type="button" disabled={!canEdit} aria-label={`${line.item.name} azalt`} onClick={() => changeQuantity(line.item.id, -1)}><Minus size={15} /></button><span>{line.quantity}</span><button type="button" disabled={!canEdit || line.quantity >= 100} aria-label={`${line.item.name} artır`} onClick={() => changeQuantity(line.item.id, 1)}><Plus size={15} /></button></div><strong className="waiter-orders-line-total">{money(line.item.price * line.quantity)}</strong><button className="waiter-orders-remove" type="button" disabled={!canEdit} title={i18n.t('ui.pages.staff.waiter_session_orders_page.mehsulu_sil_04b540')} aria-label={`${line.item.name} sil`} onClick={() => setCart((current) => current.filter((item) => item.item.id !== line.item.id))}><Trash2 size={16} /></button></div>
          <details className="waiter-orders-note"><summary>{line.note ? `Qeyd: ${line.note}` :i18n.t('ui.pages.staff.waiter_session_orders_page.qeyd_elave_et_6e801f')}</summary><label>{i18n.t('ui.pages.staff.waiter_session_orders_page.mehsul_qeydi_f3bc85')}<input value={line.note} maxLength={500} disabled={!canEdit} onChange={(event) => setCart((current) => current.map((item) => item.item.id === line.item.id ? { ...item, note: event.target.value } : item))} placeholder={i18n.t('ui.pages.staff.waiter_session_orders_page.isteye_bagli_1d54da')} /></label></details>
        </div>)}</div>}
        <details className="waiter-orders-note waiter-orders-general-note"><summary>{note ? `Sifariş qeydi: ${note}` :i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_qeydi_elave_et_ce38df')}</summary><label>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_qeydi_0fdc39')}<textarea value={note} maxLength={1000} disabled={!canEdit} onChange={(event) => setNote(event.target.value)} rows={3} placeholder={i18n.t('ui.pages.staff.waiter_session_orders_page.isteye_bagli_1d54da')} /></label></details>
        <div className="waiter-orders-cart-footer"><div><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.mehsul_cemi_82c1ba')}</span><strong>{money(subtotal)}</strong></div><Button type="button" disabled={!canEdit || !cart.length || !menu.hasData || Boolean(menu.error)} onClick={submitNewOrder}>{busy ?i18n.t('ui.pages.staff.waiter_session_orders_page.gonderilir_e1bb27') :i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisi_yarat_4c2250')}</Button></div>
      </section>
    </div> : null}
    {!sessionUnavailable && activeTab === 'orders' ? <section className="waiter-orders-history" aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.masa_sifarisleri_a21dba')}>
      <div className="waiter-orders-section-heading"><div><h2>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisler_0b5f10')}</h2><span>{orderPage ? `${orderPage.totalCount} sifariş` : ''}</span>{pendingCustomerCount > 0 ? <span className="waiter-orders-pending-count">{i18n.t('ui.waiter.pendingCustomerOrders', { count: pendingCustomerCount })}</span> : null}</div><Button type="button" variant="secondary" title={i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisleri_yenile_870c48')} aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisleri_yenile_870c48')} onClick={() => setOrdersRevision((value) => value + 1)}><RefreshCw size={17} /></Button></div>
      {orders.isLoading && !orderPage ? <p role="status">{i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisler_yuklenir_917624')}</p> : null}
      {orders.error ? <StatusMessage tone="danger" autoHideMs={false}>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_siyahisi_yenilenmedi_085ed1')} {orders.error}</StatusMessage> : null}
      {orderPage ? <div className="waiter-order-filters"><span>{i18n.t('ui.workspace.onPage')}</span><div role="group" aria-label={i18n.t('ui.workspace.filter')}>{(['all', 'ready', 'active', 'served'] as const).map(filter => <button type="button" key={filter} aria-pressed={orderFilter === filter} onClick={() => setOrderFilter(filter)}>{i18n.t(`ui.workspace.${filter}`)}<span>{filterOrders(filter).length}</span></button>)}</div></div> : null}
      {orderPage && visibleOrders.length === 0 ? <p className="waiter-orders-muted">{i18n.t('ui.pages.staff.waiter_session_orders_page.bu_masa_ucun_sifaris_yoxdur_67bbfa')}</p> : null}
      {orderPage && visibleOrders.length > 0 && filteredOrders.length === 0 ? <p className="waiter-orders-muted">{i18n.t('ui.workspace.noMatches')}</p> : null}
      {filteredOrders.length > 0 ? <div className="waiter-orders-history-list">{filteredOrders.map((record) => {
        const order = displayOrder(record)
        const pendingCustomer = isPendingCustomerOrder(order)
        const canSendToKitchen = !order.usesWaiterPreparation && (pendingCustomer || order.statusId === orderStatusId.created && !order.sentToKitchenAt)
        const canMarkReady = order.usesWaiterPreparation && order.canMarkReadyByWaiter && !ready.blocked.has(order.id)
        const readyBusy = ready.busyId === order.id
        const readyLocked = readyBlocksOrder(order.id)
        const orderActionUnavailable = busy || sessionUnavailable || !session.data || Boolean(session.error)
        return <div className={`waiter-order-row${selectedOrderId === order.id ? ' is-selected' : ''}${pendingCustomer ? ' is-awaiting-approval' : ''}`} key={order.id}>
          <button type="button" className="waiter-order-row-main" aria-expanded={selectedOrderId === order.id} onClick={() => setSelectedOrderId(selectedOrderId === order.id ? null : order.id)}><ReceiptText size={21} aria-hidden="true" /><span className="waiter-order-history-id"><strong>{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_96cfd8')}{order.id}</strong><small>{formatReservationDateTime(order.openedAt, session.data?.timeZone)}</small></span><span className={`waiter-order-card-status status-${order.statusId}`}>{waiterOrderStatus(order, sentOrderTimes[order.id] || order.sentToKitchenAt)}</span></button>
          <OrderContents order={order} sentAt={sentOrderTimes[order.id] || order.sentToKitchenAt} />
          <div className="waiter-order-card-total"><span>{i18n.t('ui.pages.staff.waiter_session_orders_page.mehsul_cemi_82c1ba')}</span><strong>{money(order.subtotal)}</strong></div>
          {order.cancellationRequest ? <CancellationRequestInfo request={order.cancellationRequest} timeZone={session.data?.timeZone} /> : null}
          {canSendToKitchen || canMarkReady || order.canMarkServed || order.canCancel || order.canForwardCancellationRequest || order.canRequestCancellation || cancel.intent?.uncertainReason && cancel.intent.order.id === order.id || cancellationRequest.intent?.uncertain && cancellationRequest.intent.order.id === order.id ? <div className="waiter-order-row-actions">
            {order.canCancel || order.canRequestCancellation ? <Button type="button" variant="secondary" disabled={readyLocked || itemCancel.blocked || busy || Boolean(pendingIntent) || sendingOrderId !== null || servingOrderId !== null || sessionUnavailable || Boolean(session.error || orders.error) || cancel.busy || Boolean(cancel.intent) || cancellationRequest.busy || Boolean(cancellationRequest.intent)} onClick={() => itemCancel.open(order)}><Minus size={16} />{i18n.t('ui.itemCancel.action')}</Button> : null}
            {canSendToKitchen ? <Button type="button" variant={pendingCustomer ? 'primary' : 'secondary'} disabled={itemCancel.blocked || orderActionUnavailable || sendingOrderId !== null || cancellationBlocksSend(order.id) || requestBlocksOrder(order.id)} onClick={() => void sendToKitchen(order.id)}>{sendingOrderId === order.id ? <LoaderCircle className="waiter-order-dispatch-spinner" size={16} /> : <SendHorizontal size={16} />}{sendingOrderId === order.id ? i18n.t(pendingCustomer ? 'ui.waiter.approvingAndSending' : 'ui.pages.staff.waiter_session_orders_page.gonderilir_e1bb27') : uncertainOrderId === order.id ? i18n.t('ui.pages.staff.waiter_session_orders_page.eyni_sifarisi_tekrar_gonder_a76b51') : i18n.t(pendingCustomer ? 'ui.waiter.approveAndSend' : 'ui.pages.staff.waiter_session_orders_page.metbexe_gonder_784c49')}</Button> : null}
            {canMarkReady ? <Button type="button" disabled={orderActionUnavailable || Boolean(orders.error) || orders.isRefreshing || ready.busyId !== null || ready.checkId !== null || cancellationBlocksSend(order.id) || requestBlocksOrder(order.id)} onClick={() => void ready.run(order.id)}>
              {readyBusy ? <LoaderCircle className="waiter-order-dispatch-spinner" size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
              {i18n.t(readyBusy ? 'ui.waiterPreparation.marking' : pendingCustomer ? 'ui.waiterPreparation.approveAndMark' : 'ui.waiterPreparation.mark')}
            </Button> : null}
            {order.canMarkServed ? <Button type="button" disabled={readyLocked || itemCancel.blocked || orderActionUnavailable || servingOrderId !== null || requestBlocksOrder(order.id)} onClick={() => void markServed(order.id)}>{servingOrderId === order.id ? <LoaderCircle className="waiter-order-dispatch-spinner" size={16} /> : <CircleCheck size={16} />}{servingOrderId === order.id ? i18n.t('ui.pages.staff.waiter_session_orders_page.qeyd_edilir_b735f7') : uncertainServedId === order.id ? i18n.t('ui.waiter.checkServeResult') : i18n.t('ui.waiter.serve')}</Button> : null}
            {order.canCancel || cancel.intent?.uncertainReason && cancel.intent.order.id === order.id ? <Button type="button" variant="secondary" className="waiter-order-cancel-action" disabled={readyLocked || itemCancel.blocked || busy || Boolean(pendingIntent) || sendingOrderId !== null || servingOrderId !== null || sendInFlightRef.current || serveInFlightRef.current || sessionUnavailable || !session.data || Boolean(session.error) || Boolean(orders.error) || cancel.busy || cancellationRequest.busy || Boolean(cancel.intent?.uncertainReason && cancel.intent.order.id !== order.id)} onClick={() => { if (inFlightRef.current || sendInFlightRef.current || serveInFlightRef.current || pendingIntent || readyLocked) return; cancel.open(order, session.data?.tableName || `Masa-${session.data?.tableNo ?? order.tableId}`) }}><Ban size={16} />{i18n.t('ui.orderCancel.action')}</Button>
              : order.canForwardCancellationRequest || order.canRequestCancellation || cancellationRequest.intent?.uncertain && cancellationRequest.intent.order.id === order.id ? <Button type="button" variant="secondary" className="waiter-order-cancel-action" disabled={readyLocked || itemCancel.blocked || busy || Boolean(pendingIntent) || sendingOrderId !== null || servingOrderId !== null || sendInFlightRef.current || serveInFlightRef.current || sessionUnavailable || Boolean(session.error) || Boolean(orders.error) || cancel.busy || cancellationRequest.busy} onClick={() => { if (inFlightRef.current || sendInFlightRef.current || serveInFlightRef.current || pendingIntent || readyLocked) return; const uncertain = cancellationRequest.intent?.uncertain && cancellationRequest.intent.order.id === order.id ? cancellationRequest.intent : null; cancellationRequest.open(uncertain?.order ?? order, uncertain?.operation ?? (order.canForwardCancellationRequest ? 'forward' : 'request')) }}><Ban size={16} />{i18n.t(order.canForwardCancellationRequest ? 'ui.cancellationRequest.forward' : 'ui.cancellationRequest.action')}</Button> : null}
          </div> : null}
        </div>
      })}</div> : null}
      {orderPage ? <PaginationControls ariaLabel={i18n.t('ui.pages.staff.waiter_session_orders_page.masa_sifarisi_sehifeleri_5776fb')} pageIndex={orderPage.pageIndex} totalPages={orderPage.totalPages} totalCount={orderPage.totalCount} pageSize={20} hasPreviousPage={orderPage.hasPreviousPage} hasNextPage={orderPage.hasNextPage} onPageChange={(next) => { setPage(next); setSelectedOrderId(null); setOrderFilter('all') }} /> : null}
      {selectedOrderId !== null ? <aside className="waiter-orders-detail" aria-label={i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_detali_f143a4')}>{detail.isLoading && !selectedOrder ? <p role="status">{i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_detali_yuklenir_d98e58')}</p> : null}{detail.error ? <StatusMessage tone="danger" autoHideMs={false}>{detail.error}</StatusMessage> : null}{selectedOrder ? <OrderSummary order={selectedOrder} timeZone={session.data?.timeZone} onClose={() => setSelectedOrderId(null)} /> : null}</aside> : null}
    </section> : null}
    </div>
    {activeTab === 'orders' && session.data && !sessionUnavailable ? <aside className="waiter-session-rail" aria-label={i18n.t('ui.workspace.summary')}>
      <header><div><span>{i18n.t('ui.workspace.summary')}</span><h2>{session.data.tableName || `Masa-${session.data.tableNo}`}</h2></div><Table2 size={28} aria-hidden="true" /></header>
      <dl><div><dt><UsersRound size={15} />{i18n.t('ui.walkIn.guests')}</dt><dd>{session.data.peopleCount ?? '—'}</dd></div><div><dt><Clock3 size={15} />{i18n.t('ui.workspace.opened')}</dt><dd>{formatReservationDateTime(session.data.openedAt, session.data.timeZone)}</dd></div><div><dt><ReceiptText size={15} />{i18n.t('ui.pages.staff.waiter_session_orders_page.sifarisler_0b5f10')}</dt><dd>{orderPage?.totalCount ?? '—'}</dd></div></dl>
      {session.data.mustVacateAt ? <div className="waiter-rail-deadline"><Clock3 size={17} /><div>{i18n.t('ui.walkIn.departBy')}<strong>{formatReservationDateTime(session.data.mustVacateAt, session.data.timeZone)}</strong></div></div> : null}
      <div className="waiter-rail-amount"><span>{i18n.t('ui.workspace.total')}</span><strong>{bill ? `${bill.totalAmount.toFixed(2)} ${bill.currencyCode}` : '—'}</strong></div>
      <Button type="button" onClick={() => setActiveTab('new')}><Plus size={17} />{i18n.t('ui.workspace.addOrder')}</Button>
    </aside> : null}
    </div>
    {cancel.intent?.visible ? <OrderCancellationDialog key={cancel.intent.order.id} order={cancel.intent.order} tableName={cancel.intent.tableName} busy={cancel.busy} error={cancel.error} uncertainReason={cancel.intent.uncertainReason} onClose={cancel.close} onConfirm={(reason) => void cancel.submit(reason)} /> : null}
    {itemCancel.visible && itemCancel.order ? <OrderItemCancellationDialog key={itemCancel.order.id} order={itemCancel.order} pending={itemCancel.pending} busy={itemCancel.busy} error={itemCancel.error} onClose={itemCancel.close} onConfirm={(reason, items) => void itemCancel.submit(reason, items)} /> : null}
    {cancellationRequest.intent?.visible ? <CancellationRequestDialog key={`${cancellationRequest.intent.order.id}:${cancellationRequest.intent.operation}`} order={cancellationRequest.intent.order} operation={cancellationRequest.intent.operation} busy={cancellationRequest.busy} error={cancellationRequest.error} uncertainReason={cancellationRequest.intent.uncertain ? cancellationRequest.intent.reason : null} onClose={cancellationRequest.close} onConfirm={(reason) => void cancellationRequest.submit(reason)} /> : null}
  </main>
}
