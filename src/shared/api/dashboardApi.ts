import { endpoints } from './endpoints'
import { realOnlyFilteredReportKinds, reportFinanceFilterMode } from '../../features/paymentsReports/reportKinds'
import { fetchProtectedBlob, httpClient } from './httpClient'
import type { DashboardFinanceFilters } from './types/DashboardFinanceFilters'
import type { DashboardFinanceFilterOptions } from './types/DashboardFinanceFilterOptions'
import type { DashboardReportMonth } from './types/DashboardReportMonth'
import type { DashboardProductRanks } from './types/DashboardProductRanks'
import { parseFinanceReportResponse } from '../../features/paymentsReports/parseFinanceReportResponse'
import type { DashboardReportDrilldown } from './types/DashboardReportDrilldown'
import type { DashboardReportWindow } from './types/DashboardReportWindow'

export type DashboardView = 'platform' | 'owner' | 'manager'
export type DashboardPeriod = 'today' | 'week' | 'month' | 'custom' | 'quarter' | 'year'
export type DashboardPaymentMode = 'real' | 'test'
export type DashboardReportKind = 'orders' | 'reservations' | 'payments' | 'products' | 'kitchen' | 'cancellations' | 'reservation-outcomes' | 'tables' | 'settlements' | 'branches' | 'stock' | 'sales' | 'purchases' | 'production' | 'product-sales' | 'account-sales' | 'product-profit' | 'waiter-sales' | 'waiter-commission' | 'sales-corrections'
export type DashboardPaymentEvent = 'all' | 'receipt' | 'refund'

export type DashboardQuery = {
  view: DashboardView
  restaurantId?: number
  period: DashboardPeriod
  from?: string
  to?: string
  paymentMode: DashboardPaymentMode
  pageIndex: number
}

export type DashboardResponse = {
  view: DashboardView
  generatedAtUtc: string
  from: string
  to: string
  timeZone: string
  paymentMode: DashboardPaymentMode
  restaurants: Array<{ id: number; name: string; branchName: string | null; timeZone: string; reportDayStartHour?: number; reportDayVersion?: string }>
  hasMoreRestaurants: boolean
  metrics: Array<{ key: string; value: number; unit: string; previousValue: number | null; changePercent: number | null }>
  financials: null | {
    collectedAmount: number
    refundedAmount: number
    netCollectedAmount: number
    depositCollectedAmount: number
    sessionCollectedAmount: number
  }
  chart: {
    key: string
    unit: string
    granularity: 'hour' | 'day'
    points: Array<{ bucketStartUtc: string; value: number }>
  }
  alerts: Array<{ key: string; count: number; tone: 'warning' | 'danger'; restaurantId: number | null }>
  branchRows: Array<{
    restaurantId: number
    name: string
    branchName: string | null
    isActive: boolean
    reservationCount: number
    orderCount: number
    orderAmount: number
    collectedAmount: number
    refundedAmount: number
    contractId: number | null
    contractStatusId: number | null
    contractEndsAt: string | null
  }>
  sessionRows: Array<{
    sessionId: number
    restaurantId: number
    tableId: number
    tableName: string
    waiterName: string | null
    reservationId: number | null
    guestCount: number | null
    openedAt: string
    orderAmount: number
    remainingAmount: number
    preparingCount: number
    readyCount: number
    hasPendingPayment: boolean
    requiresReview: boolean
  }>
  pageIndex: number
  pageSize: number
  totalRows: number
}

export type DashboardReportQuery = DashboardQuery & DashboardFinanceFilters & DashboardReportDrilldown & {
  kind: DashboardReportKind
  statusId?: number
  paymentEvent?: DashboardPaymentEvent
  dayStartHour?: number
  productView?: 'sales' | 'never-sold'
  window?: DashboardReportWindow
}

export type DashboardReportDetail = {
  columns: Array<{ key: string; format: 'text' | 'number' | 'currency' | 'minutes' | 'percent' | 'datetime' | 'code' }>
  rows: Array<{ id: string; cells: Array<{ text: string | null; number: number | null; utc: string | null }> }>
}

export type DashboardReportResponse = {
  productView?: 'sales' | 'never-sold' | null
  productRanks?: DashboardProductRanks | null
  months?: DashboardReportMonth[] | null
  effectiveWindow?: DashboardReportWindow | null
  filterOptions?: DashboardFinanceFilterOptions | null
  kind: DashboardReportKind
  dayStartHour: number
  detail: DashboardReportDetail | null
  generatedAtUtc: string
  timeZone: string
  from: string
  to: string
  paymentMode: DashboardPaymentMode
  metrics: DashboardResponse['metrics']
  orders: Array<{
    id: number; restaurantId: number; restaurantName: string; tableName: string; tableSessionId: number | null
    sourceId: number; statusId: number; openedAtUtc: string; sentToKitchenAtUtc: string | null
    servedAtUtc: string | null; itemQuantity: number; itemSubtotal: number; confirmedAmount: number
  }>
  reservations: Array<{
    id: number; restaurantId: number; restaurantName: string; tableName: string; statusId: number
    reservedAtUtc: string; peopleCount: number; depositAmount: number; arrivedAtUtc: string | null; seatedAtUtc: string | null
  }>
  payments: Array<{
    id: number; event: 'receipt' | 'refund'; restaurantId: number; restaurantName: string
    occurredAtUtc: string; amount: number; purpose: 'deposit' | 'session' | 'order' | 'other'
    reservationId: number | null; tableSessionId: number | null; statusId: number; isTest: boolean
    paymentMethodId?: number | null; recordedByUserId?: number | null; salesWaiterUserIds?: number[] | null
  }>
  pageIndex: number
  pageSize: number
  totalRows: number
}

function reportParams(query: DashboardReportQuery) {
  const params = new URLSearchParams({
    kind: query.kind,
    period: query.period,
    paymentMode: realOnlyFilteredReportKinds.includes(query.kind) ? 'real' : query.paymentMode,
    pageIndex: String(query.pageIndex),
  })
  if (query.dayStartHour !== undefined) params.set('dayStartHour', String(query.dayStartHour))
  if (query.restaurantId) params.set('restaurantId', String(query.restaurantId))
  if (query.window) {
    params.set('windowStartUtc', query.window.startUtc)
    params.set('windowEndUtc', query.window.endUtc)
  }
  if (['custom', 'quarter', 'year'].includes(query.period) && query.from && query.to) {
    params.set('from', query.from)
    params.set('to', query.to)
  }
  if (query.kind === 'payments') params.set('paymentEvent', query.paymentEvent ?? 'all')
  else if (query.statusId) params.set('statusId', String(query.statusId))
  const filterMode = reportFinanceFilterMode(query.kind)
  if (filterMode !== 'none' && query.salesWaiterId !== undefined) params.set('salesWaiterId', String(query.salesWaiterId))
  if (filterMode === 'receipts') {
    for (const key of ['paymentMethodId', 'paymentRecorderId'] as const) if (query[key] !== undefined) params.set(key, String(query[key]))
  }
  if (query.kind === 'product-sales') params.set('productView', query.productView ?? 'sales')
  if (['sales', 'account-sales', 'product-profit', 'waiter-sales'].includes(query.kind)) {
    for (const key of ['dataRestaurantId', 'tableSessionId', 'orderId', 'itemId'] as const) if (query[key] !== undefined) params.set(key, String(query[key]))
  }
  if (query.kind === 'sales-corrections') {
    for (const key of ['dataRestaurantId', 'tableSessionId', 'orderId'] as const) if (query[key] !== undefined) params.set(key, String(query[key]))
  }
  return params
}

export async function getDashboard(query: DashboardQuery, signal: AbortSignal): Promise<DashboardResponse> {
  const params = new URLSearchParams({
    period: query.period,
    paymentMode: query.paymentMode,
    pageIndex: String(query.pageIndex),
  })
  if (query.restaurantId) params.set('restaurantId', String(query.restaurantId))
  if (query.period === 'custom' && query.from && query.to) {
    params.set('from', query.from)
    params.set('to', query.to)
  }

  const response = await httpClient<DashboardResponse>(`${endpoints.dashboard[query.view]}?${params}`, { signal })
  return response.data
}

export async function getDashboardReport(query: DashboardReportQuery, signal: AbortSignal): Promise<DashboardReportResponse> {
  const response = await httpClient<DashboardReportResponse>(`${endpoints.dashboardReports[query.view]}?${reportParams(query)}`, { signal })
  return parseFinanceReportResponse(response.data, query)
}

export function exportDashboardReport(query: DashboardReportQuery, signal: AbortSignal): Promise<Blob> {
  return fetchProtectedBlob(`${endpoints.dashboardReportExports[query.view]}?${reportParams(query)}`, { signal })
}
