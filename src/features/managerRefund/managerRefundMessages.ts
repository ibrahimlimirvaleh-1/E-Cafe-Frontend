import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { i18n } from '../../shared/i18n/i18n'
import { ManagerRefundRecoveryError } from './managerRefundIntent'
const t = (key: string) => i18n.t('ui.managerRefund.' + key)
export const managerRefundErrorKeys: Record<string, string> = {
  OrderRefundRequestInvalid: 'invalidRequest',
  '5131': 'invalidRequest',
  OrderRefundNotFound: 'notFound',
  '5132': 'notFound',
  OrderRefundUnavailable: 'unavailable',
  '5133': 'unavailable',
  OrderRefundKeyConflict: 'keyConflict',
  '5134': 'keyConflict',
  OrderRefundLimitExceeded: 'limitExceeded',
  '5135': 'limitExceeded',
  OrderRefundPending: 'pendingExists',
  '5136': 'pendingExists',
  OrderRefundQuoteChanged: 'quoteChanged',
  '5137': 'quoteChanged',
}
export function managerRefundErrorMessage(caught: unknown) {
  if (caught instanceof ManagerRefundRecoveryError)
    return t(
      caught.code === 'busy'
        ? 'browserBusy'
        : caught.code === 'unsupported'
          ? 'browserUnsupported'
          : 'recoveryInvalid',
    )
  if (caught instanceof ApiError && [401, 403].includes(caught.statusCode)) return t('denied')
  if (caught instanceof ApiError && managerRefundErrorKeys[String(caught.code)])
    return t(managerRefundErrorKeys[String(caught.code)])
  if (caught instanceof DOMException && ['SecurityError', 'QuotaExceededError'].includes(caught.name))
    return t('storageUnavailable')
  return normalizeCaughtApiError(caught, t('requestFailed')).message
}
export const isManagerRefundAccessError = (caught: unknown) =>
  caught instanceof ApiError && [401, 403].includes(caught.statusCode)

const blockedCodes = new Set([
  'paymentsDisabled',
  'noPaidPayment',
  'unsupportedMethod',
  'liveRefundUnavailable',
  'allocationUnavailable',
  'paymentReview',
  'pendingRefund',
  'fullyRefunded',
  'noRefundableItems',
])
export function managerRefundBlockedKey(code: string | null | undefined, fallback = 'unavailable') {
  return code && blockedCodes.has(code) ? 'blocked.' + code : fallback
}
