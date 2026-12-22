import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const manifest = JSON.parse(fs.readFileSync(process.env.CATALOG_BRIDGE_MANIFEST, 'utf8'))
const api = new URL(manifest.apiBaseUrl)
assert.equal(manifest.isolated, true)
assert.match(manifest.runId, /^[a-f0-9]{32}$/)
assert.equal(manifest.databaseName, 'ecafe_catalog_rating_bridge_' + manifest.runId)
assert.equal(api.hostname, '127.0.0.1')
assert.equal(api.protocol, 'http:')
const allowed = ['/api/v1/public/restaurants', '/api/v1/public/restaurants/groups']
assert.deepEqual(manifest.getOnlyPaths, allowed)
const output = path.resolve(process.env.CATALOG_OUTPUT || 'dist/catalog-rating-api')
fs.mkdirSync(output, { recursive: true })
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59992', dist = path.resolve('dist')
const wire = [], errors = [], expected = manifest.expected
let checks = 0, passed = false
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const messages = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/az.json'))
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (allowed.includes(p)) {
      assert.equal(route.request().method(), 'GET')
      const response = await fetch(new URL(p + url.search, api), { signal: AbortSignal.timeout(10000) })
      const body = await response.text()
      wire.push({ path: p, query: url.search, status: response.status, data: JSON.parse(body) })
      return route.fulfill({ status: response.status, contentType: response.headers.get('content-type') || 'application/json', body })
    }
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
    if (p.endsWith('/user/refresh') || p.endsWith('/profile')) return json(null, 401)
    if (p.includes('/localization/dictionaries/')) return json({ language: 'az', version: 'fixture', messages: {} })
    if (p.includes('/localization/preference')) return json({ language: 'az' })
    if (p.startsWith('/api/') || p.startsWith('/hubs')) return json(null, 404)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const listRequests = () => wire.filter(row => row.path === allowed[0])
  const latest = () => listRequests().at(-1)
  const ready = async total => {
    await page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false')
    check(latest().status, 200)
    check(latest().data.totalCount, total)
    check((await page.locator('.catalog-filter-count').innerText()).includes(String(total)), true)
    check(await page.locator('.restaurant-card').count(), latest().data.items.length)
  }
  const apply = async total => {
    const previous = listRequests().length
    await page.getByRole('button', { name: messages['ui.catalogFilters.apply'], exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false')
    check(listRequests().length > previous, true)
    await ready(total)
  }
  await page.goto(origin + '/?ReservationDate=2026-12-15&keep=1#catalog')
  await page.locator('.restaurant-card').first().waitFor()
  await page.waitForFunction(() => document.querySelector('#catalog-group') && !document.querySelector('#catalog-group').disabled)
  await ready(expected.total)
  check(new URL(page.url()).search, '?keep=1')
  check(await page.locator('input[type=date]').count(), 0)
  check(latest().data.items.find(row => row.id === expected.roundedButBelow45Id).depositDate, '2026-12-14')
  check(latest().data.items.find(row => row.id === expected.roundedButBelow45Id).depositAmount, 10)
  check(await page.locator('a[href="/restaurants/2002"]').first().locator('xpath=ancestor::article').locator('time').getAttribute('datetime'), '2026-12-14')
  check(latest().data.items.find(row => row.id === expected.roundedButBelow45Id).ratingAverage, 4.5)
  check(latest().data.items.some(row => row.id === expected.unratedId), true)
  const before = listRequests().length
  await page.locator('input[name=catalog-minimum-rating][value="4.5"]').check()
  check(listRequests().length, before, 'Draft has no API call')
  await apply(expected.minimum45)
  check(latest().data.items.map(row => row.id), [expected.exact45Id])
  check(new URLSearchParams(latest().query).get('MinimumRating'), '4.5')
  await page.screenshot({ path: path.join(output, 'real-api-minimum45.png'), fullPage: true })
  await page.locator('input[name=catalog-minimum-rating][value="4"]').check()
  await apply(expected.minimum4)
  await page.locator('.catalog-filter-results .pagination-arrow').last().click()
  await page.locator('.pagination-page[aria-current=page]').filter({ hasText: /^2$/ }).waitFor()
  await ready(expected.minimum4)
  check(new URLSearchParams(latest().query).get('MinimumRating'), '4')
  check(new URLSearchParams(latest().query).get('PageNumber'), '2')
  check(latest().data.items.length, 10)
  await page.locator('input[name=catalog-minimum-rating][value="3"]').check()
  await apply(expected.minimum3)
  check(new URLSearchParams(latest().query).get('PageNumber'), '1')
  await page.locator('input[name=catalog-minimum-rating][value="4"]').check()
  await page.locator('.catalog-open-option input').check()
  await page.locator('input[value="maximum"]').check()
  await page.locator('#catalog-maximum').fill('20')
  await apply(expected.openMin4Max20)
  await page.locator('#catalog-group').selectOption(String(expected.brandId))
  await apply(expected.brandMin4Max20)
  check(latest().data.items.map(row => row.id), [expected.exact45Id])
  check(wire.every(row => !new URLSearchParams(row.query).has('ReservationDate')), true, 'Actual HTTP wire never injects legacy date')
  check(errors, [])
  await page.screenshot({ path: path.join(output, 'real-api-and-filters.png'), fullPage: true })
  passed = true
  console.log(`PASS ${checks} built-app/real Kestrel/PostgreSQL public catalog checks; shell/auth remain fixtures; no writes`)
} finally {
  await browser.close()
  const result = { runId: manifest.runId, passed, checks, wire, errors }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2))
  fs.writeFileSync(manifest.doneFile, JSON.stringify({ runId: manifest.runId, passed, checks }))
}
