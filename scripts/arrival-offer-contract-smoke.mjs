import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, response, last, calls = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }
const bad = fn => { assert.throws(fn); checks++ }
globalThis.__arrivalHttp = async (url, init) => { last = { url, init }; calls++; if (response instanceof Error) throw response; return { data: response } }
const bundle = await build({ stdin: { contents: `export * from './src/features/arrivalOffer/arrivalOfferContracts'; export * from './src/features/arrivalOffer/arrivalOfferReceiptContracts'; export * from './src/features/arrivalOffer/arrivalOfferApi'; export * from './src/features/arrivalOffer/arrivalOfferIntent'; export * from './src/features/arrivalOffer/arrivalOfferMessages'; export {ApiError} from './src/shared/api/httpClient'`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? `export const httpClient=(...args)=>globalThis.__arrivalHttp(...args);export class ApiError extends Error {constructor(message,statusCode,details=[],code){super(message);this.statusCode=statusCode;this.code=code}}` : 'export const i18n={t:key=>key}' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const scope = { userId: '42', sessionId: 'synthetic', restaurantId: 1, reservationId: 208 }
const qid = '42f570e0-2fae-4cc2-8a13-975dc3851e17', cid = '77f570e0-2fae-4cc2-8a13-975dc3851e17'
const line = (itemId, quantity, initialUnitPrice, currentUnitPrice, availability = 'available') => ({ itemId, name: 'Item ' + itemId, currentName: availability === 'notOnSale' ? null : 'Current ' + itemId, quantity, note: '<b>plain</b>', initialUnitPrice, currentUnitPrice, availability, excludedByCustomer: false, included: availability === 'available', lineAmount: availability === 'available' ? quantity * currentUnitPrice : null })
const offer = { id: 11, revision: 2, selectionRevision: 3, createdAt: '2026-12-10T10:00:00Z', termsCurrent: true, items: [line(1, 2, 6, 7), line(2, 1, 11, 10), line(3, 1, 9, 9, 'unavailable'), line(4, 1, 5, 5)], total: 29, initialIncludedTotal: 28, priceDifference: 1 }
const context = { restaurantId: 1, reservationId: 208, selectionRevision: 3, arrivalConfirmed: true, available: true, canRequestQuote: true, canConsent: true, canConvertToOrder: false, unavailableReasonCode: null, offer, consent: null, consentCurrent: false }
const quoteBody = { requestId: qid, expectedSelectionRevision: 3, expectedOfferRevision: 1, excludedItemIds: [] }
const consentBody = { requestId: cid, offerId: 11, expectedOfferRevision: 2, accepted: true }
const consent = { id: 21, requestId: cid, offerId: 11, offerRevision: 2, selectionRevision: 3, acceptedAt: '2026-12-10T10:01:00Z', actorUserId: 42, total: 29, items: offer.items.filter(l => l.included).map(l => ({ itemId: l.itemId, name: l.currentName, quantity: l.quantity, note: l.note, unitPrice: l.currentUnitPrice, lineAmount: l.lineAmount })) }
const qr = { requestId: qid, appliedOfferId: 11, appliedOfferRevision: 2, context }
const cr = { requestId: cid, consent, context: { ...context, canConsent: false, consent, consentCurrent: true } }
check(api.parseArrivalOffer(offer), offer); check(api.parseArrivalContext(context, 1, 208), context); check(api.parseArrivalConsent(consent), consent)
for (const patch of [{ restaurantId: 2 }, { reservationId: 209 }, { selectionRevision: 0 }, { arrivalConfirmed: false }, { available: false }, { canConvertToOrder: true }, { consentCurrent: true }, { offer: null }, { canConsent: 'true' }]) bad(() => api.parseArrivalContext({ ...context, ...patch }, 1, 208))
for (const patch of [{ revision: 0 }, { revision: Number.MAX_SAFE_INTEGER + 1 }, { id: 0 }, { total: 28 }, { initialIncludedTotal: 37 }, { priceDifference: -1 }, { createdAt: '2026-12-10' }, { items: [...offer.items, offer.items[0]] }]) bad(() => api.parseArrivalOffer({ ...offer, ...patch }))
for (const patch of [{ itemId: 0 }, { quantity: 0 }, { quantity: 2147483648 }, { currentUnitPrice: -1 }, { included: false }, { currentName: null }, { lineAmount: 7 }, { availability: 'future' }, { excludedByCustomer: true }]) bad(() => api.parseArrivalOffer({ ...offer, items: [{ ...offer.items[0], ...patch }] }))
const removed = { ...offer.items[2], availability: 'notOnSale', currentName: null, currentUnitPrice: null }
check(api.parseArrivalOffer({ ...offer, items: offer.items.map(l => l.itemId === 3 ? removed : l) }).items[2].availability, 'notOnSale')
bad(() => api.parseArrivalOffer({ ...offer, items: offer.items.map(l => l.itemId === 3 ? { ...l, lineAmount: 0 } : l) }))
const empty = { ...context, offer: { ...offer, items: offer.items.map(l => ({ ...l, excludedByCustomer: true, included: false, lineAmount: null })), total: 0, initialIncludedTotal: 0, priceDifference: 0 }, canConsent: false, unavailableReasonCode: 'ProductOfferEmpty' }
check(api.parseArrivalContext(empty, 1, 208).offer.total, 0)
const noA = { ...context, selectionRevision: 0, arrivalConfirmed: false, available: false, canConsent: false, canRequestQuote: false, offer: null }
check(api.parseArrivalContext(noA, 1, 208), noA)
// Contradictory current state and receipts must fail closed before intent recovery can succeed.
for (const patch of [
  { available: false, canRequestQuote: false },
  { selectionRevision: 4 },
  { canConsent: true },
]) bad(() => api.parseArrivalContext({ ...cr.context, ...patch }, 1, 208))
bad(() => api.parseArrivalQuoteReceipt({ ...qr, context: { ...context, offer: null, canConsent: false } }, 1, 208, quoteBody))
bad(() => api.parseArrivalConsentReceipt({ ...cr, context: { ...context, offer: null, canConsent: false } }, 1, 208, consentBody, '42', offer))
bad(() => api.parseArrivalConsentReceipt({ ...cr, context: { ...cr.context, consent: { ...consent, acceptedAt: '2026-12-10T10:02:00Z' } } }, 1, 208, consentBody, '42', offer))
response = { ...cr.context, consent: { ...consent, actorUserId: 84 } }
await assert.rejects(() => api.arrivalOfferApi.get(scope, 'customer')); checks++
bad(() => api.parseArrivalOffer({ ...offer, items: offer.items.map(l => l.itemId === 3 ? { ...l, availability: 'notOnSale', currentName: null, currentUnitPrice: 9 } : l) }))
bad(() => api.parseArrivalOffer({ ...offer, total: 29.000001 }))
check(api.parseArrivalQuoteRequest({ ...quoteBody, excludedItemIds: [4, 1], requestId: qid.toUpperCase() }).excludedItemIds, [1, 4])
for (const patch of [{ requestId: 'bad' }, { expectedOfferRevision: -1 }, { expectedSelectionRevision: 0 }, { excludedItemIds: [1, 1] }, { excludedItemIds: [0] }]) bad(() => api.parseArrivalQuoteRequest({ ...quoteBody, ...patch }))
for (const patch of [{ accepted: false }, { accepted: 'true' }, { offerId: 0 }, { expectedOfferRevision: 0 }]) bad(() => api.parseArrivalConsentRequest({ ...consentBody, ...patch }))
check(api.parseArrivalQuoteReceipt(qr, 1, 208, quoteBody), qr)
bad(() => api.parseArrivalQuoteReceipt({ ...qr, appliedOfferRevision: 3 }, 1, 208, quoteBody))
bad(() => api.parseArrivalQuoteReceipt({ ...qr, appliedOfferId: 12 }, 1, 208, quoteBody))
bad(() => api.parseArrivalQuoteReceipt(qr, 1, 208, { ...quoteBody, excludedItemIds: [1] }))
const later = { ...context, offer: { ...offer, id: 12, revision: 3 } }
check(api.parseArrivalQuoteReceipt({ ...qr, context: later }, 1, 208, quoteBody).context.offer.revision, 3)
check(api.parseArrivalConsentReceipt(cr, 1, 208, consentBody, '42', offer), cr)
check(api.parseArrivalConsentReceipt({ ...cr, context: { ...later, consent, consentCurrent: false } }, 1, 208, consentBody, '42', offer).context.consentCurrent, false)
for (const patch of [{ offerId: 12 }, { offerRevision: 3 }, { actorUserId: 43 }, { total: 28 }, { items: [] }, { items: consent.items.map((l, i) => i ? l : { ...l, name: 'Initial wrong name' }) }]) bad(() => api.parseArrivalConsentReceipt({ ...cr, consent: { ...consent, ...patch } }, 1, 208, consentBody, '42', offer))
bad(() => api.parseArrivalContext({ ...cr.context, offer: { ...offer, termsCurrent: false } }, 1, 208))
const history = { items: [{ consent, isCurrent: true }], pageIndex: 1, totalPages: 1, totalCount: 1, hasPreviousPage: false, hasNextPage: false }
check(api.parseArrivalConsentHistory(history), history)
response = context; await api.arrivalOfferApi.get(scope, 'customer'); check(last.url, '/reservations/208/arrival-offer'); check(last.init.cache, 'no-store'); check(last.init.sessionEffects, 'none')
await api.arrivalOfferApi.get(scope, 'restaurant'); check(last.url, '/restaurants/1/reservations/208/arrival-offer')
await api.arrivalOfferApi.get(scope, 'waiter'); check(last.url, '/restaurants/1/service/reservations/208/arrival-offer')
response = qr; await api.arrivalOfferApi.quote(scope, quoteBody); check(last.init.method, 'POST'); check(last.init.skipAuthRefresh, true); check(JSON.parse(last.init.body), quoteBody)
await api.arrivalOfferApi.recoverQuote(scope, quoteBody); check(last.url, `/reservations/208/arrival-offer/quotes/requests/${qid}`); check(last.init.method, undefined)
response = cr; await api.arrivalOfferApi.consent(scope, consentBody, offer); check(last.url, '/reservations/208/arrival-offer/consents'); check(last.init.skipAuthRefresh, true); check(JSON.parse(last.init.body), consentBody)
await api.arrivalOfferApi.recoverConsent(scope, consentBody, offer); check(last.url, `/reservations/208/arrival-offer/consents/requests/${cid}`)
response = history; await api.arrivalOfferApi.history(scope, 'restaurant', 2); check(last.url, '/restaurants/1/reservations/208/arrival-offer/consents/history?pageIndex=2&pageSize=20')
// The owning actor is checked in all customer read/recovery paths; restaurant readers are not the customer.
response = { ...cr.context, consent: { ...consent, actorUserId: 84 } }
await assert.rejects(() => api.arrivalOfferApi.get(scope, 'customer')); checks++
await api.arrivalOfferApi.get({ ...scope, userId: '999' }, 'restaurant'); checks++
response = { ...qr, context: { ...cr.context, consent: { ...consent, actorUserId: 84 } } }
await assert.rejects(() => api.arrivalOfferApi.quote(scope, quoteBody)); checks++
await assert.rejects(() => api.arrivalOfferApi.recoverQuote(scope, quoteBody)); checks++
response = { ...history, items: [{ consent: { ...consent, actorUserId: 84 }, isCurrent: true }] }
await assert.rejects(() => api.arrivalOfferApi.history(scope, 'customer', 1)); checks++
const newerConsent = { ...consent, id: 22, requestId: '88f570e0-2fae-4cc2-8a13-975dc3851e17', offerId: 12, offerRevision: 3 }
check(api.parseArrivalConsentReceipt({ ...cr, context: { ...later, consent: newerConsent, consentCurrent: true, canConsent: false } }, 1, 208, consentBody, '42', offer).consent.id, consent.id)
const controller = new AbortController(); controller.abort(); const before = calls; await assert.rejects(() => api.arrivalOfferApi.get(scope, 'customer', controller.signal)); checks++; check(calls, before)
const storage = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } }
globalThis.localStorage = storage(); globalThis.sessionStorage = storage()
const intent = { kind: 'consent', body: consentBody, review: offer }
api.storeArrivalIntent(scope, intent); check(api.readArrivalPointer(scope), { kind: 'consent', body: consentBody }); check(api.readArrivalIntent(scope), intent)
check(api.readArrivalIntent({ ...scope, sessionId: 'new' }), null); check(api.readArrivalPointer({ ...scope, userId: '84' }), null); check(api.readArrivalPointer({ ...scope, restaurantId: 2 }), null)
bad(() => api.storeArrivalIntent(scope, { kind: 'quote', body: quoteBody })); api.clearArrivalIntent(scope, 'different'); check(api.readArrivalPointer(scope).body.requestId, cid); api.clearArrivalIntent(scope, cid); check(api.readArrivalPointer(scope), null)
for (const [name, number] of [['ProductOfferChanged', 5150], ['ProductOfferRequestConflict', 5151], ['ProductOfferAlreadyConsented', 5154]]) { check(api.arrivalOfferErrorCode(new api.ApiError('', 409, [], name)), name); check(api.arrivalOfferErrorCode(new api.ApiError('', 409, [], String(number))), name) }
for (const language of ['az', 'en', 'ru']) { const h = JSON.parse(fs.readFileSync('docs/reservation-arrival-offer-ui-messages.json'))[language], c = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`)); for (const[k, v] of Object.entries(h)) check(c[k], v) }
for (const file of ['ArrivalOfferEntry.tsx', 'ArrivalOfferRows.tsx', 'useArrivalOfferController.ts']) { const source = fs.readFileSync('src/features/arrivalOffer/' + file, 'utf8'); for (const forbidden of ['dangerouslySetInnerHTML', 'window.location.reload', 'setInterval', 'sendToKitchen', 'inventory.', 'payments.']) check(source.includes(forbidden), false) }
console.log(`PASS ${checks} arrival offer DTO, exact consent, receipt/current-state separation, recovery, scope, payload and locale checks`)
