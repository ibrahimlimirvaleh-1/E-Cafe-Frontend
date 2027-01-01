import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { reports160Fixture } from './reports-160-fixture.mjs'
import { annualCalendar, annualWindow, continuousWindow, quarterCalendar, quarterWindow, reportAccessResponse, rollingCalendar, splitWindows } from './report-entitlement-windows-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59974', dist = path.resolve('dist'), output = process.env.REPORTS_160_OUTPUT || 'dist/reports-160-browser'
fs.mkdirSync(output, { recursive: true })
let checks = 0, shots = 0, active
const check = (a, b, label) => { assert.deepEqual(a, b, label); checks++ }
async function setup(role = 2, language = 'en', edit = false, prepare, { restaurantId = 1, hasTouch = false } = {}) {
  const fixture = reports160Fixture(role, language); prepare?.(fixture.state)
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', acceptDownloads: true, hasTouch })
  await context.addInitScript(({ role, language, restaurantId }) => { localStorage.setItem('ecafe.language', language); if (role !== 1) localStorage.setItem('ecafe.activeProfile.42', `${restaurantId}:${role}`) }, { role, language, restaurantId })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url())
    if (u.origin !== origin) return route.abort()
    if (u.pathname.endsWith('/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'reports160', connectionToken: 'reports160', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    const base = await fixture.respond({ url: u.href, method: req.method(), body: req.postData() || '', headers: req.headers() })
    const result = reportAccessResponse(u, base, fixture.state.entitlement)
    if (result?.abort) return route.abort()
    if (result) return route.fulfill(result)
    const file = path.resolve(dist, path.extname(u.pathname) ? u.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(), errors = [], messages = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`)); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(e.message))
  const c = { ...fixture, page, context, t: key => messages['ui.' + key], async shot(name) { await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true }); shots++ }, async close() { check(errors, []); await context.close() } }; active = c
  await page.goto(origin + (typeof edit === 'string' ? edit : edit ? '/admin/restaurants/1/edit' : '/admin?view=reports'))
  await page.locator(typeof edit === 'string' ? '.workspace-order-sheet' : edit ? 'form.admin-panel' : '.role-dashboard-report-kind-select select').waitFor(); return c
}
const mainTable = c => c.page.locator('.role-dashboard-reports > .role-dashboard-report-table-scroll')
const dialog = c => c.page.locator('dialog.report-detail-dialog')
const last = c => c.state.requests.filter(row => row.path.endsWith('/reports')).at(-1)?.query
async function settled(c, predicate) {
  const end = Date.now() + 10000
  while (!predicate()) { if (Date.now() > end) throw Error('Report request did not settle'); await new Promise(resolve => setTimeout(resolve, 20)) }
  await c.page.locator('.role-dashboard-report-export:not([disabled])').waitFor()
}
async function choose(c, kind) { await c.page.locator('.role-dashboard-report-kind-select select').selectOption(kind); await mainTable(c).locator('tbody tr').first().waitFor() }
async function switchRestaurantProfile(c, id, kind) {
  await c.page.locator('summary.user-pill').click()
  await c.page.locator('.user-profile-option').filter({ hasText: `Fixture restaurant ${id}` }).click()
  await c.page.waitForURL('**/admin')
  await c.page.getByRole('tab', { name: c.t('dashboardReports.view.reports'), exact: true }).click()
  await choose(c, kind)
}
const periods = ['today', 'week', 'month', 'quarter', 'year']

async function csvEntitlementRecovery() {
  const scenarios = [
    ['year', annualCalendar, annualWindow, { from: '2026-02-15', to: '2026-03-31' }, '2026-02-20'],
    ['quarter', quarterCalendar, quarterWindow, { from: '2026-11-01', to: '2026-12-01' }, '2026-11-12'],
  ]
  for (const [period, calendar, initial, clippedDates, gapDay] of scenarios) {
    const c = await setup()
    const joinedFilters = ['1', '4003', '71', '81']
    const exportButton = c.page.locator('.role-dashboard-report-export')
    const selectPeriod = c.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(periods.indexOf(period))
    const picker = c.page.locator('.role-dashboard-reports > .report-access .report-access-options button')
    const exportQuery = () => c.state.requests.filter(row => row.path.endsWith('/export')).at(-1)?.query
    const assertPinned = (query, window) => {
      check([query.period, query.from, query.to, query.dayStartHour], [period, calendar.from, calendar.to, '3'])
      check([query.windowStartUtc, query.windowEndUtc], [window.startUtc, window.endUtc])
      check([query.restaurantId, query.paymentMethodId, query.salesWaiterId, query.paymentRecorderId], joinedFilters)
    }
    const download = async button => {
      const promise = c.page.waitForEvent('download')
      await button.click()
      return fs.readFileSync(await (await promise).path(), 'utf8')
    }
    await choose(c, 'account-sales')
    for (const [index, value] of joinedFilters.slice(1).entries()) {
      await c.page.locator('.payments-v2-report-filters select').nth(index).selectOption(value)
      await mainTable(c).locator('tbody tr').first().waitFor()
    }
    c.state.entitlement = { calendar, windows: [initial], appliedDates: clippedDates }
    await selectPeriod.click()
    await settled(c, () => last(c)?.period === period)
    check(last(c).windowStartUtc, undefined)
    const windows = [
      { startUtc: initial.startUtc, endUtc: `${gapDay}T06:15:00.100002Z` },
      { startUtc: `${gapDay}T06:15:00.100003+00:00`, endUtc: initial.endUtc },
    ]
    const lateSplit = { calendar, windows, appliedDates: { from: gapDay, to: clippedDates.to },
      lateCsvGap: { window: initial, dates: clippedDates } }
    c.state.entitlement = lateSplit
    let downloads = 0
    c.page.on('download', () => { downloads++ })
    await exportButton.click()
    await picker.first().waitFor()
    assertPinned(exportQuery(), initial)
    check(await picker.count(), 2)
    check(await mainTable(c).count(), 0)
    check(await exportButton.isDisabled(), true)
    check(downloads, 0)
    await c.shot(`csv-recovery-${period}-picker`)
    await picker.last().click()
    await settled(c, () => last(c)?.windowStartUtc === windows[1].startUtc)
    assertPinned(last(c), windows[1])
    check(last(c).pageIndex, '1')
    check(await c.page.locator('.finance-months-month').count(), period === 'year' ? 12 : 0)
    await c.page.locator('.role-dashboard-reports .pagination-page').filter({ hasText: /^2$/ }).click()
    await settled(c, () => last(c)?.pageIndex === '2')
    assertPinned(last(c), windows[1])
    const csv = await download(exportButton)
    check(csv.startsWith(`period_start_utc,period_end_utc_exclusive\r\n${gapDay}T06:15:00.1000030Z,`), true)
    assertPinned(exportQuery(), windows[1])
    await mainTable(c).getByRole('button', { name: c.t('reports160.details'), exact: true }).first().click()
    await dialog(c).locator('tbody tr').first().waitFor()
    assertPinned(last(c), windows[1])
    check([last(c).kind, last(c).dataRestaurantId, last(c).tableSessionId], ['sales', '1', '801'])
    const detailExport = dialog(c).getByRole('button', { name: c.t('dashboardReports.export'), exact: true })
    await download(detailExport)
    assertPinned(exportQuery(), windows[1])
    check([exportQuery().kind, exportQuery().tableSessionId], ['sales', '801'])

    if (period === 'year') {
      const detailWindows = [
        { startUtc: windows[1].startUtc, endUtc: '2026-02-25T09:00:00.100001Z' },
        { startUtc: '2026-02-25T09:00:00.100002Z', endUtc: windows[1].endUtc },
      ]
      c.state.entitlement = { calendar, windows: detailWindows, appliedDates: { from: '2026-02-25', to: clippedDates.to },
        lateCsvGap: { window: windows[1], dates: lateSplit.appliedDates } }
      await detailExport.click()
      const detailPicker = dialog(c).locator('.report-access-options button')
      await detailPicker.first().waitFor()
      check(await dialog(c).locator('tbody tr').count(), 0)
      check(await detailExport.isDisabled(), true)
      await detailPicker.last().click()
      await dialog(c).locator('tbody tr').first().waitFor()
      assertPinned(last(c), detailWindows[1])
      check(last(c).tableSessionId, '801')
      await download(detailExport)
      assertPinned(exportQuery(), detailWindows[1])
      c.state.entitlement = lateSplit
    }
    await c.page.keyboard.press('Escape')
    await c.page.getByRole('button', { name: c.t('reportAccess.reset'), exact: true }).click()
    await picker.first().waitFor()
    check([last(c).period, last(c).from, last(c).to, last(c).windowStartUtc], [period, undefined, undefined, undefined])
    await c.close()
  }
}

async function staleCsvEntitlementRecovery() {
  const c = await setup()
  await choose(c, 'account-sales')
  let started, release, finished
  const sent = new Promise(resolve => { started = resolve })
  const hold = new Promise(resolve => { release = resolve })
  const delivered = new Promise(resolve => { finished = resolve })
  await c.page.route(url => url.pathname === '/api/v1/dashboard/owner/reports/export', async route => {
    started(new URL(route.request().url()).searchParams.get('restaurantId'))
    try {
      await hold
      await route.fulfill({ status: 400, json: { code: 'PackageReportPeriodsSeparated',
        reportAccess: { ...rollingCalendar, dayStartHour: 3, timeZone: 'Asia/Baku', windows: splitWindows } } }).catch(() => {})
    } finally { finished() }
  }, { times: 1 })
  try {
    await c.page.locator('.role-dashboard-report-export').click()
    check(await sent, '1')
    await switchRestaurantProfile(c, 2, 'account-sales')
    check(last(c).restaurantId, '2')
    release()
    await delivered
    check(await c.page.locator('.report-access-options button').count(), 0)
    check(await mainTable(c).locator('tbody tr').count() > 0, true)
    check(await c.page.locator('.role-dashboard-report-export').isEnabled(), true)
    await switchRestaurantProfile(c, 1, 'account-sales')
    check([last(c).restaurantId, last(c).windowStartUtc], ['1', undefined])
    check(await c.page.locator('.report-access-options button').count(), 0)
  } finally { release() }
  await c.close()
}

async function reportEntitlementWindows() {
  const c = await setup()
  const toolbar = c.page.locator('.role-dashboard-toolbar fieldset').first()
  const selectPeriod = period => toolbar.getByRole('button').nth(periods.indexOf(period)).click()
  const download = async (button = c.page.locator('.role-dashboard-report-export')) => {
    const downloaded = c.page.waitForEvent('download')
    await button.click()
    return fs.readFileSync(await (await downloaded).path(), 'utf8')
  }
  await choose(c, 'account-sales')
  const values = ['4003', '71', '81']
  for (const [index, value] of values.entries()) {
    await c.page.locator('.payments-v2-report-filters select').nth(index).selectOption(value)
    await mainTable(c).locator('tbody tr').first().waitFor()
  }
  const assertRange = (query, period, calendar, window) => {
    check([query.period, query.from, query.to, query.dayStartHour], [period, calendar.from, calendar.to, '3'])
    check([query.windowStartUtc, query.windowEndUtc], [window.startUtc, window.endUtc])
    check([query.restaurantId, query.paymentMethodId, query.salesWaiterId, query.paymentRecorderId], ['1', ...values])
  }
  const latestExport = () => c.state.requests.filter(row => row.path.endsWith('/reports/export')).at(-1)?.query

  c.state.entitlement = { calendar: rollingCalendar, windows: [continuousWindow], appliedDates: rollingCalendar }
  await selectPeriod('month')
  await settled(c, () => last(c)?.period === 'month')
  check(last(c).windowStartUtc, undefined)
  check(await c.page.locator('.report-access-options button').count(), 0)
  check(await download(), 'period_start_utc,period_end_utc_exclusive\r\n2026-11-21T23:00:00.0000000Z,2026-12-21T23:00:00.0000000Z\r\n')
  assertRange(latestExport(), 'custom', rollingCalendar, continuousWindow)

  c.state.entitlement = { calendar: rollingCalendar, windows: splitWindows, appliedDates: { from: '2026-12-02', to: '2026-12-02' } }
  await c.page.locator('.role-dashboard-refresh').click()
  const picker = c.page.locator('.report-access-options button')
  await picker.first().waitFor()
  check(await picker.count(), 2)
  check(await c.page.locator('.payments-v2-report-filters select').evaluateAll(selects => selects.map(select => select.value)), values)
  check(await c.page.locator('.report-day-current strong').textContent(), '03:00')
  check(await mainTable(c).count(), 0)
  check(await c.page.locator('.role-dashboard-report-export').isDisabled(), true)
  check((await picker.first().innerText()).includes('06:15:00.100002 UTC'), true)
  check((await picker.last().innerText()).includes('06:15:00.100003 UTC'), true)
  await c.page.setViewportSize({ width: 390, height: 844 })
  check(await picker.last().evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth + 1), true)
  await c.shot('split-period-390')
  await picker.last().focus()
  await c.page.keyboard.press('Enter')
  const selected = splitWindows[1]
  await settled(c, () => last(c)?.windowStartUtc === selected.startUtc)
  assertRange(last(c), 'custom', rollingCalendar, selected)
  await c.page.setViewportSize({ width: 1440, height: 900 })
  await c.page.locator('.role-dashboard-reports .pagination-page').filter({ hasText: /^2$/ }).click()
  await settled(c, () => last(c)?.pageIndex === '2')
  assertRange(last(c), 'custom', rollingCalendar, selected)
  check(await download(), 'period_start_utc,period_end_utc_exclusive\r\n2026-12-02T06:15:00.1000030Z,2026-12-02T06:15:00.2000030Z\r\n')
  assertRange(latestExport(), 'custom', rollingCalendar, selected)
  await mainTable(c).getByRole('button', { name: c.t('reports160.details'), exact: true }).first().click()
  await dialog(c).locator('tbody tr').first().waitFor()
  assertRange(last(c), 'custom', rollingCalendar, selected)
  check([last(c).kind, last(c).tableSessionId, last(c).dataRestaurantId], ['sales', '801', '1'])
  await download(dialog(c).getByRole('button', { name: c.t('dashboardReports.export'), exact: true }))
  assertRange(latestExport(), 'custom', rollingCalendar, selected)
  await c.page.keyboard.press('Escape')
  await c.page.getByRole('button', { name: c.t('reportAccess.reset'), exact: true }).click()
  await picker.first().waitFor()
  check(last(c).windowStartUtc, undefined)

  c.state.entitlement = { calendar: rollingCalendar, windows: [splitWindows[0]], appliedDates: { from: '2026-12-02', to: '2026-12-02' } }
  await c.page.locator('.role-dashboard-refresh').click()
  await mainTable(c).locator('tbody tr').first().waitFor()
  check(await picker.count(), 0)
  check(last(c).windowStartUtc, undefined)
  await download()
  assertRange(latestExport(), 'custom', rollingCalendar, splitWindows[0])

  c.state.entitlement = { calendar: quarterCalendar, windows: [quarterWindow], appliedDates: { from: '2026-11-01', to: '2026-12-01' } }
  await selectPeriod('quarter')
  await settled(c, () => last(c)?.period === 'quarter')
  check(await picker.count(), 0)
  await download()
  assertRange(latestExport(), 'quarter', quarterCalendar, quarterWindow)

  c.state.entitlement = { calendar: annualCalendar, windows: [annualWindow], appliedDates: { from: '2026-02-15', to: '2026-03-31' } }
  await selectPeriod('year')
  await settled(c, () => last(c)?.period === 'year')
  const month = index => c.page.locator(`.finance-months-month[data-month="${index}"]`)
  check(await c.page.locator('.finance-months-month').count(), 12)
  check(await month(1).getAttribute('data-state'), 'outside')
  check(await month(1).locator('.finance-months-point').count(), 0)
  check(await month(3).getAttribute('data-state'), 'zero')
  check((await month(2).getAttribute('aria-label')).includes(c.t('reportMonths.partial')), true)
  check((await month(2).getAttribute('aria-label')).includes(c.t('paymentsReports.incomplete')), true)
  await month(1).click()
  check(await c.page.locator('[data-month-detail="amount"]:visible').textContent(), c.t('reportMonths.outside'))
  await c.shot('year-window-months')
  await download()
  assertRange(latestExport(), 'year', annualCalendar, annualWindow)
  await mainTable(c).getByRole('button', { name: c.t('reports160.details'), exact: true }).first().click()
  await dialog(c).locator('tbody tr').first().waitFor()
  assertRange(last(c), 'year', annualCalendar, annualWindow)
  await c.page.keyboard.press('Escape')

  c.state.entitlement = { mode: 'denied' }
  await selectPeriod('today')
  await c.page.getByText(c.t('reportAccess.unavailable'), { exact: true }).waitFor()
  check(await picker.count(), 0)
  check(await mainTable(c).count(), 0)
  check(await c.page.locator('.finance-months-month').count(), 0)
  check(await c.page.locator('.role-dashboard-report-export').isDisabled(), true)

  c.state.entitlement = { mode: 'export-gap', calendar: rollingCalendar, windows: splitWindows, appliedDates: { from: '2026-12-02', to: '2026-12-02' } }
  await selectPeriod('month')
  await settled(c, () => last(c)?.period === 'month')
  await c.page.locator('.role-dashboard-report-export').click()
  await picker.first().waitFor()
  check(await mainTable(c).count(), 0)
  check(await c.page.locator('.role-dashboard-report-export').isDisabled(), true)
  await picker.first().click()
  await settled(c, () => last(c)?.windowStartUtc === splitWindows[0].startUtc)
  assertRange(last(c), 'custom', rollingCalendar, splitWindows[0])
  await c.close()
}
async function correctionFilterFollowup() {
  const c = await setup(2, 'en', false, state => { state.correctionLedger = true; state.clockDay = '2027-01-02' })
  const filters = c.page.locator('.payments-v2-report-filters select')
  const filterArgs = query => [query.paymentMethodId, query.salesWaiterId, query.paymentRecorderId]
  const expected = ['4003', '71', '81']
  const expectExport = async (button, account) => {
    const download = c.page.waitForEvent('download')
    await button.click()
    check(fs.readFileSync(await (await download).path(), 'utf8'), 'orderId,sessionId,salesAdjustment,commissionAdjustment\r\n1048,11,-20,-1\r\n')
    const { query } = c.state.requests.filter(row => row.path.endsWith('/export')).at(-1)
    check(filterArgs(query), expected)
    check([query.kind, query.paymentMode, query.period, query.from, query.to], ['sales-corrections', 'real', 'custom', '2027-01-02', '2027-01-02'])
    if (account) check([query.tableSessionId, query.dataRestaurantId], ['11', '1'])
  }
  await choose(c, 'sales')
  for (const [index, value] of expected.entries()) {
    await filters.nth(index).selectOption(value)
    await mainTable(c).locator('tbody tr').first().waitFor()
  }
  for (const kind of ['sales', 'account-sales', 'waiter-sales']) {
    if (kind !== 'sales') await choose(c, kind)
    const net = c.page.locator('.role-dashboard-report-metric').filter({ hasText: c.t('paymentsReports.metric.netSalesAmount') }).locator('strong')
    check(await net.textContent(), '₼100.00')
    await c.page.getByRole('button', { name: c.t('reports160.viewCorrections'), exact: true }).click()
    await dialog(c).locator('tbody tr').first().waitFor()
    check(filterArgs(last(c)), expected)
    check([last(c).kind, last(c).period, last(c).from, last(c).to, last(c).dayStartHour], ['sales-corrections', 'custom', '2027-01-02', '2027-01-02', '3'])
    await dialog(c).getByRole('button', { name: c.t('reports160.originalAccount'), exact: true }).click()
    await dialog(c).getByRole('heading', { name: /Original account #11/ }).waitFor()
    await dialog(c).locator('tbody tr').first().waitFor()
    check(filterArgs(last(c)), expected)
    check([last(c).tableSessionId, last(c).dataRestaurantId, last(c).restaurantId], ['11', '1', '1'])
    check(await dialog(c).getByRole('region', { name: c.t('reports160.allTimeAccountTotals') }).count(), 0)
    check(await dialog(c).getByRole('link', { name: /Original order #1048/ }).getAttribute('href'), '/admin/orders/1048?restaurantId=1')
    await expectExport(dialog(c).getByRole('button', { name: c.t('dashboardReports.export') }), true)
    await c.page.keyboard.press('Escape')
  }
  await choose(c, 'sales-corrections')
  check(await filters.count(), 3)
  check(await filters.nth(2).locator('option[value="81"]').textContent(), 'Synthetic recorder (#81)')
  check(filterArgs(last(c)), expected)
  await expectExport(c.page.locator('.role-dashboard-report-export'), false)
  await filters.nth(2).selectOption('82')
  await settled(c, () => last(c)?.paymentRecorderId === '82')
  check(await mainTable(c).count(), 0)
  await c.page.locator('.role-dashboard-report-kind-select select').selectOption('waiter-commission')
  await settled(c, () => last(c)?.kind === 'waiter-commission')
  check(await filters.count(), 1)
  check(filterArgs(last(c)), [undefined, undefined, undefined])
  await c.close()
}

async function existingReports() {
  const c = await setup(2, 'en', false, undefined, { restaurantId: 2 })
  const kinds = await c.page.locator('.role-dashboard-report-kind-select option').evaluateAll(options => options.map(option => option.value))
  check(kinds.length, 20)
  for (const kind of kinds) {
    await c.page.locator('.role-dashboard-report-kind-select select').selectOption(kind)
    for (const period of periods) {
      await c.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth([...periods, 'custom'].indexOf(period)).click()
      await settled(c, () => last(c)?.kind === kind && last(c)?.period === period)
      check(last(c).kind, kind); check(last(c).period, period)
    }
  }
  await choose(c, 'account-sales')
  const finance = c.page.locator('.payments-v2-report-filters select')
  for (const [index, value] of ['4001', '71', '81'].entries()) { await finance.nth(index).selectOption(value); await mainTable(c).locator('tbody tr').first().waitFor() }
  check(await c.page.locator('.report-day-current strong').textContent(), '09:00')
  check(await mainTable(c).locator('tbody tr').count(), 2); check(await mainTable(c).getByText(c.t('paymentsReports.method4001') + ', ' + c.t('paymentsReports.method4002'), { exact: true }).count(), 2)
  check(await mainTable(c).getByText('Synthetic recorder', { exact: true }).count(), 2)
  const inspect = mainTable(c).locator('.report-detail-trigger').first(); await inspect.click(); await dialog(c).locator('tbody tr').first().waitFor()
  await c.page.locator('.role-dashboard-refresh').evaluate(el => el.focus())
  check(await dialog(c).evaluate(el => el.contains(document.activeElement)), true, 'Native modal keeps background inert')
  check([last(c).restaurantId, last(c).dataRestaurantId, last(c).dayStartHour, last(c).tableSessionId, last(c).paymentRecorderId], ['2', '2', '9', '801', '81'], 'Profile restaurant and saved local report hour are pinned')
  check(await dialog(c).getByText('Synthetic detail product', { exact: true }).count(), 1)
  const download = c.page.waitForEvent('download'); await dialog(c).getByRole('button', { name: c.t('dashboardReports.export'), exact: true }).click(); await download
  check(c.state.requests.filter(row => row.path.endsWith('/export')).at(-1).query.dataRestaurantId, '2')
  await c.page.keyboard.press('Escape'); await dialog(c).waitFor({ state: 'hidden' }); check(await inspect.evaluate(el => el === document.activeElement), true)
  await mainTable(c).locator('.report-detail-trigger').nth(1).click(); await dialog(c).locator('tbody tr').first().waitFor(); check(last(c).orderId, '902'); check(last(c).tableSessionId, undefined)
  await c.page.keyboard.press('Escape')
  await choose(c, 'product-profit'); await mainTable(c).locator('.report-detail-trigger').click(); await dialog(c).locator('tbody tr').first().waitFor(); check(last(c).itemId, '701'); await c.page.keyboard.press('Escape')
  await choose(c, 'waiter-sales'); check(await mainTable(c).getByText(c.t('paymentsReports.incomplete'), { exact: true }).count(), 1)
  await mainTable(c).locator('.report-detail-trigger').click(); await dialog(c).locator('tbody tr').first().waitFor(); check(last(c).kind, 'account-sales'); check(last(c).salesWaiterId, '71')
  await dialog(c).locator('.report-detail-trigger').first().click(); await dialog(c).getByText('Synthetic detail product', { exact: true }).waitFor(); check(last(c).salesWaiterId, '71'); check(last(c).dataRestaurantId, '2'); check(last(c).restaurantId, '2')
  await c.page.keyboard.press('Escape')
  await switchRestaurantProfile(c, 1, 'waiter-sales')
  check(last(c).dayStartHour, undefined); check(await c.page.locator('.report-day-current strong').textContent(), '03:00'); check(await c.page.locator('.role-dashboard-report-day-start').count(), 0)
  const selectedDownload = c.page.waitForEvent('download'); await c.page.locator('.role-dashboard-report-export').click(); await selectedDownload
  check(c.state.requests.filter(row => row.path.endsWith('/export')).at(-1).query.dayStartHour, '3', 'CSV retains the displayed effective report hour')
  await mainTable(c).locator('.report-detail-trigger').click(); await dialog(c).locator('tbody tr').first().waitFor(); check(last(c).restaurantId, '1'); check(last(c).dayStartHour, '3'); await c.page.keyboard.press('Escape')
  c.state.hold = q => q.dataRestaurantId === '1'
  await mainTable(c).locator('.report-detail-trigger').click(); await dialog(c).getByRole('status').waitFor()
  await c.page.keyboard.press('Escape'); await switchRestaurantProfile(c, 2, 'waiter-sales'); c.state.release?.(); c.state.hold = null
  check(await dialog(c).count(), 0); check(last(c).restaurantId, '2'); check(await c.page.locator('.report-day-current strong').textContent(), '09:00')
  c.state.fail = true; await c.page.locator('.role-dashboard-refresh').click(); await c.page.getByText('Synthetic AccessDenied', { exact: true }).waitFor(); check(await mainTable(c).count(), 0); check(await dialog(c).count(), 0)
  await c.close()
  const commission = await setup()
  await choose(commission, 'sales')
  await commission.page.locator('.payments-v2-report-filters select').nth(0).selectOption('4002'); await mainTable(commission).locator('tbody tr').first().waitFor()
  await commission.page.locator('.payments-v2-report-filters select').nth(1).selectOption('71'); await mainTable(commission).locator('tbody tr').first().waitFor()
  await commission.page.locator('.payments-v2-report-filters select').nth(2).selectOption('81'); await mainTable(commission).locator('tbody tr').first().waitFor()
  await choose(commission, 'waiter-commission')
  const waiter = commission.page.locator('.payments-v2-report-filters select')
  check(await waiter.count(), 1)
  check([last(commission).paymentMode, last(commission).salesWaiterId, last(commission).paymentMethodId, last(commission).paymentRecorderId], ['real', undefined, undefined, undefined])
  check(await waiter.locator('option[value="73"]').textContent(), '#73')
  check(await mainTable(commission).locator('th').filter({ hasText: commission.t('paymentsReports.column.commissionAccruedAt') }).count(), 1)
  check(await mainTable(commission).locator('th').filter({ hasText: commission.t('paymentsReports.column.servedAt') }).count(), 1)
  check(await mainTable(commission).getByText('0%', { exact: true }).count(), 1)
  check(await mainTable(commission).getByText('5%', { exact: true }).count(), 1)
  check(await mainTable(commission).getByText(commission.t('paymentsReports.incomplete'), { exact: true }).count(), 0)
  check(await commission.page.locator('.role-dashboard-report-metric').filter({ hasText: commission.t('paymentsReports.metric.knownCommissionAmount') }).getByText(/22\.44/).count(), 1, 'Use the server total, not a sum of visible rows')
  await waiter.selectOption('71'); await mainTable(commission).locator('tbody tr').first().waitFor()
  await commission.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(periods.indexOf('year')).click()
  await settled(commission, () => last(commission)?.kind === 'waiter-commission' && last(commission)?.period === 'year')
  check(await commission.page.locator('.payments-v2-months [data-month]').count(), 12)
  check(await commission.page.locator('.finance-months-desktop-detail dt').filter({ hasText: commission.t('paymentsReports.metric.commissionOrders') }).count(), 1)
  const commissionCsv = commission.page.waitForEvent('download'); await commission.page.locator('.role-dashboard-report-export').click(); await commissionCsv
  const commissionExport = commission.state.requests.filter(row => row.path.endsWith('/export')).at(-1).query
  check([commissionExport.kind, commissionExport.period, commissionExport.from, commissionExport.to, commissionExport.salesWaiterId], ['waiter-commission', 'year', '2026-01-01', '2026-12-31', '71'])
  check([commissionExport.paymentMethodId, commissionExport.paymentRecorderId, commissionExport.paymentMode], [undefined, undefined, 'real'])
  await waiter.selectOption('73'); await commission.page.getByText(commission.t('paymentsReports.commissionEmpty'), { exact: true }).waitFor()
  check(await mainTable(commission).count(), 0); check(last(commission).salesWaiterId, '73')
  await switchRestaurantProfile(commission, 2, 'waiter-commission')
  check([last(commission).restaurantId, last(commission).salesWaiterId], ['2', undefined])
  await commission.close()
  const exact = await setup(2, 'en', false, state => { state.commissionPrecision = true })
  await choose(exact, 'waiter-commission')
  check(await mainTable(exact).locator('tbody tr td:last-child').allTextContents(), ['₼0.005', '₼0.005'])
  const commissionTotal = exact.page.locator('.role-dashboard-report-metric').filter({ hasText: exact.t('paymentsReports.metric.knownCommissionAmount') }).locator('strong')
  check(await commissionTotal.textContent(), '₼0.01')
  await exact.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(periods.indexOf('year')).click()
  await settled(exact, () => last(exact)?.period === 'year' && last(exact)?.kind === 'waiter-commission')
  await exact.page.locator('.payments-v2-months [data-month="12"]').click()
  check(await exact.page.locator('.finance-months-desktop-detail [data-month-detail="amount"]').textContent(), '₼0.01')
  const precisionDownload = exact.page.waitForEvent('download'); await exact.page.locator('.role-dashboard-report-export').click()
  check(fs.readFileSync(await (await precisionDownload).path(), 'utf8'), 'feeAmount\r\n0.005\r\n0.005\r\n')
  await exact.close()

  const adjusted = await setup(2, 'en', false, state => { state.correctionLedger = true })
  await choose(adjusted, 'sales')
  const reportMetric = key => adjusted.page.locator('.role-dashboard-report-metric').filter({ hasText: adjusted.t(`paymentsReports.metric.${key}`) }).locator('strong')
  check(await reportMetric('salesAmount').textContent(), '₼120.00')
  check(await reportMetric('salesAdjustment').count(), 0)
  await choose(adjusted, 'waiter-commission')
  check(await reportMetric('knownCommissionAmount').textContent(), '₼6.00')
  adjusted.state.clockDay = '2027-01-02'
  await adjusted.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(0).click()
  await settled(adjusted, () => last(adjusted)?.period === 'today')
  check(await reportMetric('commissionAdjustment').textContent(), '-₼1.00')
  check(await reportMetric('netCommissionAmount').textContent(), '-₼1.00')
  await adjusted.page.getByRole('button', { name: adjusted.t('reports160.viewCorrections') }).click()
  await dialog(adjusted).locator('tbody tr').first().waitFor()
  check([last(adjusted).kind, last(adjusted).period, last(adjusted).from, last(adjusted).to], ['sales-corrections', 'custom', '2027-01-02', '2027-01-02'])
  check(await dialog(adjusted).getByText(adjusted.t('operationalReports.value.duplicate-sale'), { exact: true }).count(), 1)
  await dialog(adjusted).getByRole('button', { name: adjusted.t('reports160.originalAccount') }).click()
  await dialog(adjusted).getByRole('heading', { name: adjusted.t('reports160.allTimeAccountTotals') }).waitFor()
  check([last(adjusted).tableSessionId, last(adjusted).dataRestaurantId, last(adjusted).restaurantId, last(adjusted).salesWaiterId], ['11', '1', '1', undefined])
  check(await dialog(adjusted).getByRole('link', { name: /Original order #1048/ }).getAttribute('href'), '/admin/orders/1048?restaurantId=1')
  check(await dialog(adjusted).getByRole('region', { name: adjusted.t('reports160.allTimeAccountTotals') }).locator('dd').allTextContents(), ['₼120.00', '₼100.00', '₼6.00', '₼5.00'])
  const correctionDownload = adjusted.page.waitForEvent('download'); await dialog(adjusted).getByRole('button', { name: adjusted.t('dashboardReports.export') }).click()
  check(fs.readFileSync(await (await correctionDownload).path(), 'utf8'), 'orderId,sessionId,salesAdjustment,commissionAdjustment\r\n1048,11,-20,-1\r\n')
  await adjusted.page.keyboard.press('Escape')
  await choose(adjusted, 'sales-corrections')
  await adjusted.page.locator('.payments-v2-report-filters select').nth(1).selectOption('71'); await mainTable(adjusted).locator('tbody tr').first().waitFor()
  check([last(adjusted).salesWaiterId, last(adjusted).paymentMethodId, last(adjusted).paymentRecorderId, last(adjusted).paymentMode], ['71', undefined, undefined, 'real'])
  await adjusted.shot('sale-corrections-desktop')
  await adjusted.page.setViewportSize({ width: 320, height: 800 })
  check(await adjusted.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
  await adjusted.shot('sale-corrections-mobile')
  await adjusted.close()

  const orderPath = '/admin/orders/1048?restaurantId=1'
  const writes = s => s.state.requests.filter(row => row.path.endsWith('/closed-sale-corrections') && row.method === 'POST').map(row => JSON.parse(row.body))
  for (const mode of ['normal', 'before', 'after', 'stale', 'owner']) {
    const s = await setup(mode === 'owner' ? 2 : 3, 'en', orderPath)
    const panel = s.page.locator('.closed-sale-correction')
    if (mode === 'owner') {
      check(await panel.count(), 0); check(s.state.requests.some(row => row.path.includes('/closed-sale-corrections')), false); await s.close(); continue
    }
    await panel.getByLabel(s.t('saleCorrection.reason')).fill('Duplicate test sale')
    await panel.getByRole('button', { name: s.t('saleCorrection.review'), exact: true }).click()
    check(writes(s).length, 0)
    check(await panel.getByText(s.t('saleCorrection.accountingOnly'), { exact: true }).count(), 1)
    if (mode === 'before' || mode === 'after') s.state.correctionDrop = mode
    if (mode === 'stale') s.state.correctionRemaining = 1
    await panel.getByRole('button', { name: s.t('saleCorrection.confirm'), exact: true }).click()
    if (mode === 'stale') {
      await panel.getByText(s.t('saleCorrection.stale'), { exact: true }).waitFor()
      check(writes(s).length, 0); check(s.state.correctionReceipts.size, 0)
      await s.close(); continue
    }
    if (mode === 'before' || mode === 'after') {
      await panel.getByText(s.t('saleCorrection.checkUncertain'), { exact: true }).waitFor()
      await s.page.reload()
      await panel.getByRole('button', { name: s.t('saleCorrection.checkResult'), exact: true }).click()
      if (mode === 'before') {
        await panel.getByRole('button', { name: s.t('saleCorrection.retrySame'), exact: true }).click()
      }
    }
    await panel.getByText(`${s.t('saleCorrection.recorded')} #501`, { exact: true }).waitFor()
    const sent = writes(s)
    check(sent.length, mode === 'before' ? 2 : 1)
    if (mode === 'before') check(sent[0], sent[1], 'Same UUID and payload after a confirmed missing receipt')
    check([sent[0].orderItemId, sent[0].quantity, sent[0].expectedRemainingQuantity], [91, 1, 2])
    check(s.state.correctionReceipts.size, 1); check(s.state.correctionRemaining, 1)
    if (mode !== 'normal') check(s.state.requests.some(row => row.path.endsWith('/by-request/' + sent[0].requestId)), true)
    check(s.state.requests.some(row => row.method === 'POST' && row.path.includes('/refund')), false)
    if (mode === 'normal') await s.shot('sale-correction-manager-receipt')
    await s.close()
  }
  for (const [period, pinned, from, to, after] of [
    ['today', 'custom', '2026-12-21', '2026-12-21', '2026-12-22'],
    ['quarter', 'quarter', '2026-10-01', '2026-12-31', '2027-01-01'],
    ['year', 'year', '2026-01-01', '2026-12-31', '2027-01-01'],
  ]) {
    const s = await setup()
    await choose(s, 'account-sales')
    await s.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(periods.indexOf(period)).click()
    await settled(s, () => last(s)?.kind === 'account-sales' && last(s)?.period === period)
    check([last(s).from, last(s).to], [undefined, undefined])
    s.state.clockDay = after
    const csv = s.page.waitForEvent('download')
    await s.page.locator('.role-dashboard-report-export').click()
    const file = await csv
    check(file.suggestedFilename(), `ecafe-account-sales-${from}-${to}-h03.csv`)
    check(fs.readFileSync(await file.path(), 'utf8'), `from,to\r\n${from},${to}\r\n`)
    const exported = s.state.requests.filter(row => row.path.endsWith('/export')).at(-1).query
    check([exported.period, exported.from, exported.to, exported.dayStartHour], [pinned, from, to, '3'])
    await mainTable(s).locator('.report-detail-trigger').first().click(); await dialog(s).locator('tbody tr').first().waitFor()
    check([last(s).period, last(s).from, last(s).to, last(s).dayStartHour, last(s).restaurantId, last(s).dataRestaurantId], [pinned, from, to, '3', '1', '1'])
    if (period === 'year') check(await s.page.locator('.payments-v2-months [data-month]').count(), 12)
    await s.close()
  }
  for (const role of [1, 3]) {
    const s = await setup(role)
    for (const kind of ['account-sales', 'product-profit', 'waiter-sales', 'waiter-commission']) check(await s.page.locator(`option[value="${kind}"]`).count(), role === 3 ? 0 : 1)
    if (role === 1) { await s.page.locator('.role-dashboard-report-kind-select select').selectOption('waiter-commission'); await s.page.getByText(s.t('paymentsReports.selectRestaurant'), { exact: true }).waitFor(); check(s.state.requests.some(row => row.query.kind === 'waiter-commission'), false); await s.page.locator('.role-dashboard-scope select').selectOption('1'); await mainTable(s).locator('tbody tr').first().waitFor(); check(last(s).restaurantId, '1') }
    else check(s.state.requests.some(row => ['account-sales', 'product-profit', 'waiter-sales', 'waiter-commission'].includes(row.query.kind)), false)
    await s.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const s = await setup(2, language); await choose(s, 'account-sales')
    for (const width of [1440, 390, 320]) {
      await s.page.setViewportSize({ width, height: 1000 })
      for (const theme of ['light', 'dark']) {
        await s.page.evaluate(value => document.documentElement.dataset.theme = value, theme)
        check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
        await s.shot(`report-${language}-${width}-${theme}`)
        await mainTable(s).locator('.report-detail-trigger').first().click(); await dialog(s).locator('tbody tr').first().waitFor()
        check(await dialog(s).evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height <= innerHeight }), true)
        await s.shot(`detail-${language}-${width}-${theme}`); await s.page.keyboard.press('Escape')
      }
    }
    await choose(s, 'waiter-commission')
    for (const [width, theme] of [[1440, 'light'], [390, 'dark'], [320, 'dark']]) {
      await s.page.setViewportSize({ width, height: 1000 })
      await s.page.evaluate(value => document.documentElement.dataset.theme = value, theme)
      check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
      check(await s.page.getByText(s.t('paymentsReports.commissionCoverage'), { exact: true }).count(), 1)
      await s.shot(`commission-${language}-${width}-${theme}`)
    }
    await s.close()
  }
  for (const mode of ['conflict', 'conflict-reselect', 'drop', 'legacy', 'unchanged']) {
    const s = await setup(3, 'en', true, state => { if (mode === 'legacy') state.legacy = true })
    const field = s.page.locator('.restaurant-report-day select'), save = s.page.locator('form.admin-panel button[type=submit]')
    if (mode === 'legacy') { check(await field.count(), 0); await s.close(); continue }
    await field.waitFor(); check(await field.inputValue(), '3')
    if (mode !== 'unchanged') await field.selectOption('6')
    s.state[mode === 'conflict-reselect' ? 'conflict' : mode] = true
    await save.click()
    if (mode === 'unchanged') { await s.page.waitForURL('**/admin/restaurants/1'); const body = JSON.parse(s.state.requests.find(row => row.method === 'PUT').body); check(body.reportDayStartHour, undefined); check(body.expectedReportDayVersion, undefined); await s.close(); continue }
    await s.page.getByRole('button', { name: s.t('reports160.checkSetting'), exact: true }).waitFor(); check(await save.isDisabled(), true)
    const first = JSON.parse(s.state.requests.find(row => row.method === 'PUT').body); check(first.expectedReportDayVersion, '9007199254740993'); check(first.reportDayStartHour, 6)
    await s.page.getByRole('button', { name: s.t('reports160.checkSetting'), exact: true }).click(); await s.page.getByRole('button', { name: s.t('reports160.acceptSetting'), exact: true }).waitFor()
    check(s.state.requests.filter(row => row.method === 'PUT').length, 1, 'Readback is not another write or whole-form success')
    await s.page.getByRole('button', { name: s.t('reports160.acceptSetting'), exact: true }).click(); check(await field.inputValue(), '6'); check(await save.isEnabled(), true)
    const selected = mode === 'conflict-reselect' ? '3' : '6'
    if (mode === 'conflict-reselect') await field.selectOption(selected)
    await save.click(); await s.page.waitForURL('**/admin/restaurants/1')
    const writes = s.state.requests.filter(row => row.method === 'PUT'), second = JSON.parse(writes[1].body)
    check(writes.length, 2); check(second.expectedReportDayVersion, mode === 'drop' ? undefined : '9007199254740994')
    check(second.reportDayStartHour, mode === 'drop' ? undefined : Number(selected))
    await s.page.goto(origin + '/admin/restaurants/1/edit'); await field.waitFor(); check(await field.inputValue(), selected, 'Persisted setting survives reload without a request-local fallback')
    await s.close()
  }
}
async function correctionFormLayout() {
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup(3, language, '/admin/orders/1048?restaurantId=1')
    const panel = c.page.locator('.closed-sale-correction')
    const mode = panel.locator('select').nth(1)
    const quantity = panel.getByRole('spinbutton', { name: c.t('saleCorrection.quantity'), exact: true })
    const reason = panel.getByLabel(c.t('saleCorrection.reason'), { exact: true })
    const review = panel.getByRole('button', { name: c.t('saleCorrection.review'), exact: true })
    const reviewHeading = panel.getByRole('heading', { name: c.t('saleCorrection.reviewHeading'), exact: true })
    const confirm = panel.getByRole('button', { name: c.t('saleCorrection.confirm'), exact: true })
    const body = 'Duplicate sale reference ' + 'detail '.repeat(48).trim()
    await reason.fill(body)
    check(await quantity.evaluate(input => {
      const id = input.getAttribute('aria-describedby')
      return id ? document.getElementById(id)?.textContent?.trim() : null
    }), `${c.t('saleCorrection.remaining')}: 2`)
    await quantity.fill('2')
    await mode.selectOption('duplicate-sale')
    for (const width of [1440, 390, 320]) {
      await c.page.setViewportSize({ width, height: 960 })
      for (const theme of ['light', 'dark']) {
        await c.page.evaluate(value => document.documentElement.dataset.theme = value, theme)
        const layout = await panel.evaluate(el => {
          const inputs = [...el.querySelectorAll('fieldset :is(select, input)')].map(control => control.getBoundingClientRect())
          const bounds = el.getBoundingClientRect()
          const action = el.querySelector('button[type=submit]').getBoundingClientRect()
          return { columns: new Set(inputs.slice(0, 3).map(cell => Math.round(cell.left))).size,
            heights: inputs.map(cell => cell.height), reasonFull: Math.abs(inputs[3].right - inputs[2].right) <= 1,
            widthOK: bounds.right <= innerWidth + 1 && action.right <= bounds.right, fullButton: Math.abs(action.width - inputs[3].width) <= 1 }
        })
        check(layout, { columns: width === 1440 ? 3 : 1, heights: [44, 44, 44, 44],
          reasonFull: true, widthOK: true, fullButton: width !== 1440 }, `${language}/${width}/${theme}`)
        if (language === 'az' && width === 1440 && theme === 'light') {
          await panel.screenshot({ path: path.join(output, 'correction-form-desktop.png') }); shots++
        }
        await reason.focus()
        await c.page.keyboard.press('Tab')
        check(await review.evaluate(el => document.activeElement === el), true)
        check(await review.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'), true)
        await review.press('Enter')
        check(await reviewHeading.evaluate(el => document.activeElement === el), true)
        check(await panel.locator('.closed-sale-correction-summary dd').allTextContents(),
          ['Tea & dessert', '2', c.t('operationalReports.value.duplicate-sale'), body])
        check(await confirm.isEnabled(), true)
        check(await panel.locator('.closed-sale-correction-review').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
        if (language === 'az' && width === 390 && theme === 'dark') {
          await panel.screenshot({ path: path.join(output, 'correction-form-mobile-review.png') }); shots++
        }
        await panel.getByRole('button', { name: c.t('saleCorrection.back'), exact: true }).click()
        check(await panel.locator('select').first().evaluate(el => document.activeElement === el), true)
        check(await reason.inputValue(), body)
        check(await quantity.inputValue(), '2')
        check(await mode.inputValue(), 'duplicate-sale')
      }
    }
    check(c.state.requests.filter(row => row.method === 'POST' && row.path.endsWith('/closed-sale-corrections')).length, 0)
    await c.close()
  }
}
async function monthlyChart() {
  const names = {
    az: 'Yanvar Fevral Mart Aprel May İyun İyul Avqust Sentyabr Oktyabr Noyabr Dekabr',
    en: 'January February March April May June July August September October November December',
    ru: 'Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь',
  }
  const amounts = [3480, 5650, 0, 6980, 6230, -1360, 8240, 7620, null, 9340, 8640, 10840]
  for (const language of Object.keys(names)) {
    const c = await setup(2, language, false, state => {
      state.chartMonths = amounts.map((amount, i) => ({ month: i + 1, amount,
        quantity: amount === null || amount < 0 ? null : i === 2 ? 0 : i + 1, incomplete: i === 8 || i === 10 }))
    }, { hasTouch: language === 'az' })
    await choose(c, 'sales')
    const chart = c.page.locator('.finance-months')
    check(await chart.count(), 0, 'Monthly chart is not shown for the daily report')
    const year = c.page.locator('.role-dashboard-toolbar fieldset').first().getByRole('button').nth(periods.indexOf('year'))
    await c.page.emulateMedia({ reducedMotion: 'no-preference' })
    await year.click()
    await chart.waitFor()
    const month = n => chart.locator(`button[data-month="${n}"]`)
    const reading = chart.locator('.finance-months-reading:visible')
    const currency = reading.locator('[data-month-detail="amount"]')
    check(await chart.locator('.finance-months-name').allTextContents(), names[language].split(' '))
    check(await chart.getByRole('group').count(), 4)
    check(await month(12).getAttribute('aria-pressed'), 'true')
    check(await chart.locator('.finance-months-grid [data-zero]').evaluateAll(lines => new Set(lines.map(line => line.style.getPropertyValue('--tick'))).size), 1)
    const stem = month(6).locator('.finance-months-stem')
    const point = month(6).locator('.finance-months-point')
    check(await stem.evaluate(el => { const css = getComputedStyle(el); return [css.animationName, css.animationIterationCount, css.animationDelay, css.transformOrigin.split(' ')[1]] }),
      ['finance-months-stem-in', '1', '0.12s', '0px'])
    check(await point.evaluate(el => getComputedStyle(el).animationName), 'finance-months-point-in')
    check(await chart.locator('.finance-months-highlight').evaluate(el => getComputedStyle(el).transitionDuration), '0.25s')
    await c.page.emulateMedia({ reducedMotion: 'reduce' })
    check(await stem.evaluate(el => getComputedStyle(el).animationName), 'none')
    check(await point.evaluate(el => getComputedStyle(el).animationName), 'none')
    check(await chart.locator('.finance-months-highlight').evaluate(el => getComputedStyle(el).transitionDuration), '0s')
    await month(6).focus()
    await month(6).press('Enter')
    check(await month(6).getAttribute('aria-pressed'), 'true')
    check(await month(6).evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'), true)
    check(await currency.getAttribute('data-negative'), 'true')
    check((await currency.textContent()).includes('1360') || /1\D360/.test(await currency.textContent()), true)
    check(await reading.locator('[data-month-detail="quantity"]').count(), 0)
    await month(3).click()
    check(await month(3).getAttribute('data-state'), 'zero')
    check(await month(3).locator('.finance-months-stem').count(), 0)
    check(await reading.locator('[data-month-detail="quantity"]').textContent(), '0')
    await month(9).click()
    check(await month(9).getAttribute('data-state'), 'missing')
    check(await month(9).getAttribute('aria-label').then(label => label.includes(c.t('paymentsReports.incomplete'))), true)
    check(await currency.textContent(), c.t('paymentsReports.incomplete'))
    await month(11).click()
    check(await reading.locator('small').textContent(), c.t('paymentsReports.incomplete'))
    for (const width of [1440, 390, 320]) {
      await c.page.setViewportSize({ width, height: 900 })
      for (const theme of ['light', 'dark']) {
        await c.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
        if (language === 'az' && width < 1440) await month(6).tap()
        else await month(width === 1440 ? 12 : 6).click()
        check(await reading.count(), 1)
        check(await chart.locator('.finance-months-quarter-detail:visible').count(), width === 1440 ? 0 : 1)
        const geometry = await chart.evaluate(el => {
          const labels = [...el.querySelectorAll('.finance-months-name')]
          return {
            fits: el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1,
            readable: labels.every(label => label.scrollWidth <= label.clientWidth + 1 && label.scrollHeight <= label.clientHeight + 1),
            targets: labels.every(label => label.parentElement.getBoundingClientRect().width >= 44),
            columns: new Set([...el.querySelectorAll('.finance-months-quarter')].map(quarter => Math.round(quarter.getBoundingClientRect().left))).size,
          }
        })
        check(geometry, { fits: true, readable: true, targets: true, columns: width === 1440 ? 4 : 1 }, `${language}/${width}/${theme}`)
        if (width < 1440) check(await chart.locator('.finance-months-quarter[data-active] [data-month-detail="name"]').textContent(), names[language].split(' ')[5])
        if (language === 'az' && (width === 1440 || width === 390) && theme === (width === 1440 ? 'light' : 'dark')) {
          await chart.screenshot({ path: path.join(output, `months-${width}-${theme}.png`), animations: 'disabled' }); shots++
        }
      }
    }
    check(c.state.requests.filter(req => req.method === 'GET' && req.query.kind === 'sales' && req.query.period === 'year').length, 1,
      'Month selection does not refetch the report')
    await c.close()
  }
}
try {
  const focused = process.env.REPORTS_160_PAYMENT_FILTER_ONLY === '1'
  if (process.env.REPORT_ACCESS_RECOVERY_ONLY === '1') { await csvEntitlementRecovery(); await staleCsvEntitlementRecovery() }
  else if (process.env.REPORT_ACCESS_WINDOWS_ONLY === '1') await reportEntitlementWindows()
  else if (process.env.REPORTS_160_MONTHS_ONLY === '1') await monthlyChart()
  else if (focused) await correctionFilterFollowup()
  else { await reportEntitlementWindows(); await csvEntitlementRecovery(); await staleCsvEntitlementRecovery(); await correctionFormLayout(); await existingReports() }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ passed: true, checks, screenshots: shots, focused, boundary: 'compiled real application; synthetic API/auth/financial data; no real SQL or financial writes' }, null, 2))
  console.log(`PASS ${checks} #160 built-app mocked browser checks / ${shots} screenshots; no real SQL/auth/payment write claim`)
} catch (error) { if (active) { await active.shot('failure').catch(() => {}); console.error((await active.page.locator('body').innerText()).slice(-6000)) }; throw error }
finally { await browser.close() }
