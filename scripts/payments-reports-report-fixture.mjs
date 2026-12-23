import { paymentFixture } from './payments-reports-fixture.mjs'

export function paymentReportFixture(role = 2, language = 'en') {
  const shell = paymentFixture(role, language)
  const state = { requests: [], fail: false, failMetadata: false, malformed: false }
  const view = role === 1 ? 'platform' : role === 2 ? 'owner' : 'manager'
  const options = { paymentMethodIds: [4001, 4002, 4003, 4004], salesWaiters: [{ id: 71, name: 'Synthetic sales actor' }, { id: 72, name: null }], paymentRecorders: [{ id: 81, name: 'Synthetic recorder' }] }
  const schemas = {
    sales: 'orderId:number restaurant servedAt:datetime salesWaiterId:number product servedQuantity:number salesAmount:currency ingredientCost:currency grossProfit:currency grossMargin:number',
    purchases: 'restaurant ingredient purchasedAt:datetime quantity:number unit purchaseUnitPrice:number purchaseAmount:currency',
    production: 'orderId:number restaurant product readyAt:datetime producedQuantity:number productionUnitCost:number productionCost:currency',
    'product-sales': 'itemId:number product servedQuantity:number salesAmount:currency',
  }
  const json = data => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  async function respond(request) {
    const url = new URL(request.url), p = url.pathname, q = url.searchParams
    if (!p.startsWith('/api/v1/dashboard/')) return shell.respond(request)
    state.requests.push({ path: p, method: request.method, query: Object.fromEntries(q) })
    if (state.failMetadata && !p.endsWith('/reports') && !p.endsWith('/export')) return { status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'AccessDenied', message: 'Synthetic metadata denied' }) }
    if (p.endsWith('/export')) return { status: 200, contentType: 'text/csv', body: 'id,amount\r\n1,100\r\n' }
    if (!p.endsWith('/reports')) return json({ view, generatedAtUtc: '2026-12-21T08:00:00Z', from: '2026-12-21', to: '2026-12-21', timeZone: 'Asia/Baku', paymentMode: q.get('paymentMode') || 'real', restaurants: [{ id: 1, name: 'Synthetic report restaurant', branchName: null, timeZone: 'Asia/Baku' }], hasMoreRestaurants: false, metrics: [], financials: null, chart: { key: 'orders', unit: 'count', granularity: 'day', points: [] }, alerts: [], branchRows: [], sessionRows: [], pageIndex: 1, pageSize: 20, totalRows: 0 })
    if (state.fail) return { status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'AccessDenied', message: 'Synthetic access denied' }) }
    const kind = q.get('kind') || 'orders', page = Number(q.get('pageIndex') || 1), finance = kind in schemas
    const columns = (kind === 'product-sales' && q.get('productView') === 'never-sold' ? 'itemId:number restaurant product active:code' : schemas[kind] || 'restaurant product').split(' ').map(item => { const [key, format = 'text'] = item.split(':'); return { key, format } })
    const detail = finance ? { columns, rows: [{ id: String(page), cells: columns.map(({ key, format }) => ({ text: format === 'text' ? key === 'product' ? `Synthetic served product page ${page}` : 'Synthetic report item' : null, utc: format === 'datetime' ? '2026-12-21T08:00:00Z' : null, number: ['number', 'currency'].includes(format) ? ['ingredientCost', 'grossProfit', 'grossMargin', 'productionCost', 'productionUnitCost', 'producedQuantity'].includes(key) ? null : key === 'salesAmount' ? 100 : key === 'salesWaiterId' ? 71 : 3 : null })) }] } : null
    const metric = (key, value, unit = 'count') => ({ key, value, unit, previousValue: null, changePercent: null })
    const metrics = kind === 'sales' ? [metric('salesAmount', 937, 'AZN'), metric('servedUnits', 49), metric('incompleteCostRows', 1)] : kind === 'purchases' ? [metric('purchaseAmount', 412, 'AZN'), metric('purchaseRows', 25)] : kind === 'production' ? [metric('incompleteCostRows', 1), metric('incompleteQuantityRows', 1), metric('preparingOrders', 2), metric('recordedWasteMovements', 1)] : []
    const months = finance && q.get('period') === 'year' ? Array.from({ length: 12 }, (_, i) => ({ month: i + 1, quantity: kind === 'purchases' ? null : i === 0 ? 3 : 0, amount: i === 0 && kind !== 'sales' ? null : i === 0 ? 937 : 0, incomplete: i === 0 && kind !== 'sales' })) : null
    if (state.malformed && months) months[11].month = 11
    if (kind === 'product-sales') {
      const productView = q.get('productView') || 'sales'
      return json({ kind, productView, dayStartHour: Number(q.get('dayStartHour') || 0), detail, generatedAtUtc: '2026-12-21T08:00:00Z', timeZone: 'Asia/Baku', from: '2026-01-01', to: '2026-12-31', paymentMode: 'real', metrics: [metric('neverSoldProducts', 4)], orders: [], reservations: [], payments: [], months: productView === 'sales' ? months : null, filterOptions: null, productRanks: { top: [{ itemId: 1, name: 'Synthetic top quantity', quantity: 23, amount: 35 }], least: [{ itemId: 2, name: 'Synthetic least positive', quantity: 1, amount: 100 }], neverSoldTotal: 4 }, pageIndex: page, pageSize: 20, totalRows: 25 })
    }
    return json({ kind, dayStartHour: Number(q.get('dayStartHour') || 0), detail, generatedAtUtc: '2026-12-21T08:00:00Z', timeZone: 'Asia/Baku', from: q.get('period') === 'year' ? '2026-01-01' : '2026-12-21', to: q.get('period') === 'year' ? '2026-12-31' : '2026-12-21', paymentMode: q.get('paymentMode') || 'real', metrics, orders: [], reservations: [], payments: [], months, filterOptions: ['sales', 'payments'].includes(kind) ? options : null, pageIndex: page, pageSize: 20, totalRows: finance ? 25 : 0 })
  }
  return { state, respond }
}
