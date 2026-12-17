import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { catalogGroups, catalogFixturePage } from './catalog-filters-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59991', dist = path.resolve('dist'), shots = path.join(dist, 'catalog-filters-143')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json'))]))
let checks = 0, screenshots = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }, defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
async function fixture({ language = 'az', width = 1440, groupFailure = false, emptyGroups = false, customer = false } = {}) {
  const state = { requests: [], refreshes: 0, groups: 0, groupFailure, emptyGroups, failure: false, publicStatus: 0, hold: null, transform: null, truncate: false, errors: [] }
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(l => localStorage.setItem('ecafe.language', l), language)
  if (customer) await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async r => {
    const u = new URL(r.request().url()), p = u.pathname
    if (u.origin !== origin) return r.abort()
    const json = (data, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
    if (p === '/api/v1/public/restaurants/groups') { state.groups++; return json(state.emptyGroups ? [] : catalogGroups, state.groupFailure ? 503 : 200) }
    if (p === '/api/v1/public/restaurants') {
      state.requests.push(u.search)
      if (state.hold && u.searchParams.get('Search') === 'slow') { const hold = state.hold; state.hold = null; hold.started.resolve(); await hold.release.promise; return json(hold.response || catalogFixturePage(u.searchParams)).catch(() => {}) }
      if (state.failure) return json(null, 503)
      if (state.publicStatus) return json(null, state.publicStatus)
      const result = catalogFixturePage(u.searchParams)
      if (state.truncate) { result.items = result.pageIndex === 1 ? result.items.slice(0, 1) : []; result.totalCount = 1; result.totalPages = 1; result.hasNextPage = false }
      if (state.transform) result.items = result.items.map(state.transform)
      return json(result)
    }
    const profile = { userId: '42', name: 'QA', surname: 'Customer', roleId: 5, restaurantId: null, isActive: true, profiles: [], permissions: [] }
    if (p.endsWith('/user/refresh')) { state.refreshes++; return customer ? json({ accessToken: 'test.' + Buffer.from(JSON.stringify({ ...profile, sessionId: 'catalog-qa', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.test' }) : json(null, 401) }
    if (p.endsWith('/profile')) return customer ? json(profile) : json(null, 401)
    if (p.endsWith('/negotiate')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.endsWith('/announcements/pending')) return json({ roleId: 5, restaurantId: null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json({ items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json({ count: 0 })
    if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', messages: {} })
    if (p.includes('/localization/preference')) return json({ language })
    if (p.startsWith('/api/') || p.startsWith('/hubs')) return json(null, 404)
    if (p === '/missing.png') return r.fulfill({ status: 404 })
    let file
    if (p.startsWith('/__catalog_photos__/')) file = process.env.CATALOG_PREVIEW_PHOTOS_DIR && path.join(process.env.CATALOG_PREVIEW_PHOTOS_DIR, path.basename(p))
    else file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file || !fs.existsSync(file)) file = path.join(dist, 'ecafe-icon.png')
    return r.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => state.errors.push(e.message)); await page.goto(origin)
  const tr = key => catalogs[language]['ui.catalogFilters.' + key]
  await page.locator('.restaurant-card').first().waitFor()
  await page.waitForFunction(() => document.querySelector('#catalog-group') && !document.querySelector('#catalog-group').disabled)
  return { page, state, context, tr, async close() { await context.close(); check(state.errors, []) } }
}
async function apply(f) { const before = f.state.requests.length; await f.page.getByRole('button', { name: f.tr('apply'), exact: true }).click(); await f.page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false'); check(f.state.requests.length > before, true) }
async function openFilters(f) { if (!await f.page.locator('.catalog-filter-panel').evaluate(el => el.open)) await f.page.locator('.catalog-filter-panel summary').click() }
async function capture(f, name) {
  await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  check((await f.page.locator('main').innerText()).includes('ui.catalogFilters.'), false)
  const clipped = await f.page.locator('.catalog-filter-page button, .catalog-filter-page select, .catalog-card-view').evaluateAll(els => els.filter(e => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2)).map(e => e.textContent))
  check(clipped, [], 'No clipped labels')
  check(await f.page.locator('.restaurant-card h2 a').evaluateAll(links => links.every(link => link.title === link.textContent)), true, 'Two-line visual title retains its full accessible text')
  check(await f.page.locator('.restaurant-card').first().evaluate(card => { const image = card.querySelector('img'); return Boolean(card.querySelector('.catalog-photo-fallback') || (image?.complete && image.naturalWidth > 0)) }), true)
}
try {
  {
    const f = await fixture()
    await f.page.getByRole('searchbox').fill('Coffee'); await apply(f)
    const remove = f.page.locator('.catalog-active-filters button:not(.catalog-clear)').first()
    await remove.focus(); await remove.press('Enter')
    await f.page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false')
    check(await f.page.getByRole('searchbox').evaluate(el => el === document.activeElement), true, 'Removing an active filter retains usable keyboard focus')
    await f.page.getByRole('searchbox').fill('Coffee'); await apply(f)
    const clear = f.page.locator('.catalog-active-filters .catalog-clear')
    await clear.focus(); await clear.press('Enter')
    await f.page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false')
    check(await f.page.getByRole('searchbox').evaluate(el => el === document.activeElement), true, 'Clearing active filters restores keyboard focus')
    await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); check(await f.page.locator('.restaurant-card').count(), 10)
    check(new URLSearchParams(f.state.requests.at(-1)).has('ReservationDate'), false)
    check((await f.page.locator('.catalog-filter-count').innerText()).includes('25'), true)
    check(await f.page.locator('.restaurant-rating,.restaurant-availability').count(), 0)
    check(await f.page.locator('#catalog-group option[value="99"]').count(), 1, 'Groups include a branch outside page one')
    check(await f.page.locator('.catalog-deposit-date').first().getAttribute('datetime'), '2026-12-13', 'Local-today date is server supplied')
    const initial = f.state.requests.length
    await f.page.getByRole('searchbox').fill('QA Coffee')
    await f.page.locator('.catalog-open-option input').check()
    check(f.state.requests.length, initial, 'Draft editing does not search')
    await apply(f)
    const query = new URLSearchParams(f.state.requests.at(-1)); check(query.get('Search'), 'QA Coffee'); check(query.get('OpenNow'), 'true')
    check(await f.page.locator('.restaurant-card').count(), 10); check((await f.page.locator('.catalog-filter-count').innerText()).includes('13'), true)
    await f.page.locator('.catalog-filter-results .pagination-arrow').last().click(); await f.page.locator('.pagination-page[aria-current="page"]').filter({ hasText: '2' }).waitFor()
    check(await f.page.locator('.restaurant-card').count(), 3); check(new URLSearchParams(f.state.requests.at(-1)).get('OpenNow'), 'true')
    await f.page.locator('.pagination-size-select').selectOption('20'); await f.page.locator('.pagination-page[aria-current="page"]').filter({ hasText: '1' }).waitFor()
    check(await f.page.locator('.restaurant-card').count(), 13)
    await f.page.locator('.catalog-filter-fields .catalog-clear').click(); await f.page.locator('.restaurant-card').nth(19).waitFor()
    await f.page.locator('#catalog-group').selectOption('99'); await apply(f); check(await f.page.locator('.restaurant-card').count(), 1)
    check((await f.page.locator('.restaurant-card h2').innerText()).includes('25'), true)
    await f.page.locator('.catalog-active-filters button').first().click(); await f.page.locator('.restaurant-card').nth(19).waitFor()
    await f.page.locator('input[value="maximum"]').check()
    for (const invalid of ['-1', 'NaN', '1e2', '79228162514264337593543950336']) {
      await f.page.locator('#catalog-maximum').fill(invalid); const n = f.state.requests.length
      await f.page.getByRole('button', { name: f.tr('apply'), exact: true }).click()
      check(f.state.requests.length, n); check(await f.page.locator('#catalog-maximum').getAttribute('aria-invalid'), 'true'); check(await f.page.locator('#catalog-maximum').evaluate(e => e === document.activeElement), true)
      check(await f.page.locator('#catalog-maximum-error').innerText(), f.tr('invalidMaximum'))
    }
    await f.page.locator('#catalog-maximum').fill('12,001'); await apply(f); check(new URLSearchParams(f.state.requests.at(-1)).get('MaxDepositAmount'), '12.001')
    await f.page.locator('#catalog-maximum').fill('0'); await apply(f); check(await f.page.locator('.restaurant-card').count(), 9)
    await f.page.locator('#catalog-maximum').fill(''); await apply(f); check(new URLSearchParams(f.state.requests.at(-1)).has('MaxDepositAmount'), false)
    await f.page.locator('#catalog-date').fill('2026-12-20'); await f.page.getByRole('button', { name: f.tr('searchAction'), exact: true }).click(); await f.page.waitForFunction(() => document.querySelectorAll('.catalog-deposit-date').length > 0 && [...document.querySelectorAll('.catalog-deposit-date')].every(e => e.getAttribute('datetime') === '2026-12-20'))
    check(new URLSearchParams(f.state.requests.at(-1)).get('ReservationDate'), '2026-12-20')
    await f.page.locator('.catalog-filter-fields .catalog-clear').click(); await f.page.locator('.restaurant-card').first().waitFor()
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
      await openFilters(f); await capture(f, `catalog-${language}-${width}-${theme}`)
    }
    await f.close()
  }
  {
    const f = await fixture({ groupFailure: true }); await f.page.getByText(f.tr('groupsFailed'), { exact: true }).waitFor(); check(await f.page.locator('.restaurant-card').count(), 10)
    f.state.groupFailure = false; await f.page.locator('.catalog-metadata-error button').click(); await f.page.locator('#catalog-group option[value="99"]').waitFor({ state: 'attached' }); check(f.state.groups >= 2, true)
    f.state.failure = true; await f.page.getByRole('searchbox').fill('QA'); await apply(f)
    await f.page.getByText(f.tr('resultsFailed'), { exact: true }).waitFor(); check(await f.page.locator('.restaurant-card').count(), 0)
    check(await f.page.getByText(f.tr('empty'), { exact: true }).count(), 0, 'Error is not empty')
    f.state.failure = false; await f.page.locator('.catalog-result-state button').click(); await f.page.locator('.restaurant-card').first().waitFor(); check(await f.page.getByRole('searchbox').inputValue(), 'QA')
    const hold = { started: defer(), release: defer() }; f.state.hold = hold
    await f.page.getByRole('searchbox').fill('slow'); await f.page.getByRole('button', { name: f.tr('searchAction'), exact: true }).click(); await hold.started.promise
    await f.page.getByRole('searchbox').fill('Restaurant'); await f.page.getByRole('button', { name: f.tr('searchAction'), exact: true }).click(); await f.page.locator('.restaurant-card').first().waitFor()
    hold.release.resolve(); check(await f.page.locator('.restaurant-card h2').allInnerTexts(), catalogFixturePage(new URLSearchParams('PageNumber=1&PageSize=10&Search=Restaurant')).items.map(row => row.name), 'Late response cannot replace the exact new query result')
    await f.page.getByRole('searchbox').fill('nothing matches'); await apply(f); await f.page.getByText(f.tr('empty'), { exact: true }).waitFor(); check((await f.page.locator('.catalog-filter-count').innerText()).includes('0'), true)
    await f.close()
  }
  {
    const f = await fixture({ width: 320, emptyGroups: true }); check(await f.page.locator('.catalog-filter-panel').evaluate(e => e.open), false)
    await openFilters(f); check(await f.page.getByText(f.tr('groupsEmpty'), { exact: true }).count(), 1)
    await f.page.locator('.catalog-filter-panel summary').click(); check(await f.page.locator('#catalog-group').isVisible(), false)
    await f.close()
  }
  {
    const f = await fixture(); f.state.truncate = true
    await f.page.locator('.pagination-page').filter({ hasText: /^3$/ }).click(); await f.page.waitForFunction(() => document.querySelectorAll('.restaurant-card').length === 1)
    check(new URLSearchParams(f.state.requests.at(-1)).get('PageNumber'), '1', 'Out-of-range page recovers using server totals')
    await f.close()
  }
  {
    const f = await fixture()
    await f.page.locator('#catalog-group').selectOption('99'); await apply(f)
    f.state.emptyGroups = true
    await f.page.locator('.language-switcher-trigger').click(); await f.page.getByRole('button', { name: 'English', exact: true }).click()
    await f.page.locator('#catalog-group option[value="99"]').filter({ hasText: 'unavailable' }).waitFor({ state: 'attached' })
    check(await f.page.locator('#catalog-group').inputValue(), '99', 'Unavailable applied group is preserved across locale reload')
    check(new URLSearchParams(f.state.requests.at(-1)).get('RestaurantGroupId'), '99')
    check(await f.page.locator('.restaurant-card').count(), 1)
    await f.close()
  }
  {
    const f = await fixture(), hold = { started: defer(), release: defer(), response: catalogFixturePage(new URLSearchParams('PageNumber=1&PageSize=10')) }
    f.state.hold = hold
    await f.page.getByRole('searchbox').fill('slow'); await f.page.getByRole('button', { name: f.tr('searchAction'), exact: true }).click(); await hold.started.promise
    await f.page.getByRole('searchbox').fill('Restaurant'); await f.page.getByRole('button', { name: f.tr('searchAction'), exact: true }).click(); await f.page.locator('.restaurant-card').first().waitFor()
    await f.page.getByRole('searchbox').fill('slow'); await apply(f); await f.page.getByText(f.tr('empty'), { exact: true }).waitFor()
    hold.release.resolve(); await f.page.waitForTimeout(100)
    check(await f.page.locator('.restaurant-card').count(), 0, 'A→B→A cannot restore the first A response')
    await f.close()
  }
  {
    const f = await fixture({ customer: true }); await f.page.getByText('QA Customer', { exact: true }).waitFor()
    const refreshes = f.state.refreshes; f.state.publicStatus = 401
    await apply(f); await f.page.getByText(f.tr('resultsFailed'), { exact: true }).waitFor()
    check(f.state.refreshes, refreshes, 'Public denial never starts authenticated refresh')
    check(await f.page.getByText('QA Customer', { exact: true }).count(), 1, 'Public denial cannot log out the customer')
    await f.close()
  }
  {
    const f = await fixture({ width: 320 })
    f.state.transform = r => ({ ...r, name: r.name + ' '.repeat(2) + 'Uzun restoran adı '.repeat(5), imageUrls: r.id % 2 ? [] : ['/missing.png'], todayWorkingHours: null })
    await openFilters(f); await apply(f); await capture(f, 'long-missing-images-az-320')
    check(await f.page.getByText(f.tr('hoursUnknown'), { exact: true }).count(), 10)
    for (let index = 0; index < 10; index++) {
      await f.page.locator('.restaurant-card').nth(index).scrollIntoViewIfNeeded()
      await f.page.waitForFunction(i => Boolean(document.querySelectorAll('.restaurant-card')[i].querySelector('.catalog-photo-fallback')), index)
    }
    check(await f.page.locator('.catalog-photo-fallback').count(), 10, 'Missing and broken photos retain all card rows with a neutral fallback')
    await f.close()
  }
  {
    const f = await fixture()
    await f.page.getByRole('searchbox').fill('Coffee')
    await f.page.locator('.catalog-open-option input').check()
    await f.page.locator('#catalog-date').fill('2026-12-20')
    await f.page.locator('input[value="maximum"]').check(); await f.page.locator('#catalog-maximum').fill('3,000')
    await f.page.locator('#catalog-group').selectOption('99')
    await f.page.getByRole('searchbox').press('Enter')
    await f.page.waitForFunction(() => document.querySelectorAll('.restaurant-card').length === 1)
    check(Object.fromEntries(new URLSearchParams(f.state.requests.at(-1))), { PageNumber: '1', PageSize: '10', Search: 'Coffee', OpenNow: 'true', ReservationDate: '2026-12-20', MaxDepositAmount: '3', RestaurantGroupId: '99' }, 'Enter applies the complete AND draft')
    check((await f.page.locator('.restaurant-card h2').innerText()).includes('25'), true)
    check(await f.page.locator('.catalog-active-filters button:not(.catalog-clear)').count(), 5)
    await f.page.getByRole('button', { name: f.tr('remove').replace('{{label}}', f.tr('openNow')), exact: true }).click()
    await f.page.waitForFunction(() => document.querySelector('.restaurant-grid')?.getAttribute('aria-busy') === 'false')
    const query = new URLSearchParams(f.state.requests.at(-1))
    check(query.has('OpenNow'), false); check(query.get('MaxDepositAmount'), '3'); check(query.get('RestaurantGroupId'), '99'); check(query.get('ReservationDate'), '2026-12-20')
    await f.close()
  }
  console.log(`PASS ${checks} browser checks; ${screenshots} catalog screenshots (actual application, mocked API only)`)
} finally { await browser.close() }
