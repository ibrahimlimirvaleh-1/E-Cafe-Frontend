import { httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import type { ManualPaymentContext } from './types/ManualPaymentContext'
import type { ManualPaymentReceipt } from './types/ManualPaymentReceipt'
import type { ManualPaymentRequest } from './types/ManualPaymentRequest'
import { parsePaymentMoney } from './paymentMoney'

const fail = (): never => { throw Error('Invalid manual payment response') }
const row = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : fail()
const id = (value: unknown): number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : fail()
const flag = (value: unknown): boolean => typeof value === 'boolean' ? value : fail()
export const manualPaymentMoney = (value: unknown): string => typeof value === 'string' && /^(0|[1-9]\d{0,7})\.\d{2}$/.test(value) ? value : fail()
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : fail()
export const manualPaymentUuid = (value: unknown): string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) && !/^0+-0+-0+-0+-0+$/.test(value) ? value : fail()
const fingerprint = (value: unknown): string => typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value) ? value : fail()
const date = (value: unknown): string => typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value)) ? value : fail()

export function parseManualPaymentRequest(value: unknown): ManualPaymentRequest {
  const v = row(value)
  const body: ManualPaymentRequest = { requestId: manualPaymentUuid(v.requestId), billFingerprint: fingerprint(v.billFingerprint), expectedRemainingAmount: manualPaymentMoney(v.expectedRemainingAmount), cashAmount: manualPaymentMoney(v.cashAmount), cardAmount: manualPaymentMoney(v.cardAmount), cashReceivedAmount: v.cashReceivedAmount === null ? null : manualPaymentMoney(v.cashReceivedAmount), cashConfirmed: flag(v.cashConfirmed), cardConfirmed: flag(v.cardConfirmed) }
  if (Object.keys(v).sort().join(',') !== Object.keys(body).sort().join(',')) fail()
  const cash = parsePaymentMoney(body.cashAmount)!, card = parsePaymentMoney(body.cardAmount)!, received = body.cashReceivedAmount === null ? null : parsePaymentMoney(body.cashReceivedAmount)!
  if (cash + card <= 0n || cash + card > parsePaymentMoney(body.expectedRemainingAmount)! || cash > 0n && (!body.cashConfirmed || received === null || received < cash) || cash === 0n && (body.cashConfirmed || received !== null) || body.cardConfirmed !== (card > 0n)) fail()
  return body
}

export function parseManualPaymentContext(value: unknown, restaurantId: number, tableSessionId: number): ManualPaymentContext {
  const v = row(value)
  if (v.restaurantId !== id(restaurantId) || v.tableSessionId !== id(tableSessionId) || typeof v.currencyCode !== 'string' || !/^[A-Z]{3}$/.test(v.currencyCode) || !Array.isArray(v.payments)) fail()
  const payments = list(v.payments).map(value => {
    const p = row(value)
    if (p.method !== 'cash' && p.method !== 'card') fail()
    const amount = manualPaymentMoney(p.amount), received = p.cashReceivedAmount === null ? null : manualPaymentMoney(p.cashReceivedAmount), change = manualPaymentMoney(p.changeAmount)
    if (parsePaymentMoney(amount)! <= 0n || (p.method === 'cash' ? received === null || parsePaymentMoney(received)! - parsePaymentMoney(amount)! !== parsePaymentMoney(change)! : received !== null || parsePaymentMoney(change)! !== 0n)) fail()
    return { id: id(p.id), method: p.method as 'cash' | 'card', amount, cashReceivedAmount: received, changeAmount: change, recordedByUserId: id(p.recordedByUserId), recordedAtUtc: date(p.recordedAtUtc) }
  })
  if (new Set(payments.map(payment => payment.id)).size !== payments.length) fail()
  return { restaurantId, tableSessionId, currencyCode: v.currencyCode as string, billFingerprint: fingerprint(v.billFingerprint), totalAmount: manualPaymentMoney(v.totalAmount), depositCreditAmount: manualPaymentMoney(v.depositCreditAmount), paidAmount: manualPaymentMoney(v.paidAmount), remainingAmount: manualPaymentMoney(v.remainingAmount), canRecord: flag(v.canRecord), payments }
}

export function parseManualPaymentReceipt(value: unknown, tableSessionId: number, requestId: string, intent?: ManualPaymentRequest): ManualPaymentReceipt {
  const v = row(value)
  if (v.tableSessionId !== id(tableSessionId) || v.requestId !== manualPaymentUuid(requestId) || !Array.isArray(v.paymentIds)) fail()
  const result: ManualPaymentReceipt = { requestId, tableSessionId, cashAmount: manualPaymentMoney(v.cashAmount), cardAmount: manualPaymentMoney(v.cardAmount), cashReceivedAmount: v.cashReceivedAmount === null ? null : manualPaymentMoney(v.cashReceivedAmount), changeAmount: manualPaymentMoney(v.changeAmount), recordedAmount: manualPaymentMoney(v.recordedAmount), remainingAmount: manualPaymentMoney(v.remainingAmount), recordedAtUtc: date(v.recordedAtUtc), paymentIds: list(v.paymentIds).map(id) }
  const cash = parsePaymentMoney(result.cashAmount)!, card = parsePaymentMoney(result.cardAmount)!, received = result.cashReceivedAmount === null ? null : parsePaymentMoney(result.cashReceivedAmount)!
  if (cash + card <= 0n || parsePaymentMoney(result.recordedAmount) !== cash + card || (cash > 0n ? received === null || received < cash : received !== null) || parsePaymentMoney(result.changeAmount) !== (received ?? cash) - cash || result.paymentIds.length !== Number(cash > 0n) + Number(card > 0n) || new Set(result.paymentIds).size !== result.paymentIds.length) fail()
  if (intent && (result.cashAmount !== intent.cashAmount || result.cardAmount !== intent.cardAmount || result.cashReceivedAmount !== intent.cashReceivedAmount || parsePaymentMoney(result.remainingAmount) !== parsePaymentMoney(intent.expectedRemainingAmount)! - cash - card)) fail()
  return result
}

const options = (signal: AbortSignal) => ({ signal, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const, suppressAuthExpiredEvent: true })
export const manualPaymentApi = {
  context: async (restaurantId: number, sessionId: number, signal: AbortSignal) => {
    const response = await httpClient<unknown>(endpoints.tableSessions.manualPayments(id(sessionId)), options(signal))
    signal.throwIfAborted(); return parseManualPaymentContext(response.data, restaurantId, sessionId)
  },
  record: async (sessionId: number, intent: ManualPaymentRequest, signal: AbortSignal) => {
    const body = parseManualPaymentRequest(intent)
    const response = await httpClient<unknown>(endpoints.tableSessions.manualPayments(id(sessionId)), { ...options(signal), method: 'POST', body: JSON.stringify(body) })
    signal.throwIfAborted(); return parseManualPaymentReceipt(response.data, sessionId, body.requestId, body)
  },
  lookup: async (sessionId: number, requestId: string, signal: AbortSignal, intent?: ManualPaymentRequest) => {
    const response = await httpClient<unknown>(endpoints.tableSessions.manualPaymentRequest(id(sessionId), manualPaymentUuid(requestId)), options(signal))
    signal.throwIfAborted(); return parseManualPaymentReceipt(response.data, sessionId, requestId, intent)
  },
}
