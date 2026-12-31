import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, result, last, calls = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }
const rejects = fn => { assert.throws(fn); checks++ }
globalThis.__selectionHttp = async (url, init) => { last = { url, init }; calls++; if (result instanceof Error) throw result; return { data: result } }
const bundle = await build({ stdin: { contents: `export * from './src/features/reservationSelection/selectionContracts'; export * from './src/features/reservationSelection/selectionDraft'; export * from './src/features/reservationSelection/selectionApi'; export * from './src/features/reservationSelection/selectionIntent'`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...args)=>globalThis.__selectionHttp(...args)' : 'export const i18n={t:key=>key}' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const requestId = '42f570e0-2fae-4cc2-8a13-975dc3851e17'
const items = [{ itemId: 1, name: 'Latte <img onerror=alert(1)>', initialUnitPrice: 7.5, quantity: 3, note: 'Az şəkərli', excluded: false, lineAmount: 22.5 }, { itemId: 2, name: 'Cake', initialUnitPrice: 9, quantity: 1, note: '<script>plain</script>', excluded: true, lineAmount: null }]
const selection = { reservationId: 208, restaurantId: 1, revision: 3, active: true, mode: 'reduceOnly', storageSupported: true, canCreateSelection: false, canConvertToOrder: false, maxNoteLength: 500, readOnlyReasonCode: null, items, calculableTotal: 22.5, updatedAt: '2026-12-09T10:00:00Z' }
check(api.parseSelection(selection, 1, 208), selection)
check(api.parseSelection({ ...selection, revision: 0, mode: 'readOnly', items: [], calculableTotal: 0, updatedAt: null }, 1, 208).revision, 0)
for (const patch of [{ restaurantId: 2 }, { reservationId: 209 }, { revision: -1 }, { revision: 0 }, { revision: Number.MAX_SAFE_INTEGER + 1 }, { mode: 'future' }, { active: false }, { storageSupported: false }, { canCreateSelection: true }, { canConvertToOrder: true }, { maxNoteLength: 0 }, { calculableTotal: 0 }, { updatedAt: '2026-12-09' }, { items: [...items, items[0]] }, { items: null }]) rejects(() => api.parseSelection({ ...selection, ...patch }, 1, 208))
for (const patch of [{ itemId: 0 }, { quantity: 0 }, { quantity: 1.5 }, { quantity: 2147483648 }, { initialUnitPrice: -1 }, { lineAmount: 7 }, { note: {} }, { excluded: true }, { name: '' }]) rejects(() => api.parseSelection({ ...selection, items: [{ ...items[0], ...patch }] }, 1, 208))
const draft = api.draftFromSelection(selection)
check(api.validSelectionDraft(selection, draft, 500), true)
check(api.selectionDraftChanged(selection, draft), false)
check(api.validSelectionDraft(selection, [], 500), true)
check(api.validSelectionDraft(selection, [{ ...draft[0], quantity: 2 }], 500), true)
check(api.validSelectionDraft(selection, [{ ...draft[0], quantity: 4 }], 500), false)
check(api.validSelectionDraft(selection, [{ ...draft[0], note: 'new' }], 500), false)
check(api.validSelectionDraft(selection, [...draft, { itemId: 3, quantity: 1, note: null }], 500), false)
check(api.validSelectionDraft(selection, [draft[1], { ...draft[1] }], 500), false)
check(api.validSelectionDraft(selection, [{ ...draft[1], quantity: 2 }], 500), false)
check(api.validSelectionDraft(selection, [{ ...draft[1], note: null }], 500), false)
const reduced = { ...selection, items: [{ ...items[0], quantity: 1, lineAmount: 7.5 }] }
check(api.validSelectionDraft(reduced, [{ ...draft[0], quantity: 3 }], 500), false)
for (const quantity of [0, -1, .5, NaN, Infinity, '1']) check(api.validSelectionDraft(selection, [{ ...draft[0], quantity }], 500), false)
check(api.validSelectionDraft({ ...selection, mode: 'readOnly' }, [], 500), false)
check(api.validSelectionDraft({ ...selection, active: false }, [], 500), false)
check(api.validSelectionDraft({ ...selection, mode: 'edit' }, [{ ...draft[0], note: 'a'.repeat(501) }], 500), false)
const write = { requestId, expectedRevision: 3, items: [{ itemId: 1, quantity: 2, note: 'Az şəkərli' }] }
check(api.parseSelectionWrite({ ...write, requestId: requestId.toUpperCase() }).requestId, requestId)
check(api.parseSelectionWrite({ ...write, items: [{ itemId: 1, quantity: 2, note: '  ' }] }).items[0].note, null)
for (const patch of [{ requestId: '' }, { requestId: '00000000-0000-0000-0000-000000000000' }, { expectedRevision: 0 }, { items: [{ itemId: 0, quantity: 1, note: null }] }, { items: [...write.items, ...write.items] }]) rejects(() => api.parseSelectionWrite({ ...write, ...patch }))
const receipt = { requestId, appliedRevision: 3, selection }
check(api.parseSelectionReceipt(receipt, 1, 208, requestId), receipt)
check(api.parseSelectionReceipt({ ...receipt, requestId: requestId.toUpperCase() }, 1, 208, requestId).requestId, requestId)
check(api.parseSelectionReceipt({ ...receipt, appliedRevision: 2 }, 1, 208, requestId).selection.revision, 3)
rejects(() => api.parseSelectionReceipt({ ...receipt, appliedRevision: 4 }, 1, 208, requestId))
rejects(() => api.parseSelectionReceipt(receipt, 1, 208, 'different'))
result = selection
await api.selectionApi.get(1, 208, 'customer'); check(last.url, '/reservations/208/preselection'); check(last.init.cache, 'no-store'); check(last.init.sessionEffects, 'none')
await api.selectionApi.get(1, 208, 'restaurant'); check(last.url, '/restaurants/1/reservations/208/preselection')
result = receipt; await assert.rejects(() => api.selectionApi.update(1, 208, write)); checks++
result = { ...receipt, appliedRevision: 5, selection: { ...selection, revision: 5 } }; await assert.rejects(() => api.selectionApi.update(1, 208, write)); checks++
result = { ...receipt, appliedRevision: 4, selection: { ...selection, revision: 4 } }; await api.selectionApi.update(1, 208, write); check(last.init.skipAuthRefresh, true); check(last.init.method, 'PUT'); check(JSON.parse(last.init.body), write)
result = { ...receipt, appliedRevision: 4, selection: { ...selection, revision: 7 } }; check((await api.selectionApi.update(1, 208, write)).selection.revision, 7)
await api.selectionApi.recover(1, 208, requestId); check(last.url, `/reservations/208/preselection/requests/${requestId}`); check(last.init.method, undefined)
const history = { items: [{ revision: 3, requestId, changedAt: selection.updatedAt, items: items.map(({ itemId, name, initialUnitPrice, quantity, note }) => ({ itemId, name, initialUnitPrice, quantity, note })) }], totalCount: 1, pageIndex: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
check(api.parseSelectionHistory(history), history)
result = history; await api.selectionApi.history(1, 208, 'restaurant', 2); check(last.url, '/restaurants/1/reservations/208/preselection/history?pageIndex=2&pageSize=20')
const aborted = new AbortController(); aborted.abort(); const count = calls
await assert.rejects(() => api.selectionApi.get(1, 208, 'customer', aborted.signal)); checks++; check(calls, count)
const storage = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } }
globalThis.localStorage = storage(); globalThis.sessionStorage = storage()
const scope = { userId: '42', sessionId: 's1', restaurantId: 1, reservationId: 208 }
api.storeSelectionIntent(scope, write); check(api.readSelectionPointer(scope), requestId); check(api.readSelectionIntent(scope), write)
check(api.readSelectionIntent({ ...scope, sessionId: 's2' }), null); check(api.readSelectionPointer({ ...scope, userId: '43' }), null); check(api.readSelectionPointer({ ...scope, restaurantId: 2 }), null)
api.clearSelectionIntent(scope, 'other'); check(api.readSelectionPointer(scope), requestId); api.clearSelectionIntent(scope, requestId); check(api.readSelectionPointer(scope), null)
const submitted = { ...write, items: [...write.items, { itemId: 3, quantity: 4, note: 'New product note' }] }
api.storeSelectionIntent(scope, submitted)
api.rememberSelectionPackageRejection(scope, requestId)
check(api.archiveRejectedSelectionIntent(scope, '77f570e0-2fae-4cc2-8a13-975dc3851e17'), null)
check(api.archiveRejectedSelectionIntent({ ...scope, sessionId: 's2' }, requestId), null)
const setSessionValue = globalThis.sessionStorage.setItem
globalThis.sessionStorage.setItem = () => {}
rejects(() => api.archiveRejectedSelectionIntent(scope, requestId))
check(api.readSelectionPointer(scope), requestId)
check(api.readSelectionIntent(scope), submitted)
check(api.hasSelectionPackageRejection(scope, requestId), true)
globalThis.sessionStorage.setItem = setSessionValue
check(api.archiveRejectedSelectionIntent(scope, requestId), submitted.items)
api.clearSelectionIntent(scope, requestId)
check(api.readSelectionIntent(scope), null); check(api.readSelectionPointer(scope), null)
check(api.hasSelectionPackageRejection(scope, requestId), false)
check(api.readSelectionDraftArchive(scope), submitted.items)
for (const patch of [{ userId: '43' }, { sessionId: 's2' }, { restaurantId: 2 }, { reservationId: 209 }]) {
  check(api.readSelectionDraftArchive({ ...scope, ...patch }), null)
}
for (const language of ['az', 'en', 'ru']) { const handoff = JSON.parse(fs.readFileSync('docs/reservation-selection-storage-ui-messages.json'))[language]; const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`)); for (const [k, v] of Object.entries(handoff)) check(catalog[k], v) }
const panel = fs.readFileSync('src/features/reservationSelection/ReservationSelectionPanel.tsx', 'utf8')
for (const forbidden of ['dangerouslySetInnerHTML', 'window.location.reload', 'simulate', 'sendToKitchen']) check(panel.includes(forbidden), false)
console.log(`PASS ${checks} reservation-selection contract, draft, recovery, scope, history and locale checks`)
