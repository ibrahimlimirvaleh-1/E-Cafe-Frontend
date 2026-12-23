import type { DashboardReportQuery, DashboardReportResponse } from '../../shared/api/dashboardApi'

export function parseFinanceReportResponse(value: DashboardReportResponse, query: DashboardReportQuery): DashboardReportResponse {
  const id = (item: unknown): item is number => Number.isSafeInteger(item) && Number(item) > 0 && Number(item) <= 2147483647
  const number = (item: unknown) => typeof item === 'number' && Number.isFinite(item)
  const nullable = (item: unknown) => item === null || number(item)
  const fail = () => { throw Error('Invalid financial report response') }
  if (value.filterOptions) {
    const options = value.filterOptions
    if (!Array.isArray(options.paymentMethodIds) || options.paymentMethodIds.some(item => ![4001, 4002, 4003, 4004].includes(item))) fail()
    for (const list of [options.salesWaiters, options.paymentRecorders]) {
      if (!Array.isArray(list) || list.some(row => !row || !id(row.id) || row.name !== null && typeof row.name !== 'string') || new Set(list.map(row => row.id)).size !== list.length) fail()
    }
  }
  if (!['sales', 'purchases', 'production', 'product-sales'].includes(query.kind)) return value
  if (query.kind === 'product-sales') {
    const ranks = value.productRanks
    if (value.productView !== (query.productView ?? 'sales') || !ranks || !Number.isSafeInteger(ranks.neverSoldTotal) || ranks.neverSoldTotal < 0) fail()
    for (const list of [ranks!.top, ranks!.least]) if (!Array.isArray(list) || list.length > 10 || list.some(row => !row || !id(row.itemId) || typeof row.name !== 'string' || !id(row.quantity) || !number(row.amount))) fail()
  }
  if (!value.detail || !Array.isArray(value.detail.columns) || !Array.isArray(value.detail.rows) || !Array.isArray(value.metrics) ||
      !Number.isSafeInteger(value.totalRows) || value.totalRows < 0 || !id(value.pageIndex) || !id(value.pageSize)) fail()
  if (query.kind === 'sales' && !value.filterOptions) fail()
  if (value.metrics.some(row => !row || typeof row.key !== 'string' || !number(row.value) || typeof row.unit !== 'string')) fail()
  for (const row of value.detail!.rows) if (!Array.isArray(row.cells) || row.cells.length !== value.detail!.columns.length || row.cells.some(cell => !cell || !nullable(cell.number))) fail()
  if (query.period === 'year' && !(query.kind === 'product-sales' && query.productView === 'never-sold')) {
    if (!Array.isArray(value.months) || value.months.length !== 12 || value.months.some((row, index) => !row || row.month !== index + 1 || !nullable(row.quantity) || !nullable(row.amount) || typeof row.incomplete !== 'boolean')) fail()
  } else if (value.months !== null && value.months !== undefined) fail()
  return value
}
