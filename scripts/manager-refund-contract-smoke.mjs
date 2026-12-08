import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { contextData, operation, quote, body, requestId, selected } from './manager-refund-fixtures.mjs'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0,
  value,
  last
const check = (actual, expected) => {
  assert.deepEqual(actual, expected)
  checks++
}
const rejects = async work => {
  await assert.rejects(work)
  checks++
}
globalThis.__refundHttp = async (url, init) => {
  last = { url, init }
  return { data: value }
}
const result = await build({
  stdin: {
    contents:
      "export {managerRefundEnteredQuantityCount} from './src/features/managerRefund/managerRefundQuantity'; export * from './src/features/managerRefund/managerRefundApi'; export * from './src/features/managerRefund/managerRefundView'; export * from './src/features/managerRefund/managerRefundIntent'; export * from './src/features/managerRefund/managerRefundModel'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  plugins: [
    {
      name: 'mock',
      setup(b) {
        b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
        b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'mock' }))
        b.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({
          contents:
            path === 'http'
              ? 'export const httpClient=(...a)=>globalThis.__refundHttp(...a)'
              : 'export const i18n={t:k=>k}',
        }))
      },
    },
  ],
})
const api = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
)
const copy = value => structuredClone(value)
check(api.parseManagerRefundContext(contextData(), 1, 1048), contextData())
for (const status of ['pending', 'unknown', 'succeeded', 'failed']) {
  const op = operation(status)
  check(api.parseManagerRefundOperation(op, 1, 1048), op)
  check(api.parseManagerRefundContext(contextData(op), 1, 1048), contextData(op))
  check(api.managerRefundCanCheck(status), ['pending', 'unknown'].includes(status))
  check(op.summary.netAmount, status === 'succeeded' ? 28 : 40)
  check(op.summary.completedRefundAmount, status === 'succeeded' ? 12 : 0)
}
for (const [key, val] of [
  ['restaurantId', 2],
  ['orderId', 3],
  ['status', 'paid'],
  ['amount', 12.001],
  ['currencyCode', 'oops'],
  ['requestId', '../'],
  ['tableSessionId', undefined],
  ['actorUserId', 0],
  ['requestedAt', '2026-01-01'],
  ['items', []],
]) {
  assert.throws(() => api.parseManagerRefundOperation({ ...operation(), [key]: val }, 1, 1048))
  checks++
}
for (const mutate of [
  c => c.payments.push(copy(c.payments[0])),
  c => c.payments[0].lines.push(copy(c.payments[0].lines[0])),
  c => (c.payments[0].lines[0].refundableQuantity = 3),
  c => (c.payments[0].lines[0].reservedQuantity = 3),
  c => (c.payments[0].lines[0].paidUnitAmount = 1.005),
  c => (c.capability.mode = 'Live'),
  c => (c.capability.reasonMaxLength = 1),
  c => (c.restaurantId = 2),
]) {
  const c = contextData()
  mutate(c)
  assert.throws(() => api.parseManagerRefundContext(c, 1, 1048))
  checks++
}
for (const code of [
  'paymentsDisabled',
  'noPaidPayment',
  'unsupportedMethod',
  'liveRefundUnavailable',
  'allocationUnavailable',
  'paymentReview',
  'pendingRefund',
  'fullyRefunded',
  'noRefundableItems',
]) {
  const c = contextData()
  c.capability.canCreate = false
  c.capability.blockedCode = code
  c.payments[0].canCreate = false
  c.payments[0].blockedCode = code
  c.payments[0].lines = []
  check(api.parseManagerRefundContext(c, 1, 1048).payments[0].lines, [])
}
check(api.parseManagerRefundQuote(quote(), 1048, 51, selected), quote())
for (const patch of [
  { amount: 13 },
  { sourcePaymentId: 52 },
  { items: [] },
  { items: [{ ...quote().items[0], quantity: 2 }] },
  { quoteFingerprint: '' },
]) {
  assert.throws(() => api.parseManagerRefundQuote({ ...quote(), ...patch }, 1048, 51, selected))
  checks++
}
const base = '/restaurants/1/orders/1048/refunds',
  signal = new AbortController().signal
for (const [call, suffix, payload, response] of [
  [() => api.managerRefundApi.context(1, 1048, signal), '', undefined, contextData()],
  [
    () => api.managerRefundApi.quote(1, 1048, 51, selected, signal),
    '/quote',
    { sourcePaymentId: 51, items: selected },
    quote(),
  ],
  [() => api.managerRefundApi.create(1, 1048, body(), signal), '', body(), operation()],
  [() => api.managerRefundApi.get(1, 1048, 90, signal), '/90', undefined, operation()],
  [
    () => api.managerRefundApi.byRequest(1, 1048, requestId, signal),
    '/by-request/' + requestId,
    undefined,
    operation(),
  ],
  [() => api.managerRefundApi.refresh(1, 1048, 90, signal), '/90/refresh', null, operation()],
  [
    () => api.managerRefundApi.simulate(1, 1048, 90, 'succeeded', signal),
    '/90/simulate',
    { status: 'succeeded' },
    operation('succeeded'),
  ],
]) {
  value = response
  await call()
  check(last.url, base + suffix)
  check(last.init.signal, signal)
  check(last.init.cache, 'no-store')
  check(last.init.sessionEffects, 'none')
  check(last.init.method, payload === undefined ? undefined : 'POST')
  check(last.init.body, payload == null ? undefined : JSON.stringify(payload))
  if (payload !== undefined) check(last.init.skipAuthRefresh, true)
}
value = operation()
await rejects(() => api.managerRefundApi.get(1, 1048, 91))
await rejects(() => api.managerRefundApi.byRequest(1, 1048, '00000000-0000-4000-8000-000000000091'))
const controller = new AbortController()
controller.abort()
await rejects(() => api.managerRefundApi.context(1, 1048, controller.signal))
const scope = { userId: '42', sessionId: 'mock42', restaurantId: 1, orderId: 1048 }
class Storage {
  values = new Map()
  getItem(k) {
    return this.values.get(k) ?? null
  }
  setItem(k, v) {
    this.values.set(k, v)
  }
  removeItem(k) {
    this.values.delete(k)
  }
}
globalThis.localStorage = new Storage()
globalThis.sessionStorage = new Storage()
api.storeManagerRefundIntent(scope, body())
check(api.readManagerRefundIntent(scope, 51), body())
check(api.readManagerRefundPointer(scope, 51).requestId, requestId)
check(
  [...localStorage.values.values()].some(value => value.includes('Customer request')),
  false,
)
check(api.readManagerRefundIntent({ ...scope, sessionId: 'other' }, 51), null)
check(api.readManagerRefundPointer({ ...scope, userId: '84' }, 51), null)
check(api.readManagerRefundPointer({ ...scope, restaurantId: 2 }, 51), null)
api.clearManagerRefundIntent(scope, 51, 'wrong')
check(api.readManagerRefundPointer(scope, 51).requestId, requestId)
assert.throws(() =>
  api.storeManagerRefundIntent(scope, { ...body(), requestId: '00000000-0000-4000-8000-000000000091' }),
)
checks++
api.clearManagerRefundIntent(scope, 51, requestId)
check(api.readManagerRefundPointer(scope, 51), null)
check(api.readManagerRefundIntent(scope, 51), null)
for (const change of [
  { expectedAmount: -1 },
  { expectedAmount: 1.005 },
  { requestId: '' },
  { reason: 'a' },
  { managerNote: 'a' },
  { items: [...selected, ...selected] },
]) {
  assert.throws(() => api.parseManagerRefundIntent({ ...body(), ...change }, 51))
  checks++
}
const lines = contextData().payments[0].lines.map(l => ({ ...l, availableQuantity: l.refundableQuantity })),
  limits = { reasonMin: 3, reasonMax: 500, noteMin: 3, noteMax: 500 }
check(
  api.managerRefundDraftValid(lines, { quantities: { 91: '1' }, reason: 'abc', note: 'def' }, limits),
  true,
)
for (const quantity of ['0', '-1', '1.5', '3', '1e1', '01', ''])
  check(api.managerRefundSelection(lines, { quantities: { 91: quantity } }), null)
for (const [raw, max, error] of [
  ['', 1, 'quantityInvalid'], ['0', 1, 'quantityInvalid'], ['-1', 1, 'quantityInvalid'],
  ['1.5', 2, 'quantityInvalid'], ['NaN', 2, 'quantityInvalid'], ['abc', 2, 'quantityInvalid'],
  ['Infinity', 2, 'quantityInvalid'], ['1e1', 10, 'quantityInvalid'], ['01', 2, 'quantityInvalid'],
  [' 1', 2, 'quantityInvalid'], ['9007199254740992', 2, 'quantityInvalid'],
  ['9007199254740991', 2, 'quantityExceeded'], ['2', 1, 'quantityExceeded'],
  ['3', 2, 'quantityExceeded'], ['101', 100, 'quantityExceeded'], ['1', 0, 'quantityExceeded'],
  ['1', 1, null], ['2', 2, null], ['100', 100, null],
]) {
  check(api.managerRefundQuantityError(raw, max), error)
  const bounded = [{ ...lines[0], availableQuantity: max }]
  const draft = { quantities: { 91: raw }, reason: 'Valid reason', note: 'Valid note' }
  check(api.managerRefundDraftValid(bounded, draft, limits), error === null)
  check(api.managerRefundSelection(bounded, draft) !== null, error === null)
}
check(api.managerRefundSelection(lines, { quantities: { 91: '1', 9999: '1' } }), null)
check(api.managerRefundSelection(lines, { quantities: { 91: '1', '091': '1' } }), null)
check(api.managerRefundSelection(lines, { quantities: { 92: '1', 91: '2' } }), [
  { orderItemId: 91, quantity: 2 }, { orderItemId: 92, quantity: 1 },
])
check(api.managerRefundEnteredQuantityCount({}), 0)
check(api.managerRefundEnteredQuantityCount({ 91: '3', 92: '2' }), 5)
check(api.managerRefundEnteredQuantityCount({ 91: '9007199254740992', 92: '1.5', 93: '', 94: '01' }), 0)
check(api.managerRefundEnteredQuantityCount({ 91: '2', 92: '0', 93: '-1', 94: '1e1', 95: 'abc' }), 2)
const handoff = JSON.parse(fs.readFileSync('docs/manager-order-refund-ui-messages.json', 'utf8'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
  for (const [k, v] of Object.entries(handoff[language])) check(catalog[k], v)
}

// Refaktorla ayrılmış saf model server quote-u və əməliyyat aidiyyətini zəiflətməməlidir.
const reviewedContext = contextData(),
  reviewedPayment = reviewedContext.payments[0],
  reviewedQuote = quote()
check(api.canCreateManagerRefund(reviewedContext, reviewedPayment), true)
check(api.managerRefundQuoteIsCurrent(reviewedContext, reviewedPayment, reviewedQuote, selected), true)
check(api.managerRefundQuoteIsCurrent(reviewedContext, reviewedPayment, reviewedQuote, null), false)
for (const mutate of [
  c => (c.capability.canCreate = false),
  c => (c.capability.mode = 'Disabled'),
  c => (c.capability.isTest = false),
  c => (c.capability.supportedMethods = []),
  c => (c.payments[0].canCreate = false),
  c => (c.payments[0].isTest = false),
  c => (c.payments[0].availableAmount -= 1),
  c => (c.payments[0].completedRefundAmount += 1),
  c => (c.payments[0].reservedRefundAmount += 1),
  c => (c.payments[0].lines.find(l => l.orderItemId === selected[0].orderItemId).refundableQuantity -= 1),
  c => (c.payments[0].id += 1),
]) {
  const changed = copy(reviewedContext)
  mutate(changed)
  check(api.managerRefundQuoteIsCurrent(changed, reviewedPayment, reviewedQuote, selected), false)
}
const matchingOperation = operation(),
  sessionId = reviewedContext.tableSessionId
check(api.managerRefundOperationMatches(matchingOperation, reviewedPayment, sessionId, '42', body()), true)
for (const patch of [
  { sourcePaymentId: 99 },
  { currencyCode: 'USD' },
  { isTest: false },
  { tableSessionId: 99 },
  { requestId: '00000000-0000-4000-8000-000000000099' },
  { actorUserId: 99 },
  { amount: 13 },
  { items: matchingOperation.items.map(item => ({ ...item, quantity: item.quantity + 1 })) },
]) {
  check(
    api.managerRefundOperationMatches(
      { ...matchingOperation, ...patch },
      reviewedPayment,
      sessionId,
      '42',
      body(),
    ),
    false,
  )
}
for (const status of ['pending', 'unknown', 'succeeded', 'failed']) {
  const op = operation(status),
    presentation = api.managerRefundResult(reviewedPayment, '42', op, null, null)
  check(presentation.status, status)
  check(presentation.summary.netCents, status === 'succeeded' ? 2800 : 4000)
  check(presentation.amountCents, 1200)
}
const pointer = { version: 1, requestId, sourcePaymentId: reviewedPayment.id, expectedAmount: 12 }
check(api.managerRefundResult(reviewedPayment, '42', null, null, null), null)
check(api.managerRefundResult(reviewedPayment, '42', null, pointer, body()).status, 'unknown')
check(api.managerRefundResult(reviewedPayment, '42', null, pointer, body()).summary.refundedCents, 0)
check(
  api.managerRefundReview(
    null,
    { quantities: {}, reason: '', note: '' },
    api.managerRefundFinancialSummary(reviewedPayment),
    'QA',
  ),
  null,
)

console.log(`PASS ${checks} manager refund contract, recovery, selection and locale checks`)
