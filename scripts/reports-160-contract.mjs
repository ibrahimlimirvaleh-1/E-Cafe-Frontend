import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const source = buildSync({ stdin: { contents: "export * from './src/shared/api/restaurantReportDay';export * from './src/features/paymentsReports/reportDrilldown';export * from './src/features/paymentsReports/reportRecordedActors';export * from './src/features/paymentsReports/reportKinds';export * from './src/features/paymentsReports/parseFinanceReportResponse'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text
const module = { exports: {} }; new Function('module', 'exports', source)(module, module.exports)
const api = module.exports; let checks = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, reject = fn => { assert.throws(fn); checks++ }
check(api.parseRestaurantReportDay({}), undefined)
for (const hour of [0, 4, 12]) check(api.parseRestaurantReportDay({ reportDayStartHour: hour, reportDayVersion: '9223372036854775807' }), { reportDayStartHour: hour, reportDayVersion: '9223372036854775807' })
for (const patch of [{ reportDayStartHour: -1 }, { reportDayStartHour: 13 }, { reportDayStartHour: 1.5 }, { reportDayVersion: 1 }, { reportDayVersion: '01' }, { reportDayVersion: '0' }, { reportDayVersion: '9223372036854775808' }, { reportDayVersion: 'NaN' }]) reject(() => api.parseRestaurantReportDay({ reportDayStartHour: 0, reportDayVersion: '1', ...patch }))
reject(() => api.parseRestaurantReportDay({ reportDayStartHour: 0 }))
reject(() => api.parseRestaurantReportDay({ reportDayVersion: '1' }))
for (const [value, result] of [[null, []], ['', []], ['4001;4002', [4001, 4002]], ['41;72;2147483647', [41, 72, 2147483647]], ['4002;4001', null], ['1;1', null], ['01', null], ['1,2', null], ['1;https://bad', null], ['2147483648', null], ['1;', null]]) check(api.parseRecordedReportIds(value), result)
const columns = ['restaurantId', 'sessionId', 'orderId', 'itemId', 'salesWaiterId'].map(key => ({ key, format: 'number' }))
const row = values => ({ id: 'do-not-parse-this-id', cells: values.map(number => ({ number, text: null, utc: null })) })
const detail = { columns, rows: [] }
check(api.reportDrilldown('account-sales', detail, row([2, 81, null, null, null])), { kind: 'sales', dataRestaurantId: 2, tableSessionId: 81 })
check(api.reportDrilldown('account-sales', detail, row([2, null, 72, null, null])), { kind: 'sales', dataRestaurantId: 2, orderId: 72 })
check(api.reportDrilldown('product-profit', detail, row([2, null, null, 7, null])), { kind: 'sales', dataRestaurantId: 2, itemId: 7 })
check(api.reportDrilldown('waiter-sales', detail, row([2, null, null, null, 41])), { kind: 'account-sales', dataRestaurantId: 2, salesWaiterId: 41 })
for (const values of [[null, 1, null, null, null], [0, 1, null, null, null], [2, 0, null, null, null], [2, 2147483648, null, null, null], [2, 1.5, null, null, null]]) check(api.reportDrilldown('account-sales', detail, row(values)), null)
for (const kind of ['account-sales', 'product-profit', 'waiter-sales']) {
  check(api.financeOnlyReportKinds.includes(kind), true)
  const response = { detail: { columns: [], rows: [] }, metrics: [], totalRows: 0, pageIndex: 1, pageSize: 20, filterOptions: { paymentMethodIds: [4001], salesWaiters: [], paymentRecorders: [] }, months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, quantity: 0, amount: 0, incomplete: false })) }
  check(api.parseFinanceReportResponse(response, { kind, period: 'year' }), response)
  reject(() => api.parseFinanceReportResponse({ ...response, filterOptions: null }, { kind, period: 'year' }))
  reject(() => api.parseFinanceReportResponse({ ...response, months: response.months.slice(0, 11) }, { kind, period: 'year' }))
}
const commissionQuery = { kind: 'waiter-commission', period: 'year' }
const commissionResponse = {
  detail: { columns: [['commissionBasis', 'currency'], ['commissionRate', 'number'], ['feeAmount', 'currency'], ['commissionAccruedAt', 'datetime']].map(([key, format]) => ({ key, format })), rows: [] },
  metrics: ['commissionOrders', 'commissionBasis', 'knownCommissionAmount'].map(key => ({ key, value: 0, unit: 'count' })),
  filterOptions: { paymentMethodIds: [], salesWaiters: [{ id: 71, name: null }], paymentRecorders: [] },
  totalRows: 0, pageIndex: 1, pageSize: 20,
  months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, quantity: 0, amount: 0, incomplete: false })),
}
check(api.financeOnlyReportKinds.includes('waiter-commission'), true)
check(api.parseFinanceReportResponse(commissionResponse, commissionQuery), commissionResponse)
const scopedPaymentOptions = { ...commissionResponse.filterOptions, paymentMethodIds: [4003] }
const methodResponse = { ...commissionResponse, filterOptions: scopedPaymentOptions }
const paymentOptionsQuery = { kind: 'sales', period: 'year' }
check(api.parseFinanceReportResponse(methodResponse, paymentOptionsQuery), methodResponse)
for (const malformed of [[0], ['4001'], [4001, 4001], [4999], [2147483648]]) {
  reject(() => api.parseFinanceReportResponse({ ...methodResponse, filterOptions: { ...scopedPaymentOptions, paymentMethodIds: malformed } }, paymentOptionsQuery))
}
const lookupMethod = (key, { defaultValue }) => key === 'paymentsReports.method4001' ? 'Cash' : defaultValue
check(api.reportPaymentMethodLabel(4001, lookupMethod), 'Cash')
check(api.reportPaymentMethodLabel(4999, lookupMethod), '#4999')
for (const patch of [
  { detail: { ...commissionResponse.detail, columns: commissionResponse.detail.columns.slice(1) } },
  { metrics: commissionResponse.metrics.slice(1) },
  { months: commissionResponse.months.slice(1) },
  { filterOptions: { ...commissionResponse.filterOptions, salesWaiters: [{ id: 0, name: null }] } },
]) reject(() => api.parseFinanceReportResponse({ ...commissionResponse, ...patch }, commissionQuery))
console.log(`PASS ${checks} #160 report-day strings, bounded IDs, real-column drilldown and financial response contracts; no SQL/auth E2E claim`)
