import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
import { annualCalendar, annualWindow, quarterCalendar, quarterWindow, rollingCalendar, splitWindows } from './report-entitlement-windows-fixture.mjs'

const source = buildSync({
  stdin: { contents: "export * from './src/features/paymentsReports/reportAccessWindows';export * from './src/features/paymentsReports/pinReportPeriod'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text
const m = { exports: {} }
new Function('module', 'exports', 'require', source)(m, m.exports, createRequire(import.meta.url))
const { parseReportAccess, sameReportWindow, validateEffectiveReportWindow, pinReportPeriod, snapshotReportPeriod } = m.exports
let checks = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++ }
const reject = fn => { assert.throws(fn); checks++ }
const business = { timeZone: 'Asia/Baku', dayStartHour: 3 }
const access = { ...rollingCalendar, ...business, windows: splitWindows }
check(parseReportAccess(access), access)
for (const patch of [
  { windows: [] }, { windows: [splitWindows[0]] }, { windows: [...splitWindows].reverse() }, { dayStartHour: 13 },
  { from: '2026-11-31' }, { from: '2026-12-23' }, { timeZone: '' },
  { windows: [{ ...splitWindows[0], endUtc: splitWindows[1].startUtc }, splitWindows[1]] },
  { windows: [splitWindows[0], { ...splitWindows[1], startUtc: '2026-12-02T06:15:00.100004+04:00' }] },
]) check(parseReportAccess({ ...access, ...patch }), null)
check(sameReportWindow(splitWindows[0], splitWindows[1]), false)
check(sameReportWindow(splitWindows[1], { startUtc: '2026-12-02T06:15:00.1000030Z', endUtc: splitWindows[1].endUtc }), true)
check(validateEffectiveReportWindow(null), undefined)
reject(() => validateEffectiveReportWindow(null, splitWindows[0]))
reject(() => validateEffectiveReportWindow(splitWindows[0], splitWindows[1]))
reject(() => validateEffectiveReportWindow({ ...splitWindows[1], startUtc: '2026-12-02T06:15:00' }))
reject(() => validateEffectiveReportWindow({ ...splitWindows[1], startUtc: splitWindows[1].endUtc }))

const query = { view: 'owner', restaurantId: 1, kind: 'account-sales', paymentMode: 'real', paymentMethodId: 4003, salesWaiterId: 71, paymentRecorderId: 81, pageIndex: 2 }
const verifySnapshot = (period, appliedDates, effectiveWindow, calendar, generatedAtUtc = '2026-12-21T10:00:00Z') => {
  const request = { ...query, period }
  const response = { ...appliedDates, ...business, generatedAtUtc, effectiveWindow }
  const snapshot = snapshotReportPeriod(request, response)
  check(snapshot, { ...calendar, ...business, effectiveWindow })
  check(pinReportPeriod(request, snapshot), {
    ...request, ...calendar, dayStartHour: 3, period: ['year', 'quarter'].includes(period) ? period : 'custom', window: effectiveWindow,
  })
}
verifySnapshot('month', { from: '2026-12-02', to: '2026-12-02' }, splitWindows[0], rollingCalendar)
verifySnapshot('quarter', { from: '2026-11-01', to: '2026-12-01' }, quarterWindow, quarterCalendar)
verifySnapshot('year', { from: '2026-02-15', to: '2026-03-31' }, annualWindow, annualCalendar)
verifySnapshot('week', { from: '2026-12-20', to: '2026-12-20' }, { startUtc: '2026-12-20T12:00:00Z', endUtc: '2026-12-20T13:00:00Z' },
  { from: '2026-12-14', to: '2026-12-20' }, '2026-12-20T22:00:00Z')
const neverSold = { ...query, kind: 'product-sales', productView: 'never-sold', period: 'today' }
check(pinReportPeriod(neverSold, { ...rollingCalendar, ...business }), neverSold)
check(pinReportPeriod(neverSold, { ...rollingCalendar, ...business, effectiveWindow: splitWindows[1] }).window, splitWindows[1])
console.log(`PASS ${checks} report entitlement transport and calendar pinning checks`)
