import type { CancelOrderItemsRequest, OrderCancellationRequestResponse } from '../../shared/api/ecafeApi'

export type CancellationLine = { id: number; name: string; quantity: number; cancelledQuantity?: number }
export type ItemCancellationOrder = {
  id: number; restaurantId: number; tableSessionId: number | null; statusId: number
  canCancel: boolean; canRequestCancellation: boolean
  cancellationRequest: OrderCancellationRequestResponse | null
  items: CancellationLine[]
}
export type ItemCancellationIntent = {
  orderId: number; restaurantId: number; tableSessionId: number
  body: CancelOrderItemsRequest
  baseline: { id: number; quantity: number; cancelledQuantity: number }[]
}

export function remainingOrderQuantity(line: { quantity: number; cancelledQuantity?: number }) {
  const cancelled = line.cancelledQuantity ?? 0
  return Number.isSafeInteger(line.quantity) && line.quantity > 0 && Number.isSafeInteger(cancelled) && cancelled >= 0 && cancelled <= line.quantity
    ? line.quantity - cancelled : 0
}

export function buildItemCancellation(order: ItemCancellationOrder, reason: string, items: CancelOrderItemsRequest['items'], requestId: string): ItemCancellationIntent | null {
  reason = reason.trim()
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestId) || reason !== '' && reason.length < 3 || reason.length > 500 ||
    ![order.id, order.restaurantId, order.tableSessionId].every(id => Number.isSafeInteger(id) && id! > 0) || items.length < 1 || items.length > 100 ||
    new Set(items.map(item => item.orderItemId)).size !== items.length || new Set(order.items.map(item => item.id)).size !== order.items.length) return null
  const sorted = items.map(item => ({ orderItemId: item.orderItemId, quantity: item.quantity })).sort((a, b) => a.orderItemId - b.orderItemId)
  const baseline = []
  for (const item of sorted) {
    const line = order.items.find(line => line.id === item.orderItemId)
    if (!line || !Number.isSafeInteger(item.orderItemId) || item.orderItemId <= 0 || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > remainingOrderQuantity(line)) return null
    baseline.push({ id: line.id, quantity: line.quantity, cancelledQuantity: line.cancelledQuantity ?? 0 })
  }
  return { orderId: order.id, restaurantId: order.restaurantId, tableSessionId: order.tableSessionId!, body: { requestId, reason, items: sorted }, baseline }
}

// Only the exact POST response is a receipt. A later GET cannot prove which actor changed quantities.
export function itemCancellationOutcome(order: ItemCancellationOrder, intent: ItemCancellationIntent): 'cancelled' | 'requested' | 'resolved' | null {
  if (order.id !== intent.orderId || order.restaurantId !== intent.restaurantId || order.tableSessionId !== intent.tableSessionId) return null
  const request = order.cancellationRequest
  if (request?.items?.length === intent.body.items.length && request.reason === intent.body.reason && intent.body.items.every(item =>
    request.items!.some(line => line.orderItemId === item.orderItemId && line.quantity === item.quantity))) {
    return request.statusId === 1 || request.statusId === 2 ? 'requested' : request.statusId === 3 ? 'cancelled' : 'resolved'
  }
  return intent.body.items.every(item => {
    const line = order.items.find(line => line.id === item.orderItemId)
    const baseline = intent.baseline.find(line => line.id === item.orderItemId)!
    return line && line.quantity === baseline.quantity && Number.isSafeInteger(line.cancelledQuantity) &&
      line.cancelledQuantity! >= baseline.cancelledQuantity + item.quantity && line.cancelledQuantity! <= line.quantity
  }) ? 'cancelled' : null
}

export function readItemCancellationIntent(key: string): ItemCancellationIntent | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as ItemCancellationIntent | null
    if (!value || !Array.isArray(value.baseline) || !Array.isArray(value.body?.items)) return null
    const order = { id: value.orderId, restaurantId: value.restaurantId, tableSessionId: value.tableSessionId,
      items: value.baseline.map(line => ({ ...line, name: '' })) } as ItemCancellationOrder
    if (![order.id, order.restaurantId, order.tableSessionId].every(id => Number.isSafeInteger(id) && id! > 0)) return null
    const checked = buildItemCancellation(order, value.body.reason, value.body.items, value.body.requestId)
    return checked
  } catch { return null }
}
