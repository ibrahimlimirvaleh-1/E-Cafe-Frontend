import type { StatusTone } from '../../entities/types'
import { i18n } from '../../shared/i18n/i18n'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { orderStatusId } from '../../shared/lib/orderStatus'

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
