import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let value, last, cases = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); cases++ }
globalThis.__workspaceHttp = async (url, init) => { last = { url, init }; return { data: value, success: true } }
const bundle = await build({ stdin: { contents: "export * from './src/features/workspaceOrders/workspaceOrdersApi';export {workspaceSessionState,workspaceSettlementState} from './src/features/workspaceOrders/workspaceOrderPresentation';export {canAccessAdminModule} from './src/shared/config/adminPermissions';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'fixtures', setup(builder) {
  builder.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' }))
  builder.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...args)=>globalThis.__workspaceHttp(...args)' : "export const i18n={t:key=>key};export const getCurrentLanguage=()=> 'az'" }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const stamp = '2026-12-06T10:00:00Z'
const order = { id: 501, restaurantId: 1, tableId: 7, tableName: 'Terrace-7', tableSessionId: 11, reservationId: null, waiterUserId: 42,
  sourceId: 2, statusId: 2003, openedAt: stamp, sentToKitchenAt: stamp, acceptedAt: stamp, preparingAt: stamp, readyAt: null, servedAt: null, closedAt: null, cancelledAt: null,
  originalQuantity: 6, cancelledQuantity: 1, remainingQuantity: 5, subtotal: 33, cancellationRequestStatusId: 2 }
const items = [{ id: 91, itemId: 5, name: 'Tea', quantity: 3, cancelledQuantity: 1, unitPrice: 4, lineTotal: 8, note: null },
  { id: 92, itemId: 5, name: 'Americano', quantity: 2, cancelledQuantity: 0, unitPrice: 7.5, lineTotal: 15, note: 'No sugar' },
  { id: 93, itemId: 8, name: 'Cake', quantity: 1, cancelledQuantity: 0, unitPrice: 10, lineTotal: 10, note: null }]
const cancellationRequest = { id: 61, statusId: 2, reason: 'Guest changed plans', requestedAt: stamp, forwardedAt: null, resolvedAt: null, decisionReason: null, ingredientsUnused: null, stockReturnMode: null, stockReturnedAt: null, items: [{ orderItemId: 92, quantity: 1, name: 'Americano' }] }
const detail = { order, items, note: 'Drinks first', cancellationReason: null, cancellationRequest, timeZone: 'Asia/Baku',
  bill: { totalAmount: 100, depositCreditAmount: 10, paidAmount: 20, remainingAmount: 70, hasPendingPayment: false, requiresReview: false } }
const page = (items = [order], count = items.length, index = 1, size = 20) => ({ items, pageIndex: index, totalCount: count, totalPages: Math.ceil(count / size), hasPreviousPage: index > 1, hasNextPage: index < Math.ceil(count / size) })
check(api.workspaceOrderQuery().params.toString(), 'pageNumber=1&pageSize=20')
check(api.workspaceOrderQuery({ pageNumber: -1, pageSize: 999 }).pageSize, 50)
check(api.workspaceOrderQuery({ pageNumber: NaN, pageSize: -5 }).pageNumber, 1)
check(api.workspaceDateError('2026-12-01', ''), 'pairedDates')
check(api.workspaceDateError('2026-02-30', '2026-03-01'), 'invalidDates')
check(api.workspaceDateError('2026-12-07', '2026-12-06'), 'dateRange')
check(api.workspaceDateError('2026-01-01', '2026-04-02'), null)
check(api.workspaceDateError('2026-01-01', '2026-04-03'), 'dateRange')
check(api.workspaceDateError('', ''), null)
check(api.workspaceDateError('9999-12-31', '9999-12-31'), 'dateRange')
for (const query of [{ statusId: 12 }, { sourceId: -1 }, { sourceId: 1.5 }, { sourceId: 2147483648 }, { statusGroup: 'all' }, { tableId: -1 }, { search: 'x'.repeat(101) }, { from: '2026-12-06' }]) { assert.throws(() => api.workspaceOrderQuery(query)); cases++ }
check(api.workspaceOrderQuery({ sourceId: 7 }).params.get('sourceId'), '7')
const controller = new AbortController()
value = page()
const loaded = await api.workspaceOrdersApi.list('1', { pageNumber: 1, pageSize: 20, from: '2026-12-01', to: '2026-12-06', statusId: 2003, statusGroup: 'active', sourceId: 2, tableId: 7, search: '  501  ' }, controller.signal)
check(loaded.items, [order]); check(last.init.signal, controller.signal); check(last.init.cache, 'no-store'); check(last.init.method, undefined)
check(last.url, '/restaurants/1/orders/workspace?pageNumber=1&pageSize=20&from=2026-12-01&to=2026-12-06&statusId=2003&statusGroup=active&sourceId=2&tableId=7&search=501')
for (const bad of [null, [], { ...page(), pageIndex: 2 }, { ...page(), totalPages: 99 }, { ...page(), hasNextPage: true }, page([order, order]), page([{ ...order, restaurantId: 2 }]), page([{ ...order, remainingQuantity: 6 }]), page([{ ...order, subtotal: -1 }])]) {
  value = bad; await assert.rejects(api.workspaceOrdersApi.list('1')); cases++
}
value = page([], 0); check((await api.workspaceOrdersApi.list('1')).totalPages, 0)
value = page([], 1, 3); check((await api.workspaceOrdersApi.list('1', { pageNumber: 3 })).pageIndex, 3)
value = detail
check(await api.workspaceOrdersApi.detail('1', 501), detail)
check(last.url, '/restaurants/1/orders/workspace/501')
check(last.init.body, undefined)
value = { ...detail, bill: { totalAmount: null, depositCreditAmount: null, paidAmount: null, remainingAmount: null, hasPendingPayment: false, requiresReview: true } }
check((await api.workspaceOrdersApi.detail('1', 501)).bill.totalAmount, null)
value = { ...detail, bill: null }; check((await api.workspaceOrdersApi.detail('1', 501)).bill, null)
for (const bad of [{ ...detail, order: { ...order, id: 502 } }, { ...detail, order: { ...order, restaurantId: 2 } }, { ...detail, timeZone: 'Invalid/Zone' }, { ...detail, items: [...items, items[0]] }, { ...detail, items: [{ ...items[0], cancelledQuantity: 7 }, ...items.slice(1)] }, { ...detail, order: { ...order, subtotal: 999 } }, { ...detail, cancellationRequest: { ...cancellationRequest, items: [cancellationRequest.items[0], cancellationRequest.items[0]] } }]) {
  value = bad; await assert.rejects(api.workspaceOrdersApi.detail('1', 501)); cases++
}
const restaurants = [{ id: 250, name: 'QA restaurant', branchName: null, timeZone: 'America/New_York' }]
value = page(restaurants, 250, 1, 20)
check((await api.workspaceOrdersApi.restaurants({}, controller.signal)).items[0].id, '250')
check(last.url, '/orders/workspace/restaurants?pageNumber=1&pageSize=20'); check(last.init.signal, controller.signal)
value = page(restaurants, 1, 1, 1)
check((await api.workspaceOrdersApi.restaurants({ restaurantId: 250, pageSize: 1 })).items[0].timeZone, 'America/New_York')
check(last.url, '/orders/workspace/restaurants?pageNumber=1&pageSize=1&restaurantId=250')
value = page([], 0, 1, 1); check((await api.workspaceOrdersApi.restaurants({ restaurantId: 99, pageSize: 1 })).items, [])
value = page(restaurants, 1, 1, 1); await assert.rejects(api.workspaceOrdersApi.restaurants({ restaurantId: 99, pageSize: 1 })); cases++
value = page(restaurants, 1, 1, 100); await api.workspaceOrdersApi.restaurants({ pageSize: 500, search: ' Branch ' }); check(last.url, '/orders/workspace/restaurants?pageNumber=1&pageSize=100&search=Branch')
for (const rid of ['abc', '-1', '0', '1/secret', '9999999999999999999']) { await assert.rejects(api.workspaceOrdersApi.list(rid)); cases++ }
value = [{ id: 7, restaurantId: 1, name: 'Terrace-7', tableNo: 7 }]; check(await api.workspaceOrdersApi.tables('1'), [{ id: 7, name: 'Terrace-7' }])
const sourceOptions = [{ id: 1, code: 'customer', name: 'Customer from server' }, { id: 2, code: 'waiter', name: 'Waiter from server' }]
value = sourceOptions; check(await api.workspaceOrdersApi.sources('1', controller.signal), sourceOptions)
check(last.url, '/restaurants/1/orders/workspace/sources'); check(last.init.signal, controller.signal); check(last.init.cache, 'no-store'); check(last.init.method, undefined)
value = [{ id: 37, code: 'future-source', name: 'Future capability' }]; check(await api.workspaceOrdersApi.sources('1'), value)
value = []; check(await api.workspaceOrdersApi.sources('1'), [])
for (const bad of [null, {}, { items: sourceOptions }, [sourceOptions[0], sourceOptions[0]], [{ ...sourceOptions[0], id: -1 }], [{ ...sourceOptions[0], id: 1.5 }], [{ ...sourceOptions[0], name: '' }], [{ ...sourceOptions[0], code: ' ' }], [{ ...sourceOptions[0], name: null }], [sourceOptions[0], { ...sourceOptions[0], id: 2 }]]) {
  value = bad; await assert.rejects(api.workspaceOrdersApi.sources('1')); cases++
}
for (const sourceId of [3, 4]) { value = page([{ ...order, sourceId }]); check((await api.workspaceOrdersApi.list('1')).items[0].sourceId, sourceId) }
const session = { id: 11, statusId: 7001, openedAt: stamp, closedAt: null }
for (const statusId of [7001, 7002, 7003]) {
  value = { ...detail, session: { ...session, statusId, closedAt: statusId === 7001 ? null : stamp } }
  check((await api.workspaceOrdersApi.detail('1', 501)).session, value.session)
}
value = detail; check(Object.hasOwn(await api.workspaceOrdersApi.detail('1', 501), 'session'), false)
value = { ...detail, order: { ...order, tableSessionId: null }, session: null, bill: null }
check((await api.workspaceOrdersApi.detail('1', 501)).session, null)
for (const bad of [null, [], '7001', { ...session, id: 12 }, { ...session, statusId: 2005 }, { ...session, statusId: 7004 }, { ...session, openedAt: null }, { ...session, openedAt: 'invalid' }, { ...session, closedAt: 'invalid' }]) {
  value = { ...detail, session: bad }; await assert.rejects(api.workspaceOrdersApi.detail('1', 501)); cases++
}
value = { ...detail, order: { ...order, tableSessionId: null }, session }; await assert.rejects(api.workspaceOrdersApi.detail('1', 501)); cases++
for (const [input, expected] of [[undefined, 'unknown'], [null, 'absent'], [session, 'open'], [{ ...session, statusId: 7002 }, 'closed'], [{ ...session, statusId: 7003 }, 'cancelled']]) check(api.workspaceSessionState(input), expected)
const bill = detail.bill
for (const [input, expected] of [
  [null, 'unavailable'], [bill, 'partial'], [{ ...bill, requiresReview: true, hasPendingPayment: true }, 'review'],
  [{ ...bill, totalAmount: null }, 'review'], [{ ...bill, depositCreditAmount: null }, 'review'], [{ ...bill, paidAmount: null }, 'review'], [{ ...bill, remainingAmount: null }, 'review'],
  [{ ...bill, hasPendingPayment: true }, 'pending'], [{ ...bill, totalAmount: 0, remainingAmount: 0, depositCreditAmount: 0, paidAmount: 0 }, 'notRequired'],
  [{ ...bill, totalAmount: 0, remainingAmount: 0, hasPendingPayment: true }, 'pending'],
  [{ ...bill, paidAmount: 0, depositCreditAmount: 0, remainingAmount: 100 }, 'unpaid'],
  [{ ...bill, paidAmount: 0, depositCreditAmount: 10, remainingAmount: 90 }, 'partial'],
  [{ ...bill, paidAmount: 100, depositCreditAmount: 0, remainingAmount: 0 }, 'settled'],
  [{ ...bill, paidAmount: 0, depositCreditAmount: 100, remainingAmount: 0 }, 'settled'],
]) check(api.workspaceSettlementState(input), expected)
for (const role of ['1', '2', '3', '4', '5', '6']) {
  const user = { userId: '42', roleId: role, restaurantId: '1', profiles: [{ restaurantId: '1', roleId: role }], restaurantRoles: [{ restaurantId: '1', roleId: role }], permissions: [] }
  check(api.canAccessAdminModule(user, 'orders', '1'), ['1', '2', '3'].includes(role))
}
const messages = JSON.parse(fs.readFileSync('docs/panel-orders-ui-messages.json', 'utf8'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json', 'utf8'))
  check(Object.keys(messages[language]), Object.keys(messages.az))
  for (const [key, message] of Object.entries(messages[language])) check(catalog[key], message)
}
const stateMessages = JSON.parse(fs.readFileSync('docs/workspace-order-detail-states-ui-messages.json', 'utf8'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json', 'utf8'))
  check(Object.keys(stateMessages[language]), Object.keys(stateMessages.az))
  check(stateMessages[language], Object.fromEntries(Object.entries(catalog).filter(([key]) => key.startsWith('ui.orderDetailState.'))))
}
console.log(`PASS ${cases} workspace orders contract checks: query/date limits, server groups, strict identity/totals, nullable session billing, paged/search/selected restaurant metadata, read-only routes, roles and 3-language handoff`)
