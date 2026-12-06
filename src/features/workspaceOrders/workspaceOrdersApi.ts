import { endpoints } from '../../shared/api/endpoints'
import { httpClient } from '../../shared/api/httpClient'
import type { OrderCancellationRequestResponse } from '../../shared/api/ecafeApi'
import type { PaginatedResponse } from '../../shared/api/responseUtils'
import { i18n } from '../../shared/i18n/i18n'
import { orderStatusId } from '../../shared/lib/orderStatus'

export type WorkspaceStatusGroup = 'active' | 'completed' | 'cancelled'
export type WorkspaceOrderQuery = {
  pageNumber?: number; pageSize?: number; from?: string; to?: string
  statusId?: number; statusGroup?: WorkspaceStatusGroup; sourceId?: number; tableId?: number; search?: string
}
export type WorkspaceRestaurant = { id: string; name: string; branchName: string; timeZone: string }
export type WorkspaceRestaurantQuery = { pageNumber?: number; pageSize?: number; search?: string; restaurantId?: number }
export type WorkspaceTable = { id: number; name: string }
export type WorkspaceOrderSource = { id: number; code: string; name: string }
export type WorkspaceOrder = {
  id: number; restaurantId: number; tableId: number; tableName: string
  tableSessionId: number | null; reservationId: number | null; waiterUserId: number | null
  sourceId: number; statusId: number; openedAt: string; sentToKitchenAt: string | null
  acceptedAt: string | null; preparingAt: string | null; readyAt: string | null
  servedAt: string | null; closedAt: string | null; cancelledAt: string | null
  originalQuantity: number; cancelledQuantity: number; remainingQuantity: number; subtotal: number
  cancellationRequestStatusId: number | null
}
export type WorkspaceOrderLine = { id: number; itemId: number; name: string; quantity: number; cancelledQuantity: number; unitPrice: number; lineTotal: number; note: string | null }
export type WorkspaceOrderSession = { id: number; statusId: number; openedAt: string; closedAt: string | null }
export type WorkspaceOrderDetail = {
  order: WorkspaceOrder; items: WorkspaceOrderLine[]; note: string | null; cancellationReason: string | null
  cancellationRequest: OrderCancellationRequestResponse | null
  bill: { totalAmount: number | null; depositCreditAmount: number | null; paidAmount: number | null; remainingAmount: number | null; hasPendingPayment: boolean; requiresReview: boolean } | null
  session?: WorkspaceOrderSession | null
  timeZone: string
}
const invalid = (): never => { throw new Error(i18n.t('ui.panelOrders.invalidResponse')) }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
const id = (value: unknown): number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : invalid()
const count = (value: unknown): number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : invalid()
const text = (value: unknown): string => typeof value === 'string' ? value : invalid()
const nullableText = (value: unknown) => value == null ? null : text(value)
const nullableId = (value: unknown) => value == null ? null : id(value)
const money = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : invalid()
const flag = (value: unknown): boolean => typeof value === 'boolean' ? value : invalid()
const date = (value: unknown): string => typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value)) ? value : invalid()
const nullableDate = (value: unknown) => value == null ? null : date(value)
const timeZone = (value: unknown): string => { const zone = text(value); try { new Intl.DateTimeFormat('en', { timeZone: zone }); return zone } catch { return invalid() } }
const statusIds: readonly number[] = Object.values(orderStatusId)
const groupIds: readonly string[] = ['active', 'completed', 'cancelled']
const localDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value

export function workspaceDateError(from = '', to = ''): 'pairedDates' | 'invalidDates' | 'dateRange' | null {
  if (Boolean(from) !== Boolean(to)) return 'pairedDates'
  if (!from && !to) return null
  if (!localDay(from) || !localDay(to)) return 'invalidDates'
  const days = (Date.parse(to) - Date.parse(from)) / 86400000
  return days < 0 || days >= 92 || to === '9999-12-31' ? 'dateRange' : null
}
export function workspaceOrderQuery(query: WorkspaceOrderQuery = {}) {
  const pageNumber = Number.isSafeInteger(query.pageNumber) && query.pageNumber! > 0 ? Math.min(query.pageNumber!, 2147483647) : 1
  const pageSize = Number.isSafeInteger(query.pageSize) && query.pageSize! > 0 ? Math.min(query.pageSize!, 50) : 20
  const search = query.search?.trim() || ''
  if (workspaceDateError(query.from, query.to) || search.length > 100 ||
    query.statusId !== undefined && !statusIds.includes(query.statusId) ||
    query.statusGroup !== undefined && !groupIds.includes(query.statusGroup) ||
    query.sourceId !== undefined && (!Number.isSafeInteger(query.sourceId) || query.sourceId <= 0 || query.sourceId > 2147483647) ||
    query.tableId !== undefined && (!Number.isSafeInteger(query.tableId) || query.tableId <= 0)) throw new Error(i18n.t('ui.panelOrders.invalidFilters'))
  const params = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) })
  if (query.from && query.to) { params.set('from', query.from); params.set('to', query.to) }
  for (const key of ['statusId', 'statusGroup', 'sourceId', 'tableId'] as const) if (query[key] !== undefined) params.set(key, String(query[key]))
  if (search) params.set('search', search)
  return { pageNumber, pageSize, params }
}
export function parseWorkspaceOrder(value: unknown, restaurantId: string): WorkspaceOrder {
  const row = record(value)
  const originalQuantity = count(row.originalQuantity), cancelledQuantity = count(row.cancelledQuantity), remainingQuantity = count(row.remainingQuantity)
  if (id(row.restaurantId) !== Number(restaurantId) || cancelledQuantity > originalQuantity || remainingQuantity !== originalQuantity - cancelledQuantity ||
    !statusIds.includes(id(row.statusId)) || ![1, 2, 3, 4].includes(id(row.sourceId))) return invalid()
  return { id: id(row.id), restaurantId: id(row.restaurantId), tableId: id(row.tableId), tableName: text(row.tableName),
    tableSessionId: nullableId(row.tableSessionId), reservationId: nullableId(row.reservationId), waiterUserId: nullableId(row.waiterUserId),
    sourceId: id(row.sourceId), statusId: id(row.statusId), openedAt: date(row.openedAt), sentToKitchenAt: nullableDate(row.sentToKitchenAt),
    acceptedAt: nullableDate(row.acceptedAt), preparingAt: nullableDate(row.preparingAt), readyAt: nullableDate(row.readyAt),
    servedAt: nullableDate(row.servedAt), closedAt: nullableDate(row.closedAt), cancelledAt: nullableDate(row.cancelledAt),
    originalQuantity, cancelledQuantity, remainingQuantity, subtotal: money(row.subtotal), cancellationRequestStatusId: nullableId(row.cancellationRequestStatusId) }
}
function parseCancellation(value: unknown): OrderCancellationRequestResponse | null {
  if (value == null) return null
  const row = record(value), status = id(row.statusId)
  if (status > 5) return invalid()
  const items = row.items == null ? null : Array.isArray(row.items) ? row.items.map(value => {
    const line = record(value); return { orderItemId: id(line.orderItemId), quantity: id(line.quantity), name: text(line.name) }
  }) : invalid()
  if (items && new Set(items.map(line => line.orderItemId)).size !== items.length) return invalid()
  const mode = row.stockReturnMode == null ? null : row.stockReturnMode
  if (mode !== null && mode !== 1 && mode !== 2 && mode !== 3) return invalid()
  return { id: id(row.id), statusId: status, reason: text(row.reason), requestedAt: date(row.requestedAt),
    forwardedAt: nullableDate(row.forwardedAt), resolvedAt: nullableDate(row.resolvedAt), decisionReason: nullableText(row.decisionReason),
    ingredientsUnused: row.ingredientsUnused == null ? null : flag(row.ingredientsUnused), stockReturnMode: mode,
    stockReturnedAt: nullableDate(row.stockReturnedAt), items }
}
export function parseWorkspaceOrderDetail(value: unknown, restaurantId: string, orderId: number): WorkspaceOrderDetail {
  const row = record(value), order = parseWorkspaceOrder(row.order, restaurantId)
  if (order.id !== orderId || !Array.isArray(row.items)) return invalid()
  const items = row.items.map(value => {
    const line = record(value), quantity = id(line.quantity), cancelledQuantity = count(line.cancelledQuantity)
    if (cancelledQuantity > quantity) return invalid()
    return { id: id(line.id), itemId: id(line.itemId), name: text(line.name), quantity, cancelledQuantity,
      unitPrice: money(line.unitPrice), lineTotal: money(line.lineTotal), note: nullableText(line.note) }
  })
  if (new Set(items.map(line => line.id)).size !== items.length || items.reduce((sum, line) => sum + line.quantity, 0) !== order.originalQuantity ||
    items.reduce((sum, line) => sum + line.cancelledQuantity, 0) !== order.cancelledQuantity ||
    Math.abs(items.reduce((sum, line) => sum + line.lineTotal, 0) - order.subtotal) > 0.005) return invalid()
  let bill: WorkspaceOrderDetail['bill'] = null
  if (row.bill != null) {
    const source = record(row.bill), amount = (value: unknown) => value == null ? null : money(value)
    bill = { totalAmount: amount(source.totalAmount), depositCreditAmount: amount(source.depositCreditAmount),
      paidAmount: amount(source.paidAmount), remainingAmount: amount(source.remainingAmount), hasPendingPayment: flag(source.hasPendingPayment), requiresReview: flag(source.requiresReview) }
  }
  let session: WorkspaceOrderDetail['session']
  if (row.session === null) {
    if (order.tableSessionId !== null) return invalid()
    session = null
  } else if (row.session !== undefined) {
    const source = record(row.session), sessionId = id(source.id), statusId = id(source.statusId)
    if (sessionId !== order.tableSessionId || ![7001, 7002, 7003].includes(statusId)) return invalid()
    session = { id: sessionId, statusId, openedAt: date(source.openedAt), closedAt: nullableDate(source.closedAt) }
  }
  return { order, items, note: nullableText(row.note), cancellationReason: nullableText(row.cancellationReason), cancellationRequest: parseCancellation(row.cancellationRequest), bill, ...(session === undefined ? {} : { session }), timeZone: timeZone(row.timeZone) }
}
function pathId(value: string) { if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0 || Number(value) > 2147483647) invalid(); return value }
export const workspaceOrdersApi = {
  sources: async (restaurantId: string, signal?: AbortSignal): Promise<WorkspaceOrderSource[]> => {
    const result = await httpClient<unknown>(endpoints.workspaceOrders.sources(pathId(restaurantId)), { signal, cache: 'no-store' })
    if (!Array.isArray(result.data)) return invalid()
    const sources = result.data.map(value => {
      const row = record(value), code = text(row.code), name = text(row.name)
      if (!code.trim() || !name.trim()) return invalid()
      return { id: id(row.id), code, name }
    })
    if (new Set(sources.map(source => source.id)).size !== sources.length || new Set(sources.map(source => source.code)).size !== sources.length) return invalid()
    return sources
  },
  list: async (restaurantId: string, query: WorkspaceOrderQuery = {}, signal?: AbortSignal): Promise<PaginatedResponse<WorkspaceOrder>> => {
    const { params, pageNumber, pageSize } = workspaceOrderQuery(query)
    const result = await httpClient<unknown>(endpoints.workspaceOrders.list(pathId(restaurantId)) + '?' + params, { signal, cache: 'no-store' })
    const page = record(result.data)
    if (!Array.isArray(page.items) || count(page.totalCount) < 0 || count(page.totalPages) !== Math.ceil(count(page.totalCount) / pageSize) ||
      id(page.pageIndex) !== pageNumber || page.items.length > pageSize || flag(page.hasPreviousPage) !== (pageNumber > 1) || flag(page.hasNextPage) !== (pageNumber < count(page.totalPages))) return invalid()
    const items = page.items.map(value => parseWorkspaceOrder(value, restaurantId))
    if (new Set(items.map(row => row.id)).size !== items.length) return invalid()
    return { items, pageIndex: pageNumber, totalPages: count(page.totalPages), totalCount: count(page.totalCount), hasPreviousPage: flag(page.hasPreviousPage), hasNextPage: flag(page.hasNextPage) }
  },
  detail: async (restaurantId: string, orderId: number, signal?: AbortSignal) => {
    id(orderId)
    const result = await httpClient<unknown>(endpoints.workspaceOrders.detail(pathId(restaurantId), orderId), { signal, cache: 'no-store' })
    return parseWorkspaceOrderDetail(result.data, restaurantId, orderId)
  },
  restaurants: async (query: WorkspaceRestaurantQuery = {}, signal?: AbortSignal): Promise<PaginatedResponse<WorkspaceRestaurant>> => {
    const pageNumber = Number.isSafeInteger(query.pageNumber) && query.pageNumber! > 0 ? Math.min(query.pageNumber!, 2147483647) : 1
    const pageSize = Number.isSafeInteger(query.pageSize) && query.pageSize! > 0 ? Math.min(query.pageSize!, 100) : 20
    const params = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) })
    if (query.search?.trim()) { if (query.search.trim().length > 100) return invalid(); params.set('search', query.search.trim()) }
    if (query.restaurantId !== undefined) params.set('restaurantId', String(id(query.restaurantId)))
    const result = await httpClient<unknown>(endpoints.workspaceOrders.restaurants + '?' + params, { signal, cache: 'no-store' })
    const page = record(result.data)
    if (!Array.isArray(page.items) || id(page.pageIndex) !== pageNumber || page.items.length > pageSize ||
      count(page.totalPages) !== Math.ceil(count(page.totalCount) / pageSize) || flag(page.hasPreviousPage) !== (pageNumber > 1) ||
      flag(page.hasNextPage) !== (pageNumber < count(page.totalPages))) return invalid()
    const items = page.items.map(value => {
      const row = record(value)
      return { id: String(id(typeof row.id === 'string' && /^\d+$/.test(row.id) ? Number(row.id) : row.id)), name: text(row.name),
        branchName: row.branchName == null ? '' : text(row.branchName), timeZone: timeZone(row.timeZone) }
    })
    if (new Set(items.map(item => item.id)).size !== items.length || query.restaurantId !== undefined && items.some(item => Number(item.id) !== query.restaurantId)) return invalid()
    return { items, pageIndex: pageNumber, totalPages: count(page.totalPages), totalCount: count(page.totalCount), hasPreviousPage: flag(page.hasPreviousPage), hasNextPage: flag(page.hasNextPage) }
  },
  tables: async (restaurantId: string, signal?: AbortSignal): Promise<WorkspaceTable[]> => {
    const result = await httpClient<unknown>(endpoints.tables.list(pathId(restaurantId)), { signal, cache: 'no-store' })
    const rows = Array.isArray(result.data) ? result.data : record(result.data).items
    if (!Array.isArray(rows)) return invalid()
    return rows.map(value => { const row = record(value); return { id: id(row.id), name: typeof row.name === 'string' && row.name.trim() ? row.name : i18n.t('ui.panelOrders.tableNumber', { number: id(row.tableNo) }) } })
  },
}
