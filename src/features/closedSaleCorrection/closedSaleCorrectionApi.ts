import { httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import type { ClosedSaleCorrectionContext } from './types/ClosedSaleCorrectionContext'
import type { ClosedSaleCorrectionReceipt } from './types/ClosedSaleCorrectionReceipt'
import type { ClosedSaleCorrectionRequest } from './types/ClosedSaleCorrectionRequest'

function invalid(): never { throw Error('Invalid closed sale correction') }
const id = (value: number) => Number.isSafeInteger(value) && value > 0 && value <= 2147483647
export const CLOSED_SALE_CORRECTION_REASON_LIMIT = 500 // ClosedSaleCorrectionPolicy.MaximumReasonLength
export const closedSaleCorrectionKinds = ['wrong-sale', 'duplicate-sale'] as const

export function isClosedSaleCorrectionKind(value: string): value is ClosedSaleCorrectionRequest['kind'] {
  return closedSaleCorrectionKinds.some(kind => kind === value)
}

export function isClosedSaleCorrectionReason(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 &&
    value.length <= CLOSED_SALE_CORRECTION_REASON_LIMIT && !/\p{Cc}/u.test(value)
}

export function parseCorrectionRequest(value: ClosedSaleCorrectionRequest): ClosedSaleCorrectionRequest {
  if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.requestId) ||
    value.requestId === '00000000-0000-0000-0000-000000000000' || !id(value.orderItemId) ||
    !id(value.quantity) || !id(value.expectedRemainingQuantity) || value.quantity > value.expectedRemainingQuantity ||
    !isClosedSaleCorrectionKind(value.kind) || !isClosedSaleCorrectionReason(value.reason)) invalid()
  const { requestId, orderItemId, quantity, expectedRemainingQuantity, kind, reason } = value
  return { requestId, orderItemId, quantity, expectedRemainingQuantity, kind, reason }
}

export function parseCorrectionContext(value: ClosedSaleCorrectionContext, restaurantId: number, orderId: number) {
  if (!value || value.restaurantId !== restaurantId || value.orderId !== orderId ||
    value.tableSessionId !== null && !id(value.tableSessionId) || typeof value.canRecord !== 'boolean' ||
    value.canRecord && value.tableSessionId === null || !Array.isArray(value.lines) ||
    value.lines.some(line => !line || !id(line.orderItemId) || typeof line.product !== 'string' || !id(line.remainingQuantity) ||
      !Number.isFinite(line.originalUnitPrice) || line.originalUnitPrice <= 0 || !Number.isFinite(line.historicalCommissionRate) ||
      line.historicalCommissionRate < 0 || line.historicalCommissionRate > 100) ||
    new Set(value.lines.map(line => line.orderItemId)).size !== value.lines.length) invalid()
  return value
}

export function parseCorrectionReceipt(value: ClosedSaleCorrectionReceipt, restaurantId: number, orderId: number, request: ClosedSaleCorrectionRequest) {
  if (!value || value.restaurantId !== restaurantId || value.orderId !== orderId || !id(value.id) ||
    !id(value.tableSessionId) || !id(value.salesWaiterId) || value.requestId !== request.requestId ||
    value.orderItemId !== request.orderItemId || value.quantity !== request.quantity ||
    value.remainingQuantity !== request.expectedRemainingQuantity - request.quantity || value.kind !== request.kind || value.reason !== request.reason ||
    !Number.isFinite(value.salesAdjustment) || value.salesAdjustment >= 0 ||
    !Number.isFinite(value.commissionAdjustment) || value.commissionAdjustment > 0 ||
    typeof value.recordedAtUtc !== 'string' || !Number.isFinite(Date.parse(value.recordedAtUtc))) invalid()
  return value
}

export function correctionCanRetry(context: ClosedSaleCorrectionContext, request: ClosedSaleCorrectionRequest) {
  return context.canRecord && context.lines.some(line => line.orderItemId === request.orderItemId && line.remainingQuantity === request.expectedRemainingQuantity)
}

const correction = endpoints.closedSaleCorrections
const requestOptions = { cache: 'no-store', skipAuthRefresh: true, sessionEffects: 'none' } as const
export const closedSaleCorrectionApi = {
  async context(restaurantId: number, orderId: number, signal?: AbortSignal) {
    const { data } = await httpClient<ClosedSaleCorrectionContext>(correction.context(restaurantId, orderId), { ...requestOptions, signal })
    return parseCorrectionContext(data, restaurantId, orderId)
  },
  async record(restaurantId: number, orderId: number, request: ClosedSaleCorrectionRequest) {
    const { data } = await httpClient<ClosedSaleCorrectionReceipt>(correction.context(restaurantId, orderId), {
      ...requestOptions, method: 'POST', body: JSON.stringify(request),
    })
    return parseCorrectionReceipt(data, restaurantId, orderId, request)
  },
  async byRequest(restaurantId: number, orderId: number, request: ClosedSaleCorrectionRequest) {
    const { data } = await httpClient<ClosedSaleCorrectionReceipt>(correction.byRequest(restaurantId, orderId, request.requestId), requestOptions)
    return parseCorrectionReceipt(data, restaurantId, orderId, request)
  },
}
