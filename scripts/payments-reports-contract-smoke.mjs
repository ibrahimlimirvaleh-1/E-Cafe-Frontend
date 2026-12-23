import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'

const source = buildSync({ entryPoints: ['src/features/paymentsReports/paymentMoney.ts'], bundle: true, write: false, platform: 'node', format: 'cjs' }).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', source)(module, module.exports)
const { parsePaymentMoney: parse, paymentMoneyText: text, formatPaymentMoney: format, paymentEntryAmounts: amounts } = module.exports
let checks = 0
const check = (actual, expected, why) => { assert.deepEqual(actual, expected, why); checks++ }
for (const [input, expected] of [['0', 0n], ['11', 1100n], [' 30,00 ', 3000n], ['0.01', 1n], ['001.2', 120n], ['9007199254740993.99', 900719925474099399n]]) check(parse(input), expected)
for (const input of ['', '-1', '+1', '1e2', 'NaN', 'Infinity', '1.001', '1,234.56', '1.2.3']) check(parse(input), null)
for (const value of [0n, 1n, 11n, 1100n, 3000n, 900719925474099399n]) check(parse(text(value)), value, 'Exact minor-unit round trip without floating point')
const cash = { method: 'cash', cash: '', received: '50', cashConfirmed: true, posConfirmed: false }
const a = amounts(1100n, cash)
check(a.change, 3900n); check(a.recorded, 1100n); check(a.valid, true)
const split = { method: 'split', cash: '30', received: '50', cashConfirmed: true, posConfirmed: false }
const partial = amounts(10000n, split)
check(partial.plannedCard, 7000n); check(partial.change, 2000n); check(partial.cash, 3000n); check(partial.card, 0n); check(partial.recorded, 3000n)
const full = amounts(10000n, { ...split, posConfirmed: true })
check(full.recorded, 10000n); check(full.valid, true)
check(amounts(10000n, { ...split, cash: '100.01' }).valid, false)
check(amounts(10000n, { ...split, cash: '30.001' }).valid, false)
check(amounts(10000n, { ...split, received: '29.99' }).valid, false)
check(amounts(0n, cash).valid, false)
check(amounts(1100n, { ...cash, cashConfirmed: false }).recorded, 0n)
const card = amounts(7000n, { ...cash, method: 'card', posConfirmed: true })
check(card.recorded, 7000n); check(card.cash, 0n); check(card.received, null)
for (const locale of ['az', 'en', 'ru']) {
  const small = format(-1n, locale, 'AZN')
  check(small.includes('-'), true, 'Negative one cent is not silently shown positive')
  check(format(123n, locale, 'AZN').includes(locale === 'en' ? '1.23' : '1,23'), true)
  check(format(900719925474099399n, locale, 'AZN').replaceAll(/[^0-9]/g, ''), '900719925474099399')
}
const apiSource = buildSync({ stdin: { contents: "export * from './src/features/paymentsReports/manualPaymentApi';export * from './src/features/paymentsReports/manualPaymentStorage'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' } }).outputFiles[0].text
const apiModule = { exports: {} }
new Function('module', 'exports', 'require', apiSource)(apiModule, apiModule.exports, createRequire(import.meta.url))
const api = apiModule.exports, reject = work => { assert.throws(work); checks++ }
const requestId = 'f14ea498-90e6-42f8-bc0e-113ed1918a16', fingerprint = 'a'.repeat(64)
const body = { requestId, billFingerprint: fingerprint, expectedRemainingAmount: '100.00', cashAmount: '30.00', cardAmount: '0.00', cashReceivedAmount: '50.00', cashConfirmed: true, cardConfirmed: false }
check(api.parseManualPaymentRequest(body), body)
for (const patch of [{ cashAmount: '30.001' }, { cashAmount: 30 }, { cashAmount: '030.00' }, { expectedRemainingAmount: '100000000.00' }, { cashConfirmed: false }, { cardConfirmed: true }, { cashReceivedAmount: null }, { cashReceivedAmount: '20.00' }, { requestId: 'not-uuid' }, { billFingerprint: 'a' }, { extra: true }]) reject(() => api.parseManualPaymentRequest({ ...body, ...patch }))
const receipt = { requestId, tableSessionId: 21, cashAmount: '30.00', cardAmount: '0.00', cashReceivedAmount: '50.00', changeAmount: '20.00', recordedAmount: '30.00', remainingAmount: '70.00', recordedAtUtc: '2026-12-23T10:00:00Z', paymentIds: [1] }
check(api.parseManualPaymentReceipt(receipt, 21, requestId, body), receipt)
for (const patch of [{ tableSessionId: 22 }, { changeAmount: '19.99' }, { recordedAmount: '100.00' }, { remainingAmount: '0.00' }, { paymentIds: [] }, { paymentIds: [1, 1] }, { recordedAtUtc: '2026-12-23' }, { requestId: 'a14ea498-90e6-42f8-bc0e-113ed1918a16' }]) reject(() => api.parseManualPaymentReceipt({ ...receipt, ...patch }, 21, requestId, body))
const row = { id: 1, method: 'cash', amount: '30.00', cashReceivedAmount: '50.00', changeAmount: '20.00', recordedByUserId: 42, recordedAtUtc: receipt.recordedAtUtc }
const context = { restaurantId: 1, tableSessionId: 21, currencyCode: 'AZN', billFingerprint: fingerprint, totalAmount: '100.00', depositCreditAmount: '0.00', paidAmount: '30.00', remainingAmount: '70.00', canRecord: true, payments: [row] }
check(api.parseManualPaymentContext(context, 1, 21), context)
for (const patch of [{ restaurantId: 2 }, { tableSessionId: 22 }, { currencyCode: 'AZN https://invalid' }, { remainingAmount: 70 }, { canRecord: 'true' }, { payments: [row, row] }, { payments: [{ ...row, method: 'online' }] }, { payments: [{ ...row, changeAmount: '-20.00' }] }]) reject(() => api.parseManualPaymentContext({ ...context, ...patch }, 1, 21))
const memory = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key), map } }
const shared = memory(), privateStorage = memory()
globalThis.localStorage = shared; globalThis.sessionStorage = privateStorage
const scope = { key: 'scope', userId: '42', loginSessionId: 'login', restaurantId: 1, tableSessionId: 21, current: () => true }
check(api.readManualPaymentPending(scope), null)
const saved = api.storeManualPaymentPending(scope, body)
check(api.readManualPaymentPending(scope), saved); check(api.ownsManualPaymentPending(scope, saved), true)
check(JSON.stringify([...shared.map.values()]).includes('cashReceivedAmount'), false, 'Shared storage contains no financial body')
reject(() => api.storeManualPaymentPending(scope, { ...body, requestId: crypto.randomUUID() }))
const key = api.manualPaymentStorageKey(scope), original = shared.getItem(key)
shared.setItem(key, JSON.stringify({ requestId: crypto.randomUUID(), billFingerprint: fingerprint }))
reject(() => api.clearManualPaymentPending(scope, saved)); check(shared.getItem(key) !== original, true, 'Newer intent is not cleared')
shared.setItem(key, original); privateStorage.map.clear()
check(api.readManualPaymentPending(scope), { pointer: saved.pointer, body: null }, 'Another tab can check a UUID without reconstructing a write')
api.clearManualPaymentPending(scope, { pointer: saved.pointer, body: null }); check(api.readManualPaymentPending(scope), null)
api.storeManualPaymentPending(scope, body); shared.map.clear()
check(api.readManualPaymentPending(scope).body, body, 'Private orphan after another tab reconciles remains checkable, not replayed automatically')
api.clearManualPaymentPending(scope, api.readManualPaymentPending(scope)); check(api.readManualPaymentPending(scope), null)
api.storeManualPaymentPending(scope, body)
const foreignScope = { ...scope, userId: '43', key: 'other-account' }
check(api.readManualPaymentPending(foreignScope), null, 'Different account cannot inherit the prior financial body')
reject(() => api.clearManualPaymentPending({ ...scope, current: () => false }, saved))
check(api.readManualPaymentPending(scope), saved, 'Stale profile cannot clear the pending operation')
const financeSource = buildSync({ entryPoints: ['src/features/paymentsReports/parseFinanceReportResponse.ts'], bundle: true, write: false, platform: 'node', format: 'cjs' }).outputFiles[0].text
const financeModule = { exports: {} }; new Function('module', 'exports', financeSource)(financeModule, financeModule.exports)
const parseReport = financeModule.exports.parseFinanceReportResponse
const query = { kind: 'sales', period: 'year' }, report = { detail: { columns: [], rows: [] }, metrics: [], totalRows: 0, pageIndex: 1, pageSize: 20, filterOptions: { paymentMethodIds: [4001, 4002], salesWaiters: [{ id: 7, name: null }], paymentRecorders: [{ id: 8, name: 'Name' }] }, months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, quantity: 0, amount: 0, incomplete: false })) }
check(parseReport(report, query), report)
for (const patch of [{ months: report.months.slice(1) }, { months: report.months.map(row => ({ ...row, month: 1 })) }, { filterOptions: null }, { totalRows: -1 }, { metrics: [{ key: 'sales', value: Infinity, unit: 'AZN' }] }, { filterOptions: { ...report.filterOptions, paymentMethodIds: [999] } }, { filterOptions: { ...report.filterOptions, salesWaiters: [{ id: 0, name: 'Wrong' }] } }]) reject(() => parseReport({ ...report, ...patch }, query))
const ranks = { top: [{ itemId: 1, name: 'Product', quantity: 2, amount: 10 }], least: [{ itemId: 1, name: 'Product', quantity: 2, amount: 10 }], neverSoldTotal: 3 }
const products = { ...report, productView: 'never-sold', productRanks: ranks, filterOptions: null, months: null }
check(parseReport(products, { kind: 'product-sales', period: 'year', productView: 'never-sold' }), products)
reject(() => parseReport({ ...products, productView: 'sales' }, { kind: 'product-sales', period: 'year', productView: 'never-sold' }))
reject(() => parseReport({ ...products, productRanks: { ...ranks, least: [{ ...ranks.least[0], quantity: 0 }] } }, { kind: 'product-sales', period: 'year', productView: 'never-sold' }))
console.log(`PASS ${checks} exact cash/tender, strict financial API parsing and scoped intent checks; not backend ledger proof`)
