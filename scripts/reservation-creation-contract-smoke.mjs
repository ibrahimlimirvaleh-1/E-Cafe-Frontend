import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, calls = [], result
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
globalThis.__creationHttp = async (url, init) => { calls.push({ url, init }); return { data: result } }
const bundle = await build({ stdin: { contents: "export * from './src/features/reservationCreation/initialSelectionContracts'; export * from './src/features/reservationCreation/initialSelectionApi'; export * from './src/features/reservationCreation/initialSelectionIntent'; export * from './src/features/reservationSelection/selectionDraft'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  b.onResolve({ filter: /\/mappers$/ }, () => ({ path: 'mappers', namespace: 'fixture' }))
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...a)=>globalThis.__creationHttp(...a)' : path === 'mappers' ? 'export const mapMenuItem=(r)=>({...r,image:r.fileUrl||"",price:r.basePrice})' : 'export const i18n={t:key=>key}' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const uuid = '42f570e0-2fae-4cc2-8a13-975dc3851e17', scope = { userId: '42', sessionId: 's1', restaurantId: 1, tableId: 7, reservedAt: '2026-12-13T10:00:00Z', peopleCount: 2 }
const request = { tableId: 7, reservedAt: scope.reservedAt, peopleCount: 2, note: null, acceptsLimitedSeating: false, expectedDepositAmount: 0, preselectionRequestId: uuid, preselectionItems: [{ itemId: 1, quantity: 2, note: 'plain <script>' }] }
check(api.parseInitialSelectionRequest({ ...request, actorUserId: 99, amount: 15 }), request)
check(api.parseInitialSelectionRequest({ ...request, preselectionItems: [{ itemId: 1, quantity: 2, note: '  ' }] }).preselectionItems[0].note, null)
check(api.parseInitialSelectionRequest({ ...request, preselectionRequestId: uuid.toUpperCase() }).preselectionRequestId, uuid)
for (const patch of [{ tableId: 0 }, { reservedAt: '2026-12-13' }, { peopleCount: 0 }, { peopleCount: 101 }, { expectedDepositAmount: -1 }, { expectedDepositAmount: .001 }, { acceptsLimitedSeating: 'true' }, { preselectionRequestId: '' }, { preselectionItems: null }, { preselectionItems: [] }]) rejects(() => api.parseInitialSelectionRequest({ ...request, ...patch }))
for (const quantity of [0, -1, .5, '2', NaN, Infinity, 2147483648]) rejects(() => api.parseInitialSelectionRequest({ ...request, preselectionItems: [{ ...request.preselectionItems[0], quantity }] }))
for (const itemId of [0, -1, '1', .5]) rejects(() => api.parseInitialSelectionRequest({ ...request, preselectionItems: [{ ...request.preselectionItems[0], itemId }] }))
rejects(() => api.parseInitialSelectionRequest({ ...request, preselectionItems: [request.preselectionItems[0], request.preselectionItems[0]] }))
rejects(() => api.parseInitialSelectionRequest({ ...request, preselectionItems: [{ ...request.preselectionItems[0], note: 'a'.repeat(501) }] }))
check(api.parseInitialSelectionRequest({ ...request, preselectionItems: [{ itemId: 1, quantity: 2147483647, note: 'a'.repeat(500) }] }).preselectionItems[0].quantity, 2147483647)
check(api.parseInitialDraftItems([]), []); check(api.parseInitialDraftItems([{ itemId: 1, quantity: 1, note: '  ' }])[0].note, '  ')
const receipt = { reservationId: 208, restaurantId: 1, revision: 1, requestId: uuid }, created = { id: 208, restaurantId: 1, preselectionRevision: 1, preselectionRequestId: uuid }
check(api.parseInitialSelectionReceipt(created, 1, uuid, true), receipt)
check(api.parseInitialSelectionReceipt(receipt, 1, uuid), receipt)
for (const patch of [{ restaurantId: 2 }, { preselectionRevision: null }, { preselectionRequestId: null }, { preselectionRequestId: crypto.randomUUID() }]) rejects(() => api.parseInitialSelectionReceipt({ ...created, ...patch }, 1, uuid, true))
const saved = { reservationId: 208, restaurantId: 1, revision: 1, active: true, mode: 'edit', canCreateSelection: true, canConvertToOrder: false, storageSupported: true, maxNoteLength: 500, readOnlyReasonCode: null, updatedAt: scope.reservedAt, calculableTotal: 6, items: [{ itemId: 1, quantity: 2, note: 'plain <script>', name: 'Meal', initialUnitPrice: 3, excluded: false, lineAmount: 6 }] }
check(api.verifyInitialSelection(saved, receipt, request), saved)
// A persisted initial snapshot must use the same minor-unit precision as the menu/deposit contract.
rejects(() => api.verifyInitialSelection({ ...saved, calculableTotal: 2.002, items: [{ ...saved.items[0], initialUnitPrice: 1.001, lineAmount: 2.002 }] }, receipt, request))
check(api.verifyInitialSelection({ ...saved, calculableTotal: .3, items: [{ ...saved.items[0], quantity: 3, initialUnitPrice: .1, lineAmount: .3 }] }, receipt).calculableTotal, .3)

rejects(() => api.verifyInitialSelection({ ...saved, items: [{ ...saved.items[0], quantity: 1, lineAmount: 3 }], calculableTotal: 3 }, receipt, request))
check(api.verifyInitialSelection({ ...saved, revision: 3 }, { ...receipt, revision: 2 }, request).revision, 3)
rejects(() => api.verifyInitialSelection(saved, { ...receipt, revision: 2 }, request))
check(api.validSelectionDraft(saved, [...request.preselectionItems, { itemId: 2, quantity: 1, note: 'new' }], 500), true)
check(api.validSelectionDraft({ ...saved, mode: 'reduceOnly', canCreateSelection: false }, [...request.preselectionItems, { itemId: 2, quantity: 1, note: 'new' }], 500), false)
const menu = [{ id: 1, name: 'Meals', items: [{ id: 1, name: 'Meal', basePrice: 0, fileUrl: null }] }]
check(api.parseSelectionMenu(menu, 1)[0].price, 0); check(api.parseSelectionMenu(menu, 1)[0].image, '')
rejects(() => api.parseSelectionMenu([{ ...menu[0], items: [{ id: 1, name: 'Meal', price: 3 }] }], 1))
rejects(() => api.parseSelectionMenu([...menu, ...menu], 1))
const signal = new AbortController().signal
result = created; await api.initialSelectionApi.create(1, request, signal); check(calls.at(-1).url, '/restaurants/1/reservations'); check(calls.at(-1).init.skipAuthRefresh, true); check(calls.at(-1).init.sessionEffects, 'none'); check(JSON.parse(calls.at(-1).init.body), request)
result = receipt; await api.initialSelectionApi.lookup(1, uuid, signal); check(calls.at(-1).url, '/restaurants/1/reservations/preselection-requests/' + uuid)
result = saved; await api.initialSelectionApi.verify(receipt, signal, request); check(calls.at(-1).url, '/reservations/208/preselection')
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
globalThis.localStorage = storage(); globalThis.sessionStorage = storage()
api.storeInitialIntent(scope, request); check(api.readInitialIntent(scope), request); check(api.readInitialPointer(scope), uuid)
check(api.readInitialIntent({ ...scope, sessionId: 'other' }), null); check(api.readInitialPointer({ ...scope, userId: 'other' }), null)
check(api.readInitialPointer({ ...scope, restaurantId: 2 }), null); check(api.readInitialPointer({ ...scope, tableId: 8 }), null)
rejects(() => api.storeInitialIntent(scope, { ...request, tableId: 8 })); rejects(() => api.storeInitialIntent(scope, { ...request, preselectionRequestId: crypto.randomUUID() }))
api.clearInitialIntent(scope, crypto.randomUUID()); check(api.readInitialPointer(scope), uuid); api.clearInitialIntent(scope, uuid); check(api.readInitialPointer(scope), null)
for (const l of ['az', 'en', 'ru']) { const handoff = JSON.parse(fs.readFileSync('docs/reservation-preselection-completion-ui-messages.json'))[l], catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json')); check(Object.keys(handoff).length, 41); for (const [key, text] of Object.entries(handoff)) check(catalog[key], text) }
console.log(`PASS ${checks} initial-selection contracts, API guards, replay scope, menu and locale checks`)
