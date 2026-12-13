import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, response, last, calls = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, bad = f => { assert.throws(f); checks++ }
globalThis.__conversionHttp = async (url, init) => { last = { url, init }; calls++; if (response instanceof Error) throw response; return { data: response } }
const bundle = await build({ stdin: { contents: `export * from './src/features/orderConversion/conversionContracts';export * from './src/features/orderConversion/conversionApi';export * from './src/features/orderConversion/conversionIntent'`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...args)=>globalThis.__conversionHttp(...args)' : 'export const i18n={t:key=>key}' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const rid = '42f570e0-2fae-4cc2-8a13-975dc3851e17', other = '77f570e0-2fae-4cc2-8a13-975dc3851e17'
const scope = { userId: '42', sessionId: 'synthetic', restaurantId: 1, reservationId: 208 }
const items = [{ itemId: 1, name: 'Current Latte', quantity: 2, note: '<b>plain customer note</b>', unitPrice: 7, lineAmount: 14 }, { itemId: 2, name: 'Sandwich', quantity: 1, note: null, unitPrice: 10, lineAmount: 10 }]
const accepted = { id: 21, requestId: other, offerId: 11, offerRevision: 2, selectionRevision: 3, acceptedAt: '2026-12-11T10:00:00Z', actorUserId: 84, total: 24, items }
const body = { requestId: rid, expectedTableSessionId: 55, expectedSelectionRevision: 3, offerId: 11, expectedOfferRevision: 2, consentId: 21 }
const order = { id: 1048, restaurantId: 1, tableId: 7, tableSessionId: 55, reservationId: 208, waiterUserId: 42, sourceId: 2, statusId: 2001, openedAt: '2026-12-11T10:01:00Z', sentToKitchenAt: null, cancelledAt: null, subtotal: 24, items: items.map((l, i) => ({ ...l, id: i + 100, cancelledQuantity: 0, lineTotal: l.lineAmount })) }
const converted = { id: 31, reservationId: 208, requestId: rid, createdAt: order.openedAt, actorUserId: 42, tableSessionId: 55, accepted, order }
const context = { restaurantId: 1, reservationId: 208, tableSessionId: 55, canConvert: true, unavailableReasonCode: null, candidateConsent: accepted, conversion: null, canSendToKitchen: false }
const saved = { ...context, canConvert: false, unavailableReasonCode: 'ConversionAlreadyExists', candidateConsent: null, conversion: converted, canSendToKitchen: true }
const receipt = { requestId: rid, isReplay: false, context: saved }
check(api.parseConversionRequest({ ...body, price: 1, items: [], note: 'must not send' }), body)
check(api.parseConversionContext(context, 1, 208), context)
check(api.parseConversionContext(saved, 1, 208).conversion.order.items[0].note, items[0].note)
check(api.parseConversionReceipt(receipt, 1, 208, body, '42').isReplay, false)
for (const patch of [{ requestId: '' }, { requestId: '00000000-0000-0000-0000-000000000000' }, { expectedTableSessionId: 0 }, { expectedSelectionRevision: 0 }, { expectedSelectionRevision: 9007199254740992 }, { expectedOfferRevision: -1 }, { offerId: 0 }, { consentId: 0 }]) bad(() => api.parseConversionRequest({ ...body, ...patch }))
for (const patch of [{ restaurantId: 2 }, { reservationId: 209 }, { canConvert: 'yes' }, { canSendToKitchen: true }, { candidateConsent: null }, { tableSessionId: null }]) bad(() => api.parseConversionContext({ ...context, ...patch }, 1, 208))
for (const patch of [{ canConvert: true }, { candidateConsent: accepted }, { tableSessionId: 56 }]) bad(() => api.parseConversionContext({ ...saved, ...patch }, 1, 208))
for (const patch of [{ restaurantId: 2 }, { reservationId: 209 }, { tableSessionId: 56 }, { sourceId: 1 }, { waiterUserId: null }, { id: 0 }, { items: [] }, { subtotal: 25 }, { subtotal: 24.001 }, { openedAt: '2026-12-11' }]) bad(() => api.parseConversionContext({ ...saved, conversion: { ...converted, order: { ...order, ...patch } } }, 1, 208))
for (const patch of [{ name: 'Repriced name' }, { unitPrice: 8, lineTotal: 16 }, { quantity: 1, lineTotal: 7 }, { cancelledQuantity: 3 }, { note: 'changed' }, { lineTotal: 13 }]) bad(() => api.parseConversionContext({ ...saved, conversion: { ...converted, order: { ...order, items: order.items.map((l, i) => i ? l : { ...l, ...patch }) } } }, 1, 208))
for (const patch of [{ requestId: other }, { isReplay: 'true' }, { context: { ...context, conversion: null } }]) bad(() => api.parseConversionReceipt({ ...receipt, ...patch }, 1, 208, body, '42'))
for (const key of ['expectedTableSessionId', 'expectedSelectionRevision', 'offerId', 'expectedOfferRevision', 'consentId']) bad(() => api.parseConversionReceipt(receipt, 1, 208, { ...body, [key]: body[key] + 1 }, '42'))
bad(() => api.parseConversionReceipt(receipt, 1, 208, body, '999'))
bad(() => api.parseConversionContext(context, 1, 208, '42'))
bad(() => api.parseConversionContext(saved, 1, 208, '42'))
check(api.parseConversionContext(saved, 1, 208, '84').conversion.accepted.actorUserId, 84)
// A different request can recover the canonical historical binding without pretending to have created it.
check(api.parseConversionReceipt({ ...receipt, requestId: other, isReplay: true }, 1, 208, { ...body, requestId: other, consentId: 999 }, '999').context.conversion.requestId, rid)
bad(() => api.parseConversionReceipt({ ...receipt, isReplay: true }, 1, 208, { ...body, consentId: 999 }, '42'))
// Canonical binding identity stays exact even when kitchen send is unavailable.
for (const tableSessionId of [null, 56]) bad(() => api.parseConversionContext({ ...saved, tableSessionId, canSendToKitchen: false }, 1, 208))
check(api.parseConversionContext({ ...saved, canSendToKitchen: false }, 1, 208).tableSessionId, 55)
const cancelled = { ...order, statusId: 2007, cancelledAt: '2026-12-11T10:02:00Z', subtotal: 0, items: order.items.map(l => ({ ...l, cancelledQuantity: l.quantity, lineTotal: 0 })) }
const cancelledContext = { ...saved, canSendToKitchen: false, conversion: { ...converted, order: cancelled } }
check(api.parseConversionContext(cancelledContext, 1, 208).conversion.accepted.total, 24)
check(api.parseConversionContext(cancelledContext, 1, 208).conversion.order.subtotal, 0)
bad(() => api.parseConversionContext({ ...cancelledContext, canSendToKitchen: true }, 1, 208))
const freeItems = items.map(l => ({ ...l, unitPrice: 0, lineAmount: 0 }))
check(api.parseConversionContext({ ...context, candidateConsent: { ...accepted, total: 0, items: freeItems } }, 1, 208).canConvert, true)
bad(() => api.parseConversionContext({ ...context, candidateConsent: { ...accepted, total: 0, items: [] } }, 1, 208))
check(api.parseConversionContext({ ...context, canConvert: false, candidateConsent: null, tableSessionId: null, unavailableReasonCode: 'ConversionUnavailable' }, 1, 208).tableSessionId, null)
const signal = new AbortController().signal
response = context; await api.conversionApi.get(scope, 'waiter', signal); check(last.url, '/restaurants/1/service/reservations/208/order-conversion'); check(last.init.cache, 'no-store'); check(last.init.sessionEffects, 'none')
await api.conversionApi.get(scope, 'restaurant', signal); check(last.url, '/restaurants/1/reservations/208/order-conversion')
await api.conversionApi.get({ ...scope, userId: '84' }, 'customer', signal); check(last.url, '/reservations/208/order-conversion')
response = receipt; await api.conversionApi.create(scope, body, signal); check(last.init.method, 'POST'); check(last.init.skipAuthRefresh, true); check(last.init.sessionEffects, 'none'); check(JSON.parse(last.init.body), body)
await api.conversionApi.recover(scope, body, signal); check(last.url, '/restaurants/1/service/reservations/208/order-conversion/requests/' + rid); check(last.init.method, undefined)
response = { ...order, sentToKitchenAt: '2026-12-11T10:02:00Z' }; await api.conversionApi.send(scope, converted, signal); check(last.url, '/restaurants/1/table-sessions/55/orders/1048/send-to-kitchen'); check(last.init.body, undefined); check(last.init.skipAuthRefresh, true)
response = order; await assert.rejects(() => api.conversionApi.send(scope, converted, signal)); checks++
const abort = new AbortController(); abort.abort(); const before = calls; await assert.rejects(() => api.conversionApi.get(scope, 'waiter', abort.signal)); checks++; check(calls, before)
const values = new Map(); globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
api.storeConversionIntent(scope, body); check(api.readConversionIntent(scope), body); check(api.readConversionIntent({ ...scope, userId: '84' }), null); check(api.readConversionIntent({ ...scope, restaurantId: 2 }), null)
bad(() => api.storeConversionIntent(scope, { ...body, requestId: other })); api.clearConversionIntent(scope, other); check(api.readConversionIntent(scope), body); api.clearConversionIntent(scope, rid); check(api.readConversionIntent(scope), null)
for (const language of ['az', 'en', 'ru']) { const h = JSON.parse(fs.readFileSync('docs/reservation-order-conversion-ui-messages.json'))[language], c = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`)); for (const [k, v] of Object.entries(h)) check(c[k], v) }
for (const file of ['OrderConversionEntry.tsx', 'ConversionPanel.tsx', 'ConversionTerms.tsx', 'ConversionReview.tsx', 'useOrderConversion.ts']) { const source = fs.readFileSync('src/features/orderConversion/' + file, 'utf8'); for (const forbidden of ['dangerouslySetInnerHTML', 'window.location.reload', 'setInterval', 'payments.', 'inventory.', 'preselectionItems']) check(source.includes(forbidden), false) }
check(fs.readFileSync('src/shared/auth/authz.ts', 'utf8').includes("'RecordReservationArrival'"), false)
console.log(`PASS ${checks} conversion contracts: exact accepted terms, canonical replay/cancelled history, scopes, payload/recovery, separate send and locales`)
