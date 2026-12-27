import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { paymentReportFixture } from './payments-reports-report-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59973', dist = path.resolve('dist'), output = process.env.PAYMENTS_REPORT_OUTPUT || 'dist/payments-report-browser'
fs.mkdirSync(output, { recursive: true })
let checks = 0, shots = 0, active
const check = (a, b, label) => { assert.deepEqual(a, b, label); checks++ }
const copy = language => JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`))
async function setup(role = 2, language = 'en') {
  const fixture = paymentReportFixture(role, language), context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', acceptDownloads: true })
  await context.addInitScript(({ role, language }) => { localStorage.setItem('ecafe.language', language); if (role !== 1) localStorage.setItem('ecafe.activeProfile.42', `1:${role}`) }, { role, language })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url())
    if (u.origin !== origin) return route.abort()
    if (u.pathname.endsWith('/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'report', connectionToken: 'report', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    const result = await fixture.respond({ url: u.href, method: req.method(), body: req.postData() || '', headers: req.headers() })
    if (result) return route.fulfill(result)
    const file = path.resolve(dist, path.extname(u.pathname) ? u.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(), errors = []; page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message))
  const messages = copy(language), c = { ...fixture, context, page, t: key => messages['ui.' + key], async close() { check(errors, []); await context.close() }, async shot(name) { await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true }); shots++ } }
  active = c; await page.goto(origin + '/admin?view=reports'); await page.locator('.role-dashboard-report-kind-select select').waitFor(); return c
}
const kind = c => c.page.locator('.role-dashboard-report-kind-select select')
const detail = c => c.page.locator('.role-dashboard-reports > .role-dashboard-report-table-scroll')
const last = c => c.state.requests.filter(row => row.path.endsWith('/reports')).at(-1)
async function choose(c, value) { await kind(c).selectOption(value); await detail(c).locator('tbody tr').first().waitFor() }
try {
  for (const role of [1, 2, 3]) {
    const c = await setup(role)
    check(await kind(c).locator('option[value=sales]').count(), role === 3 ? 0 : 1)
    check(await kind(c).locator('option[value=purchases]').count(), role === 3 ? 0 : 1)
    check(await kind(c).locator('option[value=production]').count(), role === 3 ? 0 : 1)
    check(await kind(c).locator('option[value=product-sales]').count(), role === 3 ? 0 : 1)
    if (role === 3) { check(c.state.requests.some(row => ['sales', 'purchases', 'production'].includes(row.query.kind)), false); await c.close(); continue }
    if (role === 1) {
      await kind(c).selectOption('sales'); await c.page.getByText(c.t('paymentsReports.selectRestaurant'), { exact: true }).waitFor()
      check(c.state.requests.some(row => row.query.kind === 'sales'), false, 'Platform requires explicit restaurant before financial GET')
      await c.page.locator('.role-dashboard-scope select').selectOption('1'); await detail(c).locator('tbody tr').first().waitFor()
    } else await choose(c, 'sales')
    check(last(c).query.kind, 'sales'); check(await c.page.getByText(c.t('paymentsReports.incomplete'), { exact: true }).count(), 3)
    check(await c.page.locator('.role-dashboard-report-metric').filter({ hasText: c.t('paymentsReports.metric.grossProfit') }).count(), 0, 'No invented aggregate profit when historical cost is missing')
    const filter = c.page.locator('.payments-v2-report-filters select')
    await filter.nth(0).selectOption('4001'); await detail(c).locator('tbody tr').first().waitFor()
    await filter.nth(1).selectOption('71'); await detail(c).locator('tbody tr').first().waitFor()
    await filter.nth(2).selectOption('81'); await detail(c).locator('tbody tr').first().waitFor()
    check([last(c).query.paymentMethodId, last(c).query.salesWaiterId, last(c).query.paymentRecorderId], ['4001', '71', '81'])
    check(await filter.nth(1).locator('option[value="72"]').innerText(), '#72', 'Deleted actor uses real ID, not a fabricated name')
    const nextButton = c.page.getByRole('button', { name: c.t('shared.ui.pagination_controls.novbeti_sehife_b7c4a2'), exact: true })
    await nextButton.click(); await detail(c).getByText('Synthetic served product page 2', { exact: true }).waitFor()
    check(last(c).query.pageIndex, '2'); check(last(c).query.paymentRecorderId, '81')
    await c.page.getByRole('button', { name: c.t('dashboard.period.year'), exact: true }).click(); await c.page.locator('.payments-v2-months [data-month]').last().waitFor()
    check(await c.page.locator('.payments-v2-months [data-month]').count(), 12); check(last(c).query.pageIndex, '1')
    const download = c.page.waitForEvent('download'); await c.page.locator('.role-dashboard-report-export').click(); await download
    check(c.state.requests.filter(row => row.path.endsWith('/export')).at(-1).query.salesWaiterId, '71')
    await choose(c, 'purchases'); check(await c.page.locator('.payments-v2-report-filters').count(), 0)
    check(last(c).query.paymentMethodId, undefined); check(last(c).query.salesWaiterId, undefined); check(last(c).query.paymentRecorderId, undefined)
    check(await c.page.locator('.payments-v2-months [data-month]').count(), 12)
    await choose(c, 'production'); check(await detail(c).getByText(c.t('paymentsReports.incomplete'), { exact: true }).count(), 3)
    await choose(c, 'product-sales'); await c.page.getByText('Synthetic least positive', { exact: true }).waitFor()
    check(await c.page.locator('.payments-v2-ranks tbody tr').count(), 2)
    check(last(c).query.productView, 'sales'); check(last(c).query.salesWaiterId, undefined)
    await c.page.getByRole('button', { name: c.t('paymentsReports.never-sold'), exact: true }).click(); await c.page.locator('.role-dashboard-context').filter({ hasText: c.t('paymentsReports.allHistory') }).waitFor()
    check(last(c).query.productView, 'never-sold'); check(await c.page.locator('.payments-v2-ranks').count(), 0)
    check(await c.page.locator('.role-dashboard-toolbar fieldset').count(), 0, 'Never-sold history does not imply a selected reporting period')
    c.state.fail = true; await c.page.locator('.role-dashboard-refresh').click(); await c.page.getByText('Synthetic access denied', { exact: true }).waitFor()
    check(await detail(c).count(), 0, 'Failed refresh must not retain financial history as current data')
    c.state.fail = false; c.state.failMetadata = true
    await c.page.locator('.role-dashboard-refresh').click()
    if (role === 1) {
      await c.page.getByText('Synthetic metadata denied', { exact: true }).waitFor()
      check(await detail(c).count(), 0, 'Global metadata denial closes previously readable report')
      c.state.failMetadata = false; await c.page.locator('.role-dashboard-refresh').click(); await detail(c).locator('tbody tr').first().waitFor()
      check(await c.page.getByText('Synthetic metadata denied', { exact: true }).count(), 0, 'Explicit refresh can recover restored metadata access')
    } else {
      await detail(c).locator('tbody tr').first().waitFor()
      check(c.state.requests.some(row => row.path === '/api/v1/dashboard/owner'), false, 'The active owner does not need global metadata')
      check(last(c).query.restaurantId, '1')
    }
    await c.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup(2, language); await choose(c, 'sales')
    for (const width of [1440, 390, 320]) {
      await c.page.setViewportSize({ width, height: 1000 })
      if (width < 600) check(await c.page.locator('.payments-v2-report-filters select,.role-dashboard-report-kind-select select,.role-dashboard-report-day-start select,.role-dashboard-segments button').evaluateAll(items => items.every(item => item.getBoundingClientRect().height >= 44)), true, 'Financial touch controls are at least 44px')
      for (const theme of ['light', 'dark']) {
        await c.page.evaluate(value => document.documentElement.dataset.theme = value, theme)
        check(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
        await c.shot(`reports-${language}-${width}-${theme}`)
      }
    }
    await c.close()
  }
  console.log(`PASS ${checks} built-app report checks / ${shots} screenshots; authenticated API and aggregates synthetic, not real PG proof`)
} catch (error) { if (active) { await active.shot('failure').catch(() => {}); console.error((await active.page.locator('body').innerText()).slice(-6000)) }; throw error }
finally { await browser.close() }
