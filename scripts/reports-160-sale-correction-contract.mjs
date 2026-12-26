import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const source = buildSync({
  stdin: { contents: "export * from './src/pages/admin/dashboardFormatting';export * from './src/features/paymentsReports/pinReportPeriod'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', source)(module, module.exports)
const { createDashboardFormatters, getDashboardLocale, pinReportPeriod } = module.exports
let checks = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++ }

for (const language of ['az', 'en', 'ru']) {
  const format = createDashboardFormatters(getDashboardLocale(language))
  for (const amount of [-20, -1]) {
    check(format.money.formatToParts(amount).some(part => part.type === 'minusSign'), true)
    check(format.value(amount, 'AZN'), format.money.format(amount))
  }
  check(format.money.formatToParts(0).some(part => part.type === 'minusSign'), false)
  for (const [amount, digits] of [[0.005, '005'], [0.000001, '000001'], [0.01, '01'], [0, '00'], [-0.005, '005']]) {
    const parts = format.commissionMoney.formatToParts(amount)
    check(parts.find(part => part.type === 'fraction')?.value, digits)
    check(parts.some(part => part.type === 'minusSign'), amount < 0)
  }
  check(format.money.formatToParts(0.005).find(part => part.type === 'fraction')?.value, '01')
}

const month = { from: '2027-01-01', to: '2027-01-30', timeZone: 'Asia/Baku', dayStartHour: 5 }
for (const kind of ['sales', 'waiter-commission']) {
  const query = { view: 'owner', kind, period: 'month', restaurantId: 17, salesWaiterId: 71, paymentMode: 'real', pageIndex: 2 }
  check(pinReportPeriod(query, month), { ...query, period: 'custom', from: month.from, to: month.to, dayStartHour: 5 })
  check(query.period, 'month')
  const year = { ...month, to: '2027-12-31' }
  check(pinReportPeriod({ ...query, period: 'year' }, year), { ...query, period: 'year', from: year.from, to: year.to, dayStartHour: 5 })
}
console.log(`PASS ${checks} preparatory signed-display and report-window checks; no correction backend asserted`)
