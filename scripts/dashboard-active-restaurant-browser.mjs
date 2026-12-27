import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { reports160Fixture } from './reports-160-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const origin = 'http://127.0.0.1:59831', dist = path.resolve('dist')
const names = { 1: 'Fixture restaurant 1', 2: 'Fixture restaurant 2' }
const evidence = process.env.DASHBOARD_SCOPE_OUTPUT
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
let checks = 0
const defer = () => { let resolve; const promise = new Promise(resolvePromise => { resolve = resolvePromise }); return { promise, resolve } }
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }
async function observed(promise, label) {
  let timeout
  try { return await Promise.race([promise, new Promise((_, reject) => { timeout = setTimeout(() => reject(Error(label)), 12000) })]) }
  finally { clearTimeout(timeout) }
}

async function setup(role, url, holdProfile = false) {
  const fixture = reports160Fixture(role)
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, reducedMotion: 'reduce' })
  await context.addInitScript(role => {
    localStorage.setItem('ecafe.language', 'en')
    if (role !== 1) localStorage.setItem('ecafe.activeProfile.42', `2:${role}`)
  }, role)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(value => {
    if (String(value).includes('protocol')) socket.send('{}\x1e')
  }))
  const records = [], holds = [], errors = [], downloads = []
  const profileGate = holdProfile ? defer() : null
  const firstProfile = defer()
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname
    if (u.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'scope', connectionToken: 'scope', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    if (p === '/api/v1/profile') {
      firstProfile.resolve()
      await profileGate?.promise
    }
    const result = await fixture.respond({ url: u.href, method: req.method(), body: req.postData() || '', headers: req.headers() })
    if (/^\/api\/v1\/dashboard\/(platform|owner|manager)(?:\/reports(?:\/export)?)?$/.test(p)) {
      const restaurant = u.searchParams.get('restaurantId')
      const record = {
        path: p, restaurant, header: req.headers()['x-active-restaurant-id'], kind: u.searchParams.get('kind'), detail: u.searchParams.get('dataRestaurantId'),
        dayStart: u.searchParams.get('dayStartHour'), from: u.searchParams.get('from'), to: u.searchParams.get('to'),
      }
      records.push(record)
      const hold = holds.find(item => !item.used && item.match(record))
      if (hold) { hold.used = true; hold.seen.resolve(record); await hold.release.promise }
      try {
        if (hold?.failure) {
          return await route.fulfill({ status: hold.status, json: { message: hold.failure } })
        }
        if (!p.endsWith('/export')) {
          const payload = JSON.parse(result.body)
          const id = Number(restaurant || 1), label = hold?.marker || names[id]
          if (payload.data.branchRows) payload.data.branchRows = [{
            restaurantId: id, name: label, branchName: null, isActive: true, reservationCount: 1, orderCount: 1,
            orderAmount: id * 10, collectedAmount: 0, refundedAmount: 0, contractId: null,
          }]
          if (payload.data.view === 'manager') payload.data.metrics = [{ key: 'todayReservations', value: id, unit: 'count', previousValue: null, changePercent: null }]
          if (payload.data.kind === 'orders') {
            payload.data.orders = [{
              id: id * 10, restaurantId: id, restaurantName: label, tableName: 'Fixture table', tableSessionId: id, sourceId: 1,
              statusId: 2005, openedAtUtc: '2026-12-21T08:00:00Z', sentToKitchenAtUtc: null, servedAtUtc: null,
              itemQuantity: 1, itemSubtotal: 10, confirmedAmount: 10,
            }]
            payload.data.totalRows = 1
          }
          if (payload.data.orders) for (const row of payload.data.orders) { row.restaurantId = id; row.restaurantName = label }
          if (payload.data.detail?.rows) for (const row of payload.data.detail.rows) payload.data.detail.columns.forEach((column, i) => {
            if (column.key === 'restaurantId') row.cells[i].number = id
            if (column.key === 'restaurant') row.cells[i].text = label
          })
          return await route.fulfill({ ...result, body: JSON.stringify(payload) })
        }
        return await route.fulfill(result)
      } catch (error) {
        if (!hold) throw error
      } finally { hold?.done.resolve() }
    }
    if (result) return route.fulfill(result)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: type[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('download', download => downloads.push(download))
  await page.goto(origin + url)
  return {
    page, records, downloads, firstProfile, profileGate,
    fixed: page.locator('.role-dashboard-fixed-scope strong'),
    picker: page.locator('.role-dashboard-scope select'),
    reportTable: page.locator('.role-dashboard-reports > .role-dashboard-report-table-scroll'),
    async switchTo(id) {
      await page.locator('summary.user-pill').click()
      await page.locator('.user-profile-option').filter({ hasText: names[id] }).click()
      await page.waitForURL(origin + '/admin')
      await page.locator('.role-dashboard-fixed-scope strong').getByText(names[id], { exact: true }).waitFor()
    },
    hold(match, marker, failure, status = 500) {
      const item = { match, marker, failure, status, seen: defer(), release: defer(), done: defer() }
      holds.push(item)
      return item
    },
    async close() { for (const hold of holds) hold.release.resolve(); check(errors, []); await context.close() },
  }
}

const scoped = (records, id) => {
  assert.ok(records.length > 0)
  check([...new Set(records.map(r => r.restaurant))], [id], 'All dashboard requests use the selected restaurant')
  check([...new Set(records.map(r => r.header))], [id], 'Request query and active-profile header agree')
}

try {
  const owner = await setup(2, '/admin?view=reports', true)
  await observed(owner.firstProfile.promise, 'Profile lookup did not start')
  check(owner.records.length, 0, 'No global dashboard request while the active profile is unresolved')
  owner.profileGate.resolve()
  await owner.reportTable.getByText(names[2], { exact: true }).first().waitFor()
  check(await owner.fixed.textContent(), names[2])
  check(await owner.picker.count(), 0)
  check(owner.records[0].path, '/api/v1/dashboard/owner/reports')
  scoped(owner.records, '2')
  check(await owner.page.locator('.report-day-current strong').textContent(), '09:00')

  const kind = owner.page.locator('.role-dashboard-report-kind-select select')
  await kind.selectOption('account-sales')
  await owner.reportTable.locator('tbody tr .report-detail-trigger').first().click()
  const drilldown = owner.page.locator('dialog.report-detail-dialog')
  await drilldown.locator('tbody tr').first().waitFor()
  check(owner.records.at(-1).detail, '2')
  scoped(owner.records, '2')
  const detailCsv = owner.page.waitForEvent('download')
  await drilldown.getByRole('button', { name: 'Download CSV', exact: true }).click()
  await detailCsv
  check(owner.records.at(-1).path, '/api/v1/dashboard/owner/reports/export')
  check(owner.records.at(-1).detail, '2')
  scoped(owner.records, '2')
  await owner.page.keyboard.press('Escape')

  const csv = owner.hold(req => req.path.endsWith('/export'))
  const report = owner.hold(req => req.path.endsWith('/reports'), 'Stale restaurant report')
  await owner.page.locator('.role-dashboard-report-export').click()
  check((await observed(csv.seen.promise, 'Owner export did not start')).restaurant, '2')
  await owner.page.locator('.role-dashboard-refresh').click()
  check((await observed(report.seen.promise, 'Owner report refresh did not start')).restaurant, '2')
  const startB = owner.records.length
  await owner.switchTo(1)
  await owner.page.locator('.role-dashboard-table-scroll').getByText(names[1], { exact: true }).waitFor()
  check(await owner.picker.count(), 0)
  scoped(owner.records.slice(startB), '1')

  const newOverview = owner.hold(req => req.path === '/api/v1/dashboard/owner' && req.restaurant === '2')
  const startA = owner.records.length
  await owner.switchTo(2)
  await observed(newOverview.seen.promise, 'Returning owner overview did not start')
  check(await owner.page.locator('.role-dashboard-table-scroll').count(), 0, 'No cached A rows in the new A scope')
  csv.release.resolve()
  report.release.resolve()
  await observed(Promise.all([csv.done.promise, report.done.promise]), 'Held requests did not finish')
  newOverview.release.resolve()
  await owner.page.locator('.role-dashboard-table-scroll').getByText(names[2], { exact: true }).waitFor()
  check(await owner.page.getByText('Stale restaurant report', { exact: true }).count(), 0)
  check(owner.downloads.length, 1, 'Aborted old-scope CSV cannot download after A → B → A')
  scoped(owner.records.slice(startA), '2')
  const failure = owner.hold(req => req.path === '/api/v1/dashboard/owner', undefined, 'Synthetic overview failure')
  await owner.page.locator('.role-dashboard-refresh').click()
  await observed(failure.seen.promise, 'Overview refresh did not start')
  failure.release.resolve()
  await owner.page.getByRole('alert').first().waitFor()
  await owner.page.getByRole('tab', { name: 'Reports', exact: true }).click()
  await owner.reportTable.getByText(names[2], { exact: true }).first().waitFor()
  check(await owner.page.getByRole('alert').count(), 0, 'Overview failure does not block the scoped report')
  scoped(owner.records.slice(startA), '2')
  if (evidence) {
    fs.mkdirSync(evidence, { recursive: true })
    await owner.page.locator('.role-dashboard-toolbar').screenshot({ path: path.join(evidence, 'owner-fixed-restaurant.png') })
  }
  await owner.close()

  const manager = await setup(3, '/admin')
  await manager.page.locator('.role-dashboard-metric').first().waitFor()
  check(manager.records[0].path, '/api/v1/dashboard/manager')
  check(await manager.fixed.textContent(), names[2])
  await manager.page.getByRole('tab', { name: 'Reports', exact: true }).click()
  await manager.reportTable.getByText(names[2], { exact: true }).first().waitFor()
  scoped(manager.records, '2')
  check(await manager.page.locator('option[value=sales]').count(), 0)
  await manager.close()

  const platform = await setup(1, '/admin?view=reports')
  await platform.picker.locator('option[value="2"]').waitFor({ state: 'attached' })
  await platform.reportTable.locator('tbody tr').first().waitFor()
  check(await platform.picker.inputValue(), '')
  check(platform.records.some(r => r.path === '/api/v1/dashboard/platform/reports' && r.restaurant === null), true)
  await platform.picker.selectOption('2')
  await platform.reportTable.getByText(names[2], { exact: true }).first().waitFor()
  check(platform.records.at(-1).restaurant, '2')
  check(await platform.fixed.count(), 0)
  await platform.page.locator('.role-dashboard-report-kind-select select').selectOption('account-sales')
  await platform.reportTable.locator('.report-detail-trigger').first().waitFor()
  const metadata = record => record.path === '/api/v1/dashboard/platform'
  const mainReport = record => record.path.endsWith('/reports') && !record.detail
  const exportButton = platform.page.locator('.role-dashboard-report-export')
  const warning = platform.page.getByText('The restaurant list could not be refreshed.', { exact: true })
  const selectionLabel = await platform.picker.locator('option:checked').textContent()
  const metadataFailure = platform.hold(metadata, undefined, 'Synthetic metadata 500')
  const healthy = platform.hold(mainReport, 'Refreshed restaurant 2 report')
  const before = platform.records.length
  await platform.page.locator('.role-dashboard-refresh').click()
  await observed(Promise.all([metadataFailure.seen.promise, healthy.seen.promise]), 'Metadata and report did not refresh')
  healthy.release.resolve()
  await platform.reportTable.getByText('Refreshed restaurant 2 report', { exact: true }).first().waitFor()
  metadataFailure.release.resolve()
  await warning.or(platform.page.getByText('Synthetic metadata 500', { exact: true })).waitFor()
  check(await platform.picker.inputValue(), '2')
  check(await platform.picker.locator('option:checked').textContent(), selectionLabel)
  check(await platform.reportTable.getByText('Refreshed restaurant 2 report', { exact: true }).count() > 0, true)
  check(await warning.count(), 1)
  check(await exportButton.isEnabled(), true)
  const csvDownload = platform.page.waitForEvent('download')
  await exportButton.click()
  const filename = (await csvDownload).suggestedFilename()
  const exportQuery = platform.records.at(-1)
  check([exportQuery.restaurant, exportQuery.kind, exportQuery.dayStart], ['2', 'account-sales', '9'])
  check(filename, `ecafe-account-sales-${exportQuery.from}-${exportQuery.to}-h09.csv`)
  await platform.reportTable.locator('.report-detail-trigger').first().click()
  const platformDetail = platform.page.locator('dialog.report-detail-dialog')
  await platformDetail.locator('tbody tr').first().waitFor()
  check([platform.records.at(-1).restaurant, platform.records.at(-1).detail, platform.records.at(-1).dayStart], ['2', '2', '9'])
  await platform.page.keyboard.press('Escape')
  check(platform.records.slice(before).filter(record => record.path !== '/api/v1/dashboard/platform').every(record => record.restaurant === '2'), true)

  await platform.page.locator('.role-dashboard-refresh').click()
  await warning.waitFor({ state: 'hidden' })
  check(await platform.picker.inputValue(), '2')
  check(await exportButton.isEnabled(), true)

  const reportFailure = platform.hold(mainReport, undefined, 'Synthetic report 500')
  await platform.page.locator('.role-dashboard-refresh').click()
  await observed(reportFailure.seen.promise, 'Report failure fixture was not requested')
  reportFailure.release.resolve()
  await platform.page.getByText('Synthetic report 500', { exact: true }).waitFor()
  check(await platform.reportTable.count(), 0)
  check(await exportButton.isDisabled(), true)
  check(await platform.picker.inputValue(), '2')
  await platform.page.locator('.role-dashboard-refresh').click()
  await platform.reportTable.locator('tbody tr').first().waitFor()

  const denied = platform.hold(metadata, undefined, 'Synthetic metadata access denied', 403)
  const pendingCsv = platform.hold(record => record.path.endsWith('/export'))
  const downloadCount = platform.downloads.length
  await exportButton.click()
  await observed(pendingCsv.seen.promise, 'Held CSV did not start')
  await platform.page.locator('.role-dashboard-refresh').click()
  await observed(denied.seen.promise, 'Metadata denial fixture was not requested')
  denied.release.resolve()
  await platform.page.getByText('Synthetic metadata access denied', { exact: true }).waitFor()
  pendingCsv.release.resolve()
  await observed(pendingCsv.done.promise, 'Held CSV did not settle')
  check(await platform.reportTable.count(), 0)
  check(await exportButton.isDisabled(), true)
  check(await platform.picker.locator('option[value="2"]').textContent(), '#2', 'Do not expose a cached name after access denial')
  check(platform.downloads.length, downloadCount, 'Access denial aborts the in-flight CSV')
  const deniedRetry = platform.hold(metadata, undefined, 'Synthetic metadata retry 500')
  await platform.page.locator('.role-dashboard-refresh').click()
  await observed(deniedRetry.seen.promise, 'Metadata retry did not start')
  deniedRetry.release.resolve()
  await observed(deniedRetry.done.promise, 'Metadata retry did not settle')
  check(await platform.reportTable.count(), 0, 'Transient failure does not undo a known denial')
  await platform.page.locator('.role-dashboard-refresh').click()
  await platform.reportTable.locator('tbody tr').first().waitFor()
  check(await platform.picker.inputValue(), '2')
  check(await platform.picker.locator('option:checked').textContent(), selectionLabel)
  await platform.close()
  console.log(`PASS ${checks} dashboard active-restaurant browser checks; synthetic API/auth only`)
} finally { await browser.close() }
