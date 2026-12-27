import { paymentReportFixture } from './payments-reports-report-fixture.mjs'
import { workspaceDetail } from './manager-refund-fixtures.mjs'

export function reports160Fixture(role = 2, language = 'en') {
  const base = paymentReportFixture(role, language)
  const state = { requests: [], hour: 3, version: '9007199254740993', legacy: false, malformed: false, conflict: false, drop: false, hold: null, fail: false, clockDay: '2026-12-21', correctionRemaining: 2, correctionReceipts: new Map() }
  const json = data => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  const problem = (code, status = 409) => ({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic ' + code }) })
  const restaurants = () => [1, 2].map(id => ({ id, name: `Synthetic restaurant ${id}`, branchName: 'Synthetic branch', timeZone: id === 1 ? 'Asia/Baku' : 'America/Los_Angeles', ...(!state.legacy ? { reportDayStartHour: id === 1 ? state.hour : 9, reportDayVersion: state.malformed ? 1 : state.version } : {}) }))
  const schemas = {
    sales: 'orderId:number restaurant servedAt:datetime salesWaiterId:number product servedQuantity:number salesAmount:currency ingredientCost:currency grossProfit:currency grossMargin:number sessionId:number salesWaiter paymentMethodIds paymentRecorderIds',
    'account-sales': 'restaurantId:number restaurant sessionId:number orderId:number orderCount:number servedQuantity:number salesAmount:currency ingredientCost:currency grossProfit:currency grossMargin:number paymentMethodIds paymentRecorderIds',
    'product-profit': 'restaurantId:number restaurant itemId:number product accountCount:number orderCount:number servedQuantity:number salesAmount:currency ingredientCost:currency grossProfit:currency grossMargin:number',
    'waiter-sales': 'restaurantId:number restaurant salesWaiterId:number salesWaiter accountCount:number orderCount:number servedQuantity:number salesAmount:currency feeAmount:currency',
    'waiter-commission': 'restaurantId:number restaurant sessionId:number orderId:number salesWaiterId:number salesWaiter servedAt:datetime commissionAccruedAt:datetime commissionBasis:currency commissionRate:number feeAmount:currency',
    'sales-corrections': 'restaurantId:number restaurant sessionId:number orderId:number orderItemId:number salesWaiterId:number salesWaiter recordedAt:datetime adjustmentKind:code correctedQuantity:number salesAdjustment:currency commissionRate:number commissionAdjustment:currency',
  }
  async function respond(request) {
    const u = new URL(request.url), p = u.pathname, q = u.searchParams
    if (p.startsWith('/api/')) state.requests.push({ path: p, query: Object.fromEntries(q), method: request.method, body: request.body })
    if (p === '/api/v1/orders/workspace/restaurants') return json({ items: [{ id: 1, name: 'Synthetic restaurant 1', branchName: 'Synthetic branch', timeZone: 'Asia/Baku' }], pageIndex: 1, totalPages: 1, totalCount: 1, hasNextPage: false, hasPreviousPage: false })
    if (p === '/api/v1/restaurants/1/orders/workspace/1048') return json(workspaceDetail())
    const correction = '/api/v1/restaurants/1/orders/1048/closed-sale-corrections'
    if (p === correction || p.startsWith(correction + '/by-request/')) {
      if (role !== 3 || state.correctionDenied) return problem('AccessDenied', 403)
      if (p !== correction) {
        const existing = state.correctionReceipts.get(p.split('/').at(-1))
        return existing ? json(existing) : problem('ClosedSaleCorrectionRequestNotFound', 404)
      }
      if (request.method === 'GET') return json({ restaurantId: 1, orderId: 1048, tableSessionId: 11, canRecord: state.correctionRemaining > 0,
        lines: state.correctionRemaining > 0 ? [{ orderItemId: 91, product: 'Tea & dessert', remainingQuantity: state.correctionRemaining, originalUnitPrice: 20, historicalCommissionRate: 5 }] : [] })
      const input = JSON.parse(request.body), prior = state.correctionReceipts.get(input.requestId)
      if (prior) return json(prior)
      if (state.correctionDrop === 'before') { state.correctionDrop = null; return { abort: true } }
      if (input.expectedRemainingQuantity !== state.correctionRemaining) return problem('ClosedSaleCorrectionChanged')
      state.correctionRemaining -= input.quantity
      const receipt = { id: 501, ...input, restaurantId: 1, orderId: 1048, tableSessionId: 11, salesWaiterId: 71, remainingQuantity: state.correctionRemaining,
        salesAdjustment: -20, commissionAdjustment: -1, recordedAtUtc: '2027-01-02T08:00:00Z' }
      state.correctionReceipts.set(input.requestId, receipt)
      if (state.correctionDrop === 'after') { state.correctionDrop = null; return { abort: true } }
      return json(receipt)
    }
    if (p.match(/^\/api\/v1\/restaurant\/getById\/[12]$/)) return json({ ...restaurants().find(row => row.id === Number(p.split('/').at(-1))), address: 'Synthetic address', latitude: 40.4, longitude: 49.8, phone: '+994501234567', restaurantGroupId: 8, restaurantGroupName: 'Synthetic group', defaultServiceFeePercent: 5, workingHours: [] })
    if (p === '/api/v1/admin/restaurants/1' && request.method === 'PUT') {
      const body = JSON.parse(request.body)
      if (state.conflict) { state.conflict = false; state.hour = 4; state.version = String(BigInt(state.version) + 1n); return problem('ReportDayChanged') }
      if (body.reportDayStartHour !== undefined) {
        if (body.expectedReportDayVersion !== state.version) return problem('ReportDayChanged')
        if (body.reportDayStartHour !== state.hour) { state.hour = body.reportDayStartHour; state.version = String(BigInt(state.version) + 1n) }
      }
      if (state.drop) { state.drop = false; return { abort: true } }
      return json(null)
    }
    if (!p.startsWith('/api/v1/dashboard/')) return base.respond(request)
    const result = await base.respond(request)
    if (state.fail && p.endsWith('/reports')) return problem('AccessDenied', 403)
    const period = q.get('period'), year = state.clockDay.slice(0, 4)
    const from = q.get('from') || (period === 'year' ? year + '-01-01' : period === 'quarter' ? year + (state.clockDay.slice(5, 7) === '01' ? '-01-01' : '-10-01') : state.clockDay)
    const to = q.get('to') || (period === 'year' || period === 'quarter' ? year + (period === 'quarter' && state.clockDay.slice(5, 7) === '01' ? '-03-31' : '-12-31') : state.clockDay)
    const january = state.correctionLedger && from <= '2027-01-02' && to >= '2027-01-02'
    const matchingCorrection = january && (!q.has('paymentMethodId') || q.get('paymentMethodId') === '4003') &&
      (!q.has('paymentRecorderId') || q.get('paymentRecorderId') === '81')
    if (p.endsWith('/export')) return { ...result, body: state.commissionPrecision && q.get('kind') === 'waiter-commission' ? 'feeAmount\r\n0.005\r\n0.005\r\n'
      : q.get('kind') === 'sales-corrections' ? 'orderId,sessionId,salesAdjustment,commissionAdjustment\r\n' + (matchingCorrection ? '1048,11,-20,-1\r\n' : '') : `from,to\r\n${from},${to}\r\n` }
    const payload = JSON.parse(result.body), data = payload.data
    if (!p.endsWith('/reports')) { data.restaurants = restaurants(); return json(data) }
    data.from = from; data.to = to
    const kind = q.get('kind'), hour = q.has('dayStartHour') ? Number(q.get('dayStartHour')) : q.get('restaurantId') === '2' ? 9 : q.get('restaurantId') ? state.hour : 0
    data.dayStartHour = hour; data.timeZone = q.get('restaurantId') === '2' ? 'America/Los_Angeles' : 'Asia/Baku'
    if (schemas[kind]) {
      const columns = schemas[kind].split(' ').map(part => { const [key, format = 'text'] = part.split(':'); return { key, format } })
      if (kind === 'sales-corrections') {
        const values = { restaurantId: 1, restaurant: 'Synthetic restaurant 1', sessionId: 11, orderId: 1048, orderItemId: 91,
          salesWaiterId: 71, salesWaiter: 'Synthetic sales actor', recordedAt: '2027-01-02T08:00:00Z', adjustmentKind: 'duplicate-sale',
          correctedQuantity: 1, salesAdjustment: -20, commissionRate: 5, commissionAdjustment: -1 }
        const rows = matchingCorrection ? [{ id: 'opaque:501', cells: columns.map(({ key, format }) => ({ text: ['text', 'code'].includes(format) ? values[key] : null, number: ['number', 'currency'].includes(format) ? values[key] : null, utc: format === 'datetime' ? values[key] : null })) }] : []
        const metric = (key, value, unit = 'AZN') => ({ key, value, unit, previousValue: null, changePercent: null })
        data.detail = { columns, rows }; data.totalRows = rows.length
        data.metrics = [metric('saleCorrectionCount', rows.length, 'count'), metric('salesAdjustment', matchingCorrection ? -20 : 0), metric('commissionAdjustment', matchingCorrection ? -1 : 0)]
        if (q.get('tableSessionId') === '11' && !['orderId', 'salesWaiterId', 'paymentMethodId', 'paymentRecorderId'].some(key => q.has(key))) data.metrics.push(metric('accountOriginalSales', 120), metric('accountNetSales', 100), metric('accountOriginalCommission', 6), metric('accountNetCommission', 5))
        data.filterOptions = { paymentMethodIds: [4001, 4002, 4003, 4004], salesWaiters: [{ id: 71, name: 'Synthetic sales actor' }], paymentRecorders: [{ id: 81, name: 'Synthetic recorder' }, { id: 82, name: 'Other recorder' }] }
        data.months = q.get('period') === 'year' ? Array.from({ length: 12 }, (_, i) => ({ month: i + 1, quantity: i === 0 && matchingCorrection ? 1 : 0, amount: i === 0 && matchingCorrection ? -20 : 0, incomplete: false })) : null
        return json(data)
      }
      if (kind === 'waiter-commission') {
        const values = { restaurantId: 2, restaurant: 'Synthetic restaurant 2', sessionId: 801, orderId: 901, salesWaiterId: 71, salesWaiter: 'Synthetic sales actor', servedAt: '2026-12-20T08:00:00Z', commissionAccruedAt: '2026-12-21T08:00:00Z', commissionBasis: 40, commissionRate: 5, feeAmount: 2 }
        const commissionRow = (id, input) => ({ id: String(id), cells: columns.map(({ key, format }) => ({ text: format === 'text' ? input[key] : null, number: format === 'number' || format === 'currency' ? input[key] : null, utc: format === 'datetime' ? input[key] : null })) })
        const rows = state.commissionPrecision ? [commissionRow(901, { ...values, commissionBasis: 0.1, feeAmount: 0.005 }), commissionRow(902, { ...values, orderId: 902, commissionBasis: 0.1, feeAmount: 0.005 })]
          : state.emptyCommission || q.get('salesWaiterId') === '73' || january ? [] : [
          commissionRow(901, values), commissionRow(902, { ...values, orderId: 902, commissionBasis: 60, commissionRate: 7, feeAmount: 4.2 }),
          commissionRow(903, { ...values, orderId: 903, commissionBasis: 15, commissionRate: 0, feeAmount: 0 }),
        ]
        const metric = (key, value, unit) => ({ key, value, unit, previousValue: null, changePercent: null })
        data.detail = { columns, rows }
        data.totalRows = state.commissionPrecision ? 2 : rows.length ? 25 : 0
        const total = state.commissionPrecision ? 0.01 : state.correctionLedger && !january ? 6 : rows.length ? 22.44 : 0
        data.metrics = [metric('commissionOrders', data.totalRows, 'count'), metric('commissionBasis', state.commissionPrecision ? 0.2 : rows.length ? 210 : 0, 'AZN'), metric('knownCommissionAmount', total, 'AZN')]
        if (january) data.metrics.push(metric('commissionAdjustment', -1, 'AZN'), metric('netCommissionAmount', -1, 'AZN'))
        data.filterOptions = { paymentMethodIds: [], salesWaiters: [{ id: 71, name: 'Synthetic sales actor' }, { id: 73, name: null }], paymentRecorders: [] }
        data.months = q.get('period') === 'year' ? Array.from({ length: 12 }, (_, index) => ({ month: index + 1, quantity: index === 11 ? data.totalRows : 0, amount: index === 11 ? total : 0, incomplete: false })) : null
        return json(data)
      }
      const restaurantId = Number(q.get('restaurantId') || 2)
      const values = { restaurantId, restaurant: `Synthetic restaurant ${restaurantId}`, sessionId: 801, orderId: 901, itemId: 701, salesWaiterId: 71, salesWaiter: 'Synthetic sales actor', product: 'Synthetic detail product', orderCount: 2, accountCount: 1, servedQuantity: 3, salesAmount: 100, ingredientCost: null, grossProfit: null, grossMargin: null, feeAmount: null, paymentMethodIds: '4001;4002', paymentRecorderIds: '81' }
      const make = (overrides = {}) => ({ id: 'opaque-not-a-source-id', cells: columns.map(({ key, format }) => { const v = key in overrides ? overrides[key] : values[key]; return { text: format === 'text' ? v : null, number: ['number', 'currency'].includes(format) ? v : null, utc: format === 'datetime' ? '2026-12-21T08:00:00Z' : null } }) })
      data.detail = { columns, rows: [make(), ...(kind === 'account-sales' ? [make({ sessionId: null, orderId: 902 })] : [])] }
      data.detail.rows.forEach((row, index) => row.id += index)
      data.filterOptions = { paymentMethodIds: [4001, 4002, 4003, 4004], salesWaiters: [{ id: 71, name: 'Synthetic sales actor' }, { id: 72, name: null }], paymentRecorders: [{ id: 81, name: 'Synthetic recorder' }] }
      data.metrics = [{ key: 'salesAmount', value: 937, unit: 'AZN', previousValue: null, changePercent: null }, { key: 'salesGroups', value: 25, unit: 'count', previousValue: null, changePercent: null }]
      if (state.correctionLedger) {
        data.metrics[0].value = 120
        if (matchingCorrection) data.metrics.push({ ...data.metrics[0], key: 'salesAdjustment', value: -20 }, { ...data.metrics[0], key: 'netSalesAmount', value: 100 })
      }
      data.totalRows = 25
      data.months = q.get('period') === 'year' ? state.chartMonths ?? Array.from({ length: 12 }, (_, index) => ({ month: index + 1, quantity: index ? 0 : 3, amount: index ? 0 : 937, incomplete: false })) : null
    }
    if (state.hold?.(Object.fromEntries(q))) await new Promise(resolve => { state.release = resolve })
    return json(data)
  }
  return { state, respond }
}
