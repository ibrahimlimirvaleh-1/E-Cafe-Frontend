import type { StatusTone } from '../../entities/types'
import { i18n } from '../../shared/i18n/i18n'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { orderStatusId } from '../../shared/lib/orderStatus'
import type { WorkspaceOrderDetail } from './workspaceOrdersApi'

export function workspaceSessionState(session: WorkspaceOrderDetail['session']) {
  if (session === undefined) return 'unknown'
  if (session === null) return 'absent'
  return ({ 7001: 'open', 7002: 'closed', 7003: 'cancelled' } as const)[session.statusId as 7001 | 7002 | 7003] || 'unknown'
}
export function workspaceSettlementState(bill: WorkspaceOrderDetail['bill']) {
  if (!bill) return 'unavailable'
  if (bill.requiresReview || bill.totalAmount === null || bill.depositCreditAmount === null || bill.paidAmount === null || bill.remainingAmount === null) return 'review'
  if (bill.hasPendingPayment) return 'pending'
  if (bill.totalAmount === 0) return 'notRequired'
  if (bill.remainingAmount === 0) return 'settled'
  return bill.paidAmount + bill.depositCreditAmount > 0 ? 'partial' : 'unpaid'
}

export const workspaceOrderStatuses: readonly number[] = Object.values(orderStatusId)
export function workspaceOrderTone(status: number): StatusTone {
  if (status === orderStatusId.cancelled) return 'danger'
  if ([orderStatusId.ready, orderStatusId.served, orderStatusId.closed].some(value => value === status)) return 'success'
  if ([orderStatusId.accepted, orderStatusId.preparing, orderStatusId.pendingWaiterConfirmation].some(value => value === status)) return 'warning'
  return 'neutral'
}
export function workspaceSourceLabel(id: number) {
  return i18n.t('ui.panelOrders.source.' + ({ 1: 'customer', 2: 'waiter', 3: 'system', 4: 'admin' }[id] || 'unknown'))
}
export function workspaceMoney(amount: number | null) {
  return amount === null ? '—' : new Intl.NumberFormat(getIntlLocale(getCurrentLanguage()), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) + ' AZN'
}
