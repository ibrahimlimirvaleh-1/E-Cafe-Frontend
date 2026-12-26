import type { DashboardReportDetail, DashboardReportKind } from '../../shared/api/dashboardApi'
import type { ReportDrilldownTarget } from './types/ReportDrilldownTarget'

export function reportDrilldown(kind: DashboardReportKind, detail: DashboardReportDetail, row: DashboardReportDetail['rows'][number]): ReportDrilldownTarget | null {
  const id = (key: string) => {
    const index = detail.columns.findIndex(column => column.key === key), value = row.cells[index]?.number
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : undefined
  }
  const restaurantId = id('restaurantId')
  if (!restaurantId) return null
  if (kind === 'sales-corrections') {
    const tableSessionId = id('sessionId'), sourceOrderId = id('orderId')
    return tableSessionId && sourceOrderId ? { kind, dataRestaurantId: restaurantId, tableSessionId, sourceOrderId } : null
  }
  if (kind === 'account-sales') {
    const tableSessionId = id('sessionId'), orderId = id('orderId')
    return tableSessionId ? { kind: 'sales', dataRestaurantId: restaurantId, tableSessionId } : orderId ? { kind: 'sales', dataRestaurantId: restaurantId, orderId } : null
  }
  if (kind === 'product-profit') { const itemId = id('itemId'); return itemId ? { kind: 'sales', dataRestaurantId: restaurantId, itemId } : null }
  if (kind === 'waiter-sales') { const salesWaiterId = id('salesWaiterId'); return salesWaiterId ? { kind: 'account-sales', dataRestaurantId: restaurantId, salesWaiterId } : null }
  return null
}
