import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let value, last, cases = 0
globalThis.__itemCancelHttp = async (url, init) => { last = { url, init }; return { data: value } }
const result = await build({ stdin: { contents: "export {ecafeApi} from './src/shared/api/ecafeApi';export * from './src/features/orders/orderItemCancellation'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'http-fixture', setup(builder) {
  builder.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' }))
  builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export class ApiError extends Error{};export const httpClient=(...args)=>globalThis.__itemCancelHttp(...args);export const fetchProtectedBlob=()=>{};export const getApiOrigin=()=>"";' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
const check = (a, b) => { assert.deepEqual(a, b); cases++ }
const id = '12345678-1234-4234-9234-123456789012'
const order = { id: 7, restaurantId: 1, tableSessionId: 22, statusId: 2002, canCancel: true, canRequestCancellation: false, cancellationRequest: null,
  items: [{ id: 91, itemId: 5, name: 'Tea', quantity: 4, cancelledQuantity: 1, unitPrice: 5, lineTotal: 15 }, { id: 92, itemId: 5, name: 'Tea with note', quantity: 2, cancelledQuantity: 0, unitPrice: 6, lineTotal: 12 }], subtotal: 27 }
const intent = api.buildItemCancellation(order, '  Mistake  ', [{ orderItemId: 92, quantity: 1 }, { orderItemId: 91, quantity: 2 }], id)
check(intent.body, { requestId: id, reason: 'Mistake', items: [{ orderItemId: 91, quantity: 2 }, { orderItemId: 92, quantity: 1 }] })
for (const quantity of [0, -1, 1.5, 4, NaN, Infinity]) check(api.buildItemCancellation(order, 'Mistake', [{ orderItemId: 91, quantity }], id), null)
for (const items of [[], [{ orderItemId: 5, quantity: 1 }], [{ orderItemId: 91, quantity: 1 }, { orderItemId: 91, quantity: 1 }], Array.from({ length: 101 }, (_, i) => ({ orderItemId: i + 1, quantity: 1 }))]) check(api.buildItemCancellation(order, 'Mistake', items, id), null)
for (const reason of ['ab', 'x'.repeat(501)]) check(api.buildItemCancellation(order, reason, intent.body.items, id), null)
const blank = api.buildItemCancellation(order, '', intent.body.items, id)
check(blank.body.reason, '')
check(api.buildItemCancellation(order, ' \n\t ', intent.body.items, id), blank)
check(api.buildItemCancellation(order, 'Mistake', intent.body.items, 'bad'), null)
check(api.remainingOrderQuantity({ quantity: 4 }), 4)
check(api.remainingOrderQuantity({ quantity: 4, cancelledQuantity: 4 }), 0)
for (const cancelledQuantity of [-1, 5, 1.5, NaN]) check(api.remainingOrderQuantity({ quantity: 4, cancelledQuantity }), 0)
check(api.itemCancellationOutcome(order, intent), null)
const updated = { ...order, items: order.items.map(line => ({ ...line, cancelledQuantity: line.id === 91 ? 3 : 1, lineTotal: line.id === 91 ? 5 : 6 })), subtotal: 11 }
check(api.itemCancellationOutcome(updated, intent), 'cancelled')
for (const patch of [{ id: 8 }, { restaurantId: 2 }, { tableSessionId: 23 }]) check(api.itemCancellationOutcome({ ...updated, ...patch }, intent), null)
const request = { id: 31, reason: 'Mistake', statusId: 1, items: intent.body.items.map(item => ({ ...item, name: 'Tea' })) }
for (const [statusId, outcome] of [[1, 'requested'], [2, 'requested'], [3, 'cancelled'], [4, 'resolved'], [5, 'resolved']]) check(api.itemCancellationOutcome({ ...order, cancellationRequest: { ...request, statusId } }, intent), outcome)
check(api.itemCancellationOutcome({ ...order, cancellationRequest: { ...request, items: null } }, intent), null)
check(api.itemCancellationOutcome({ ...order, cancellationRequest: { ...request, reason: 'Different' } }, intent), null)
check(api.itemCancellationOutcome({ ...order, cancellationRequest: { ...request, items: [request.items[0]] } }, intent), null)
value = updated
const response = await api.ecafeApi.tableSessions.cancelOrderItems('1', 22, 7, { ...intent.body, price: 99, actorId: 42, items: intent.body.items.map(item => ({ ...item, unitPrice: 99 })) })
check(last.url, '/restaurants/1/table-sessions/22/orders/7/cancel-items'); check(last.init.method, 'POST'); check(JSON.parse(last.init.body), intent.body)
check(response.items.map(line => line.cancelledQuantity), [3, 1]); check(response.items.map(line => line.lineTotal), [5, 6]); check(response.subtotal, 11)
check((await api.ecafeApi.customerTableSessions.cancelOrderItems(22, 7, intent.body)).items[0].cancelledQuantity, 3)
check(last.url, '/public/table-sessions/22/orders/7/cancel-items')
value = { ...order, cancellationRequest: request }
check((await api.ecafeApi.customerTableSessions.getOrder(22, 7)).cancellationRequest.items, request.items)
value = { ...order, cancellationRequest: { ...request, reason: '' } }
check(api.itemCancellationOutcome(await api.ecafeApi.customerTableSessions.getOrder(22, 7), blank), 'requested')
check(api.itemCancellationOutcome({ ...order, cancellationRequest: { ...request, reason: 'Mistake' } }, blank), null)
value = { ...order, items: order.items.map(({ cancelledQuantity, ...line }) => line), cancellationRequest: null }
check((await api.ecafeApi.tableSessions.getOrder('1', 22, 7)).items.map(line => line.cancelledQuantity), [0, 0])
value = updated
const kitchen = await api.ecafeApi.kitchen.getCancellationRequest('1', 7)
check(kitchen.items.map(line => line.cancelledQuantity), [3, 1]); check('unitPrice' in kitchen.items[0], false); check('lineTotal' in kitchen.items[0], false)
const memory = new Map(); globalThis.sessionStorage = { getItem: key => memory.get(key) ?? null }
memory.set('intent', JSON.stringify(intent)); check(api.readItemCancellationIntent('intent'), intent)
memory.set('intent', JSON.stringify(blank)); check(api.readItemCancellationIntent('intent'), blank)
for (const raw of ['{', 'null', JSON.stringify({ ...intent, body: { ...intent.body, requestId: 'bad' } }), JSON.stringify({ ...intent, baseline: [] })]) { memory.set('intent', raw); check(api.readItemCancellationIntent('intent'), null) }
delete globalThis.sessionStorage
const messages = JSON.parse(fs.readFileSync('docs/order-item-cancellation-ui-messages.json', 'utf8'))
for (const lang of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`, 'utf8'))
  check(Object.keys(messages[lang]), Object.keys(messages.az))
  for (const [key, text] of Object.entries(messages[lang])) check(catalog[key], text)
}
console.log(`PASS ${cases} item cancellation contract checks`)
