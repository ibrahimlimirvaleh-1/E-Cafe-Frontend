import type { DashboardReportKind } from '../../shared/api/dashboardApi'

export const realOnlyFilteredReportKinds: readonly DashboardReportKind[] = ['waiter-commission', 'sales-corrections']
export const financeReportKinds: readonly DashboardReportKind[] = ['sales', 'purchases', 'production', 'product-sales', 'account-sales', 'product-profit', 'waiter-sales', ...realOnlyFilteredReportKinds]
export const financeOnlyReportKinds: readonly DashboardReportKind[] = [...financeReportKinds, 'payments', 'settlements', 'branches']
export const salesReportKinds: readonly DashboardReportKind[] = ['sales', 'account-sales', 'product-profit', 'waiter-sales']

export function reportFinanceFilterMode(kind: DashboardReportKind) {
  if (kind === 'waiter-commission') return 'waiter'
  if (salesReportKinds.includes(kind) || kind === 'payments' || kind === 'sales-corrections') return 'receipts'
  return 'none'
}
