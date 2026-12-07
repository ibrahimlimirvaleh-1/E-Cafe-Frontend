import { httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import type { ManagerRefundStatus } from './managerRefundView'
import {
  parseManagerRefundContext,
  parseManagerRefundOperation,
  parseManagerRefundQuote,
  requireRefundEntityId as id,
  requireRefundRequestId as requestId,
  invalidRefundResponse as fail,
  type RefundItems,
  type CreateManagerRefund,
} from './managerRefundContracts'

export * from './managerRefundContracts'

function base(restaurantId: number, orderId: number) {
  return endpoints.managerOrderRefunds.base(id(restaurantId), id(orderId))
}
const readOptions = (signal?: AbortSignal) => ({
  signal,
  cache: 'no-store' as const,
  sessionEffects: 'none' as const,
})
const mutationOptions = (body: unknown, signal?: AbortSignal) => ({
  ...readOptions(signal),
  method: 'POST',
  skipAuthRefresh: true,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})
async function refundRequest(path: string, options: Parameters<typeof httpClient>[1]) {
  options?.signal?.throwIfAborted()
  try {
    const response = await httpClient<unknown>(path, options)
    options?.signal?.throwIfAborted()
    return response
  } catch (caught) {
    options?.signal?.throwIfAborted()
    throw caught
  }
}
export const managerRefundApi = {
  context: async (restaurantId: number, orderId: number, signal?: AbortSignal) =>
    parseManagerRefundContext(
      (await refundRequest(base(restaurantId, orderId), readOptions(signal))).data,
      restaurantId,
      orderId,
    ),
  quote: async (
    restaurantId: number,
    orderId: number,
    paymentId: number,
    items: RefundItems,
    signal?: AbortSignal,
  ) =>
    parseManagerRefundQuote(
      (
        await refundRequest(
          base(restaurantId, orderId) + '/quote',
          mutationOptions({ sourcePaymentId: id(paymentId), items }, signal),
        )
      ).data,
      orderId,
      paymentId,
      items,
    ),
  create: async (restaurantId: number, orderId: number, body: CreateManagerRefund, signal?: AbortSignal) =>
    parseManagerRefundOperation(
      (await refundRequest(base(restaurantId, orderId), mutationOptions(body, signal))).data,
      restaurantId,
      orderId,
    ),
  get: async (restaurantId: number, orderId: number, refundId: number, signal?: AbortSignal) => {
    const operation = parseManagerRefundOperation(
      (await refundRequest(base(restaurantId, orderId) + '/' + id(refundId), readOptions(signal))).data,
      restaurantId,
      orderId,
    )
    return operation.id === refundId ? operation : fail()
  },
  byRequest: async (restaurantId: number, orderId: number, value: string, signal?: AbortSignal) => {
    const operation = parseManagerRefundOperation(
      (
        await refundRequest(
          base(restaurantId, orderId) + '/by-request/' + requestId(value),
          readOptions(signal),
        )
      ).data,
      restaurantId,
      orderId,
    )
    return operation.requestId === value ? operation : fail()
  },
  refresh: async (restaurantId: number, orderId: number, refundId: number, signal?: AbortSignal) => {
    const operation = parseManagerRefundOperation(
      (
        await refundRequest(
          base(restaurantId, orderId) + '/' + id(refundId) + '/refresh',
          mutationOptions(undefined, signal),
        )
      ).data,
      restaurantId,
      orderId,
    )
    return operation.id === refundId ? operation : fail()
  },
  simulate: async (
    restaurantId: number,
    orderId: number,
    refundId: number,
    status: ManagerRefundStatus,
    signal?: AbortSignal,
  ) => {
    if (!['pending', 'unknown', 'succeeded', 'failed'].includes(status)) return fail()
    const operation = parseManagerRefundOperation(
      (
        await refundRequest(
          base(restaurantId, orderId) + '/' + id(refundId) + '/simulate',
          mutationOptions({ status }, signal),
        )
      ).data,
      restaurantId,
      orderId,
    )
    return operation.id === refundId && operation.isTest ? operation : fail()
  },
}
