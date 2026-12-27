import { ArrowLeft, ArrowRight, Check, Clock3, LockKeyhole, ReceiptText, RefreshCw, Search, SearchX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CancellationRequestInfo } from '../../features/orders/CancellationRequestInfo'
import { ManagerRefundEntry } from '../../features/managerRefund/ManagerRefundEntry'
import { ClosedSaleCorrectionEntry } from '../../features/closedSaleCorrection/ClosedSaleCorrectionEntry'
import { useWorkspaceOrderRead } from '../../features/workspaceOrders/useWorkspaceOrderRead'
import { workspaceDateError, workspaceOrdersApi, type WorkspaceOrder, type WorkspaceOrderDetail, type WorkspaceOrderQuery, type WorkspaceRestaurant, type WorkspaceStatusGroup } from '../../features/workspaceOrders/workspaceOrdersApi'
import { workspaceMoney, workspaceOrderStatuses, workspaceOrderTone, workspaceSessionState, workspaceSettlementState, workspaceSourceLabel } from '../../features/workspaceOrders/workspaceOrderPresentation'
import { useAuth } from '../../shared/auth/AuthContext'
import { AdminRoleIds, hasPermission, isPlatformAdmin } from '../../shared/auth/authz'
import { i18n, getCurrentLanguage } from '../../shared/i18n/i18n'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { orderKitchenLabel, orderStatusId } from '../../shared/lib/orderStatus'
import { useOrderInvalidation } from '../../shared/realtime/useOrderInvalidation'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { LocalizedDateInput } from '../../shared/ui/LocalizedDateInput'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { usePaginationMetadata } from '../../shared/ui/usePaginationMetadata'
import { RestaurantSelectField } from '../../shared/ui/RestaurantSelectField'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import './workspace-orders.css'

const positiveId = (value: string | null | undefined) => value && /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : null
const orderGroups = ['all', 'active', 'completed', 'cancelled'] as const
const restaurantOptionsPageSize = 20
const pendingCancellation = (order: WorkspaceOrder) => order.cancellationRequestStatusId === 1 || order.cancellationRequestStatusId === 2
function waiterLabel(order: WorkspaceOrder) { return order.waiterUserId ? i18n.t('ui.panelOrders.waiterNumber', { id: order.waiterUserId }) : '—' }
function RequestMark({ order }: { order: WorkspaceOrder }) { return pendingCancellation(order) ? <span className="workspace-order-request"><Clock3 size={13} />{i18n.t('ui.panelOrders.pendingCancellation')}</span> : null }
function Skeleton() { return <div className="workspace-order-skeleton" role="status" aria-label={i18n.t('ui.panelOrders.loading')}>{Array.from({ length: 5 }, (_, index) => <div key={index}><span /><span /><span /></div>)}</div> }
function Empty({ denied = false, onReset }: { denied?: boolean; onReset?: () => void }) {
  return <div className="workspace-orders-empty">{denied ? <LockKeyhole size={28} /> : <SearchX size={28} />}<h2>{i18n.t(denied ? 'ui.panelOrders.denied' : 'ui.panelOrders.empty')}</h2>{!denied ? <p>{i18n.t('ui.panelOrders.emptyHint')}</p> : null}{onReset && !denied ? <Button type="button" variant="secondary" onClick={onReset}>{i18n.t('ui.panelOrders.reset')}</Button> : null}</div>
}
function Feedback({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="workspace-orders-feedback"><StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{message}</StatusMessage>{retry ? <Button type="button" variant="secondary" onClick={retry}><RefreshCw size={16} />{i18n.t('ui.panelOrders.retry')}</Button> : null}</div>
}

export function WorkspaceOrdersPage() {
  useTranslation()
  const { user, scopeRevision, isProfileVerified } = useAuth()
  const allowed = Boolean(user && AdminRoleIds.includes(user.roleId) && hasPermission(user, 'ViewReports') && isProfileVerified)
  return <ScopedWorkspaceOrders key={`${user?.userId}:${user?.roleId}:${user?.restaurantId}:${scopeRevision}`} allowed={allowed} />
}
function ScopedWorkspaceOrders({ allowed }: { allowed: boolean }) {
  const { user, selectProfile } = useAuth()
  const { orderId: orderParam } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  const language = getCurrentLanguage()
  const [restaurantSearch, setRestaurantSearch] = useState('')
  const [optionsQuery, setOptionsQuery] = useState({ pageNumber: 1, search: '' })
  const options = useWorkspaceOrderRead('workspace-restaurants:' + language + ':' + JSON.stringify(optionsQuery), allowed, revision, signal => workspaceOrdersApi.restaurants({ ...optionsQuery, pageSize: restaurantOptionsPageSize }, signal))
  const optionsMatch = restaurantSearch.trim() === optionsQuery.search
  const optionsPagination = usePaginationMetadata(optionsMatch ? options.data : null, JSON.stringify([language, optionsQuery.search]), optionsMatch && options.loading)
  const restaurants = (restaurantSearch.trim() === optionsQuery.search ? options.data?.items || [] : []).filter(restaurant => isPlatformAdmin(user) || user?.profiles.some(profile => profile.restaurantId === restaurant.id && profile.roleId === user.roleId))
  const requested = params.get('restaurantId')
  const restaurantId = requested ? positiveId(requested) ? requested : '' : user?.restaurantId || ''
  const selected = useWorkspaceOrderRead('workspace-restaurant-lookup:' + restaurantId + ':' + language, allowed && Boolean(restaurantId), revision, signal => workspaceOrdersApi.restaurants({ restaurantId: Number(restaurantId), pageSize: 1 }, signal))
  const restaurant = selected.data?.items.find(item => item.id === restaurantId)
  const singleRestaurant = Boolean(restaurant && options.data?.totalCount === 1 && optionsQuery.pageNumber === 1 &&
    !optionsQuery.search && !restaurantSearch.trim() && !options.loading && !options.error && !options.denied &&
    restaurants.length === 1 && restaurants[0].id === restaurantId)
  const scopeReady = Boolean(allowed && restaurant && !options.denied && !selected.denied && (isPlatformAdmin(user) || restaurantId === user?.restaurantId))
  const orderId = orderParam === undefined ? null : positiveId(orderParam) || 0
  useEffect(() => {
    if (restaurantSearch.trim() === optionsQuery.search) return
    const timer = window.setTimeout(() => setOptionsQuery({ search: restaurantSearch.trim(), pageNumber: 1 }), 300)
    return () => window.clearTimeout(timer)
  }, [restaurantSearch, optionsQuery.search])
  useEffect(() => {
    if (options.data && optionsQuery.pageNumber > Math.max(1, options.data.totalPages)) setOptionsQuery(current => ({ ...current, pageNumber: Math.max(1, options.data!.totalPages) }))
  }, [options.data, optionsQuery.pageNumber])

  function selectRestaurant(next: string) {
    if (!isPlatformAdmin(user) && next !== user?.restaurantId) {
      const profile = user?.profiles.find(profile => profile.restaurantId === next && profile.roleId === user.roleId) ||
        user?.profiles.find(profile => profile.restaurantId === next && AdminRoleIds.includes(profile.roleId))
      if (!profile) return
      selectProfile(profile)
    }
    const query = new URLSearchParams(params)
    if (next) query.set('restaurantId', next); else query.delete('restaurantId')
    query.delete('tableId'); query.delete('pageNumber')
    navigate('/admin/orders' + (query.size ? '?' + query : ''))
  }
  return <main className="admin-page workspace-orders-page">
    <header className="workspace-orders-heading"><div><h1>{orderId ? i18n.t('ui.panelOrders.detailTitle', { id: orderId }) : i18n.t('ui.panelOrders.title')}</h1><p>{restaurant ? [restaurant.name, restaurant.branchName].filter(Boolean).join(' · ') : i18n.t('ui.panelOrders.subtitle')}</p></div>
      {allowed ? <RestaurantSelectField label={i18n.t('ui.panelOrders.restaurant')} options={restaurants.map(item => ({ value: item.id, label: [item.name, item.branchName].filter(Boolean).join(' · ') }))} value={restaurantId} onChange={selectRestaurant} emptyOption={singleRestaurant ? null : { value: '', label: i18n.t('ui.panelOrders.chooseRestaurant') }} disabled={options.denied || selected.denied}
        remote={singleRestaurant ? undefined : { search: restaurantSearch, onSearchChange: setRestaurantSearch, searchLabel: i18n.t('ui.pages.customer.restaurant_catalog_page.restoran_axtar_d0fa67'),
          pagination: optionsPagination, pageSize: restaurantOptionsPageSize, paginationLabel: i18n.t('ui.pages.admin.restaurant_management_page.admin_restoran_sehifeleme_450c83'),
          onPageChange: value => setOptionsQuery(current => ({ ...current, pageNumber: value })), loading: options.loading || options.refreshing || restaurantSearch.trim() !== optionsQuery.search,
          loadingLabel: i18n.t('ui.pages.admin.restaurant_management_page.restoranlar_yuklenir_c633c2'), selectedLabel: restaurant ? [restaurant.name, restaurant.branchName].filter(Boolean).join(' · ') : undefined,
          error: options.error, onRetry: () => setRevision(value => value + 1), retryLabel: i18n.t('ui.panelOrders.retry') }} /> : null}
    </header>
    {!allowed ? <Empty denied /> : selected.loading ? <Skeleton /> : selected.error || options.denied ? <Feedback message={selected.error || options.error} retry={selected.denied || options.denied ? undefined : () => setRevision(value => value + 1)} /> :
      !restaurantId ? <div className="workspace-orders-empty"><ReceiptText size={28} /><h2>{i18n.t('ui.panelOrders.chooseRestaurant')}</h2></div> :
        !scopeReady ? <Empty denied /> : orderId !== null ? <WorkspaceOrderDetailView restaurant={restaurant!} orderId={orderId} /> : <WorkspaceOrderList restaurant={restaurant!} />}
  </main>
}

function WorkspaceOrderList({ restaurant }: { restaurant: WorkspaceRestaurant }) {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [sourceRevision, setSourceRevision] = useState(0)
  const [search, setSearch] = useState(params.get('search') || '')
  const language = getCurrentLanguage(), restaurantId = restaurant.id
  const pageNumber = positiveId(params.get('pageNumber')) || 1
  const pageSize = [10, 20, 50].includes(Number(params.get('pageSize'))) ? Number(params.get('pageSize')) : 20
  const group = orderGroups.find(value => value === params.get('statusGroup')) || 'all'
  const from = params.get('from') || '', to = params.get('to') || ''
  const statusId = positiveId(params.get('statusId')) || undefined
  const sourceId = positiveId(params.get('sourceId')) || undefined
  const tableId = positiveId(params.get('tableId')) || undefined
  const committedSearch = params.get('search') || ''
  const orderFilters = { pageSize, from, to, statusId, sourceId, tableId, search: committedSearch, ...(group !== 'all' ? { statusGroup: group as WorkspaceStatusGroup } : {}) }
  const query: WorkspaceOrderQuery = { pageNumber, ...orderFilters }
  const sources = useWorkspaceOrderRead('workspace-sources:' + restaurantId + ':' + language, true, sourceRevision, signal => workspaceOrdersApi.sources(restaurantId, signal))
  const sourceUnavailable = Boolean(sourceId && sources.data && !sources.data.some(source => source.id === sourceId))
  const invalidDate = workspaceDateError(from, to)
  const invalidFilter = Boolean(
    params.get('statusId') && (!statusId || !workspaceOrderStatuses.includes(statusId)) ||
    params.get('sourceId') && (!sourceId || sourceUnavailable) ||
    params.get('tableId') && !tableId ||
    params.get('statusGroup') && !orderGroups.some(value => value === params.get('statusGroup')) ||
    committedSearch.trim().length > 100)
  const valid = !invalidDate && !invalidFilter && !sources.denied && (!sourceId || Boolean(sources.data && !sources.error))
  const queryKey = JSON.stringify([restaurantId, query, language])
  const orders = useWorkspaceOrderRead(queryKey, valid, revision, signal => workspaceOrdersApi.list(restaurantId, query, signal))
  const orderPagination = usePaginationMetadata(
    orders.denied ? null : orders.data,
    JSON.stringify([restaurantId, orderFilters, language]),
    valid && orders.loading,
  )
  const tables = useWorkspaceOrderRead('workspace-tables:' + restaurantId + ':' + language, true, 0, signal => workspaceOrdersApi.tables(restaurantId, signal))
  const refresh = () => setRevision(value => value + 1)
  useOrderInvalidation(restaurantId, null, valid && !orders.denied, orders.loading || orders.refreshing, refresh)
  const update = (patch: Record<string, string | number | null>, resetPage = true) => {
    const next = new URLSearchParams(params)
    if (search.trim()) next.set('search', search.trim()); else next.delete('search')
    if (resetPage) next.delete('pageNumber')
    for (const [key, value] of Object.entries(patch)) if (value === null || value === '') next.delete(key); else next.set(key, String(value))
    setParams(next, { replace: true })
  }
  useEffect(() => { setSearch(committedSearch) }, [committedSearch])
  useEffect(() => {
    if (search.trim() === committedSearch) return
    const timer = window.setTimeout(() => update({ search: search.trim() }), 350)
    return () => window.clearTimeout(timer)
  }, [search, committedSearch, params.toString()])
  useEffect(() => {
    if (orders.data && pageNumber > Math.max(1, orders.data.totalPages)) update({ pageNumber: Math.max(1, orders.data.totalPages) }, false)
  }, [orders.data, pageNumber])
  const reset = () => { setSearch(''); setParams({ restaurantId, pageSize: String(pageSize) }, { replace: true }) }
  const detailUrl = (id: number) => '/admin/orders/' + id + '?' + params
  const activeFilters = Boolean(from || to || statusId || sourceId || tableId || committedSearch || group !== 'all')
  return <section className="workspace-orders-list" aria-label={i18n.t('ui.panelOrders.list')}>
    <div className="workspace-orders-tabs" role="group" aria-label={i18n.t('ui.panelOrders.groups')}>{orderGroups.map(value => <button type="button" key={value} aria-pressed={value === group} onClick={() => update({ statusGroup: value === 'all' ? null : value })}>{i18n.t('ui.panelOrders.group.' + value)}{value === group && orders.data ? <span>{orders.data.totalCount}</span> : null}</button>)}</div>
    <div className="workspace-orders-filters">
      <label className="workspace-orders-search"><span>{i18n.t('ui.panelOrders.search')}</span><div><Search size={16} /><input type="search" maxLength={100} value={search} placeholder={i18n.t('ui.panelOrders.searchPlaceholder')} onChange={event => setSearch(event.target.value)} /></div></label>
      <label><span>{i18n.t('ui.panelOrders.from')}</span><LocalizedDateInput aria-label={i18n.t('ui.panelOrders.from')} value={from} onChange={event => update({ from: event.target.value, ...(!to && event.target.value ? { to: event.target.value } : {}) })} /></label>
      <label><span>{i18n.t('ui.panelOrders.to')}</span><LocalizedDateInput aria-label={i18n.t('ui.panelOrders.to')} value={to} onChange={event => update({ to: event.target.value, ...(!from && event.target.value ? { from: event.target.value } : {}) })} /></label>
      <label><span>{i18n.t('ui.panelOrders.status')}</span><select value={statusId || ''} onChange={event => update({ statusId: event.target.value })}><option value="">{i18n.t('ui.panelOrders.allStatuses')}</option>{workspaceOrderStatuses.map(status => <option key={status} value={status}>{orderKitchenLabel(status, null)}</option>)}</select></label>
      <label><span>{i18n.t('ui.panelOrders.source')}</span><select value={sourceId || ''} disabled={sources.loading || sources.refreshing || Boolean(sources.error) || !sources.data?.length} onChange={event => update({ sourceId: event.target.value })}><option value="">{i18n.t(sources.loading ? 'ui.panelOrders.sourcesLoading' : 'ui.panelOrders.allSources')}</option>{!sources.loading && !sources.error ? sources.data?.map(source => <option key={source.id} value={source.id}>{source.name}</option>) : null}</select></label>
      <label><span>{i18n.t('ui.panelOrders.table')}</span><select value={tableId || ''} disabled={tables.loading || Boolean(tables.error)} onChange={event => update({ tableId: event.target.value })}><option value="">{i18n.t('ui.panelOrders.allTables')}</option>{tables.data?.map(table => <option key={table.id} value={table.id}>{table.name}</option>)}</select></label>
    </div>
    {invalidDate || invalidFilter ? <Feedback message={i18n.t('ui.panelOrders.' + (invalidDate || 'invalidFilters'))} /> : null}
    {sources.error ? <Feedback message={sources.denied ? sources.error : i18n.t('ui.panelOrders.sourcesFailed')} retry={sources.denied ? undefined : () => setSourceRevision(value => value + 1)} /> : null}
    {tables.error ? <StatusMessage tone="warning" autoHideMs={false}>{i18n.t('ui.panelOrders.tablesFailed')}</StatusMessage> : null}
    <div className="workspace-orders-filter-summary"><span aria-live="polite">{orders.data ? i18n.t('ui.panelOrders.found', { count: orders.data.totalCount }) : '—'}</span><span>{i18n.t(from ? 'ui.panelOrders.newestFirst' : 'ui.panelOrders.defaultPeriod')}</span>{activeFilters ? <button type="button" onClick={reset}>{i18n.t('ui.panelOrders.reset')}</button> : null}<Button type="button" variant="secondary" disabled={!valid || orders.loading || orders.denied} title={i18n.t('ui.panelOrders.refresh')} aria-label={i18n.t('ui.panelOrders.refresh')} onClick={refresh}><RefreshCw size={16} className={orders.refreshing ? 'workspace-order-spinning' : undefined} /></Button></div>
    {orders.error ? <Feedback message={orders.error} retry={orders.denied ? undefined : refresh} /> : null}
    {orders.loading || sourceId && sources.loading ? <Skeleton /> : null}
    {!orders.loading && valid && !orders.error && orders.data?.items.length === 0 ? <Empty onReset={reset} /> : null}
    {orders.data && orders.data.items.length > 0 ? <div aria-busy={orders.refreshing} className="workspace-orders-results">
      <table className="workspace-orders-table"><caption className="visually-hidden">{i18n.t('ui.panelOrders.list')}</caption><thead><tr><th>{i18n.t('ui.panelOrders.orderTime')}</th><th>{i18n.t('ui.panelOrders.table')}</th><th>{i18n.t('ui.panelOrders.status')}</th><th className="workspace-orders-waiter">{i18n.t('ui.panelOrders.waiter')}</th><th>{i18n.t('ui.panelOrders.source')}</th><th className="workspace-orders-money">{i18n.t('ui.panelOrders.amount')}</th><th><span className="visually-hidden">{i18n.t('ui.panelOrders.details')}</span></th></tr></thead><tbody>{orders.data.items.map(order => <tr key={order.id}><td><Link to={detailUrl(order.id)}>#{order.id}</Link><small>{formatReservationDateTime(order.openedAt, restaurant.timeZone)}</small></td><td><strong>{order.tableName}</strong><small>{order.tableSessionId ? i18n.t('ui.panelOrders.sessionNumber', { id: order.tableSessionId }) : '—'}</small></td><td><Badge tone={workspaceOrderTone(order.statusId)}>{orderKitchenLabel(order.statusId, order.sentToKitchenAt)}</Badge><RequestMark order={order} /></td><td className="workspace-orders-waiter">{waiterLabel(order)}</td><td>{workspaceSourceLabel(order.sourceId)}</td><td className="workspace-orders-money">{workspaceMoney(order.subtotal)}{order.cancelledQuantity > 0 && order.remainingQuantity > 0 ? <small>{i18n.t('ui.panelOrders.partialCancellation')}</small> : null}</td><td><Link className="workspace-orders-open" to={detailUrl(order.id)} title={i18n.t('ui.panelOrders.openOrder', { id: order.id })} aria-label={i18n.t('ui.panelOrders.openOrder', { id: order.id })}><ArrowRight size={16} /></Link></td></tr>)}</tbody></table>
      <div className="workspace-orders-mobile">{orders.data.items.map(order => <Link to={detailUrl(order.id)} key={order.id} className="workspace-orders-mobile-row"><div><strong>#{order.id}</strong><Badge tone={workspaceOrderTone(order.statusId)}>{orderKitchenLabel(order.statusId, order.sentToKitchenAt)}</Badge></div><small>{formatReservationDateTime(order.openedAt, restaurant.timeZone)}</small><div><span>{order.tableName} · {workspaceSourceLabel(order.sourceId)}</span><strong>{workspaceMoney(order.subtotal)}</strong></div><div><small>{waiterLabel(order)}</small><ArrowRight size={16} /></div><RequestMark order={order} />{order.cancelledQuantity > 0 && order.remainingQuantity > 0 ? <small>{i18n.t('ui.panelOrders.partialCancellation')}</small> : null}</Link>)}</div>
    </div> : null}
    {orderPagination ? <PaginationControls {...orderPagination} ariaLabel={i18n.t('ui.panelOrders.pagination')} busy={orders.loading} pageSize={pageSize} pageSizeOptions={[10, 20, 50]} onPageChange={value => update({ pageNumber: value }, false)} onPageSizeChange={value => update({ pageSize: value })} /> : null}
  </section>
}

function OrderTimeline({ order, timeZone }: { order: WorkspaceOrder; timeZone: string }) {
  const stages = [
    { key: 'created', at: order.openedAt, status: [orderStatusId.created, orderStatusId.pendingWaiterConfirmation, orderStatusId.scheduled] as number[] },
    { key: 'sent', at: order.sentToKitchenAt, status: [] as number[] },
    { key: 'accepted', at: order.acceptedAt, status: [orderStatusId.accepted] as number[] },
    { key: 'preparing', at: order.preparingAt, status: [orderStatusId.preparing] as number[] },
    { key: 'ready', at: order.readyAt, status: [orderStatusId.ready] as number[] },
    { key: 'served', at: order.servedAt, status: [orderStatusId.served, ...(order.servedAt ? [orderStatusId.closed] : [])] as number[] },
    ...(order.cancelledAt || order.statusId === orderStatusId.cancelled ? [{ key: 'cancelled', at: order.cancelledAt, status: [orderStatusId.cancelled] as number[] }] : []),
  ]
  return <section className="workspace-order-timeline"><h2>{i18n.t('ui.panelOrders.timeline')}</h2><ol>{stages.map(stage => <li key={stage.key} className={stage.status.includes(order.statusId) ? 'is-current' : stage.at ? 'is-recorded' : ''}><span aria-hidden="true">{stage.at ? <Check size={11} /> : null}</span><div><strong>{i18n.t('ui.panelOrders.stage.' + stage.key)}</strong>{stage.status.includes(order.statusId) ? <small>{i18n.t('ui.panelOrders.currentStage')}</small> : null}<time>{stage.at ? formatReservationDateTime(stage.at, timeZone) : '—'}</time></div></li>)}</ol></section>
}
function OrderContextSummary({ detail }: { detail: WorkspaceOrderDetail }) {
  const sessionState = workspaceSessionState(detail.session), settlementState = workspaceSettlementState(detail.bill)
  const sessionTone = sessionState === 'cancelled' ? 'danger' : 'neutral'
  const settlementTone = settlementState === 'settled' ? 'success' : ['review', 'pending', 'partial', 'unpaid'].includes(settlementState) ? 'warning' : 'neutral'
  return <div className="workspace-order-context">
    <section className="workspace-order-session-state"><header><h2>{i18n.t('ui.panelOrders.session')}</h2><Badge tone={sessionTone}>{i18n.t('ui.orderDetailState.session.' + sessionState)}</Badge></header>
      {detail.session ? <dl><div><dt>{i18n.t('ui.panelOrders.session')}</dt><dd>#{detail.session.id}</dd></div><div><dt>{i18n.t('ui.orderDetailState.sessionOpenedAt')}</dt><dd>{formatReservationDateTime(detail.session.openedAt, detail.timeZone)}</dd></div><div><dt>{i18n.t('ui.orderDetailState.sessionClosedAt')}</dt><dd>{detail.session.closedAt ? formatReservationDateTime(detail.session.closedAt, detail.timeZone) : '—'}</dd></div></dl> : null}
    </section>
    <section className="workspace-order-settlement-state"><header><h2>{i18n.t('ui.orderDetailState.settlement')}</h2><Badge tone={settlementTone}>{i18n.t('ui.orderDetailState.payment.' + settlementState)}</Badge></header><p>{i18n.t('ui.panelOrders.sessionBillHint')}</p></section>
  </div>
}
function DetailContents({ detail }: { detail: WorkspaceOrderDetail }) {
  const { order, bill } = detail
  return <><OrderContextSummary detail={detail} /><div className="workspace-order-detail-grid"><div>
    <section className="workspace-order-sheet"><dl className="workspace-order-facts"><div><dt>{i18n.t('ui.panelOrders.table')}</dt><dd>{order.tableName}</dd></div><div><dt>{i18n.t('ui.panelOrders.waiter')}</dt><dd>{waiterLabel(order)}</dd></div><div><dt>{i18n.t('ui.panelOrders.source')}</dt><dd>{workspaceSourceLabel(order.sourceId)}</dd></div><div><dt>{i18n.t('ui.panelOrders.session')}</dt><dd>{order.tableSessionId ? '#' + order.tableSessionId : '—'}</dd></div></dl>
      <h2>{i18n.t('ui.panelOrders.products')}</h2><div className="workspace-order-products"><div className="workspace-order-product-head"><span>{i18n.t('ui.panelOrders.product')}</span><span>{i18n.t('ui.panelOrders.original')}</span><span>{i18n.t('ui.panelOrders.cancelled')}</span><span>{i18n.t('ui.panelOrders.remaining')}</span><span>{i18n.t('ui.panelOrders.amount')}</span></div>{detail.items.map(item => <div className="workspace-order-product" key={item.id}><div><strong>{item.name}</strong><small>{workspaceMoney(item.unitPrice)} / {i18n.t('ui.panelOrders.unit')}{item.note ? ' · ' + item.note : ''}</small></div><span data-label={i18n.t('ui.panelOrders.original')}>{item.quantity}</span><span data-label={i18n.t('ui.panelOrders.cancelled')} className={item.cancelledQuantity ? 'is-cancelled' : ''}>{item.cancelledQuantity}</span><span data-label={i18n.t('ui.panelOrders.remaining')}>{item.quantity - item.cancelledQuantity}</span><strong className="workspace-order-product-amount">{workspaceMoney(item.lineTotal)}</strong></div>)}</div>
      <div className="workspace-order-total"><span>{i18n.t('ui.panelOrders.orderSubtotal')}</span><strong>{workspaceMoney(order.subtotal)}</strong></div>
    </section>
    {detail.cancellationRequest ? <section className="workspace-order-cancellation"><h2>{i18n.t('ui.panelOrders.cancellationRequest')}</h2><CancellationRequestInfo request={detail.cancellationRequest} timeZone={detail.timeZone} /></section> : null}
    {detail.note ? <section className="workspace-order-note"><h2>{i18n.t('ui.panelOrders.note')}</h2><p>{detail.note}</p></section> : null}
    {detail.cancellationReason ? <section className="workspace-order-note"><h2>{i18n.t('ui.panelOrders.cancellationReason')}</h2><p>{detail.cancellationReason}</p></section> : null}
    {bill ? <section className="workspace-order-bill"><h2>{i18n.t('ui.panelOrders.sessionBill')}</h2><p>{i18n.t('ui.panelOrders.sessionBillHint')}</p>{bill.requiresReview ? <StatusMessage tone="warning" autoHideMs={false}>{i18n.t('ui.panelOrders.billReview')}</StatusMessage> : null}{bill.hasPendingPayment ? <StatusMessage tone="info" autoHideMs={false}>{i18n.t('ui.panelOrders.pendingPayment')}</StatusMessage> : null}<dl><div><dt>{i18n.t('ui.panelOrders.billTotal')}</dt><dd>{workspaceMoney(bill.totalAmount)}</dd></div><div><dt>{i18n.t('ui.panelOrders.depositCredit')}</dt><dd>{workspaceMoney(bill.depositCreditAmount)}</dd></div><div><dt>{i18n.t('ui.panelOrders.paid')}</dt><dd>{workspaceMoney(bill.paidAmount)}</dd></div><div><dt>{i18n.t('ui.panelOrders.billRemaining')}</dt><dd>{workspaceMoney(bill.remainingAmount)}</dd></div></dl></section> : null}
    </div><aside className="workspace-order-detail-aside"><OrderTimeline order={order} timeZone={detail.timeZone} /><section className="workspace-order-quantities"><h2>{i18n.t('ui.panelOrders.quantitySummary')}</h2><dl><div><dt>{i18n.t('ui.panelOrders.original')}</dt><dd>{order.originalQuantity}</dd></div><div><dt>{i18n.t('ui.panelOrders.cancelled')}</dt><dd>{order.cancelledQuantity}</dd></div><div><dt>{i18n.t('ui.panelOrders.remaining')}</dt><dd>{order.remainingQuantity}</dd></div></dl></section></aside>
  </div>{detail.session?.closedAt ? <ClosedSaleCorrectionEntry restaurantId={order.restaurantId} orderId={order.id} timeZone={detail.timeZone} /> : null}
    <ManagerRefundEntry restaurantId={order.restaurantId} orderId={order.id} /></>
}
function WorkspaceOrderDetailView({ restaurant, orderId }: { restaurant: WorkspaceRestaurant; orderId: number }) {
  const [params] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const key = JSON.stringify([restaurant.id, orderId, getCurrentLanguage()])
  const detail = useWorkspaceOrderRead(key, orderId > 0, revision, signal => workspaceOrdersApi.detail(restaurant.id, orderId, signal))
  useOrderInvalidation(restaurant.id, detail.data?.order.tableSessionId ?? null, orderId > 0 && !detail.denied && !detail.missing, detail.loading || detail.refreshing, () => setRevision(value => value + 1))
  return <div className="workspace-order-detail"><div className="workspace-order-detail-toolbar"><Link to={'/admin/orders?' + params}><ArrowLeft size={17} />{i18n.t('ui.panelOrders.back')}</Link>{detail.data ? <Badge tone={workspaceOrderTone(detail.data.order.statusId)}>{orderKitchenLabel(detail.data.order.statusId, detail.data.order.sentToKitchenAt)}</Badge> : null}<Button type="button" variant="secondary" title={i18n.t('ui.panelOrders.refresh')} aria-label={i18n.t('ui.panelOrders.refresh')} disabled={orderId === 0 || detail.loading || detail.denied} onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} /></Button></div>
    {orderId === 0 ? <Feedback message={i18n.t('ui.panelOrders.notFound')} /> : detail.error ? <Feedback message={detail.error} retry={detail.denied || detail.missing ? undefined : () => setRevision(value => value + 1)} /> : null}
    {detail.loading ? <Skeleton /> : null}{detail.data ? <DetailContents detail={detail.data} /> : null}
  </div>
}
