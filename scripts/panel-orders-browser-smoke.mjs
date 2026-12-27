import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://workspace-orders.test', dist = path.resolve(process.env.PANEL_ORDERS_DIST || 'dist')
const shots = path.resolve(process.env.PANEL_ORDERS_SHOTS || 'dist/panel-orders')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(language => [language, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json', 'utf8'))]))
let checks = 0, screenshots = 0
const check = (actual, expected, hint) => { assert.deepEqual(actual, expected, hint); checks++ }
const until = async predicate => { const end = Date.now() + 10000; while (!predicate()) { assert.ok(Date.now() < end, 'Mock state timed out'); await new Promise(resolve => setTimeout(resolve, 10)) } }
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
function records(restaurantId, count = 47) {
  return Array.from({ length: count }, (_, index) => {
    const statusId = index === 0 ? 2003 : 2001 + index % 9, cancelled = statusId === 2007
    return { id: 1048 + (restaurantId - 1) * 1000 - index, restaurantId, tableId: 7 + index % 3, tableName: 'Terrace-' + (7 + index % 3),
      tableSessionId: 11, reservationId: null, waiterUserId: index % 4 === 0 ? 42 : null, sourceId: index === 0 ? 2 : 1 + index % 4, statusId,
      openedAt: '2026-12-06T00:30:00Z', sentToKitchenAt: index === 0 ? '2026-12-06T00:31:00Z' : null,
      acceptedAt: index === 0 ? '2026-12-06T00:32:00Z' : null, preparingAt: index === 0 ? '2026-12-06T00:34:00Z' : null,
      readyAt: null, servedAt: null, closedAt: null, cancelledAt: cancelled ? '2026-12-06T00:45:00Z' : null,
      originalQuantity: 6, cancelledQuantity: cancelled ? 6 : 1, remainingQuantity: cancelled ? 0 : 5, subtotal: cancelled ? 0 : 33,
      cancellationRequestStatusId: index === 0 ? 2 : null }
  })
}
function details(order, state) {
  const cancelled = order.statusId === 2007
  return { order, items: [{ id: 91, itemId: 5, name: 'Tea', quantity: 3, cancelledQuantity: cancelled ? 3 : 1, unitPrice: 4, lineTotal: cancelled ? 0 : 8, note: null },
    { id: 92, itemId: 5, name: 'Americano', quantity: 2, cancelledQuantity: cancelled ? 2 : 0, unitPrice: 7.5, lineTotal: cancelled ? 0 : 15, note: 'No sugar' },
    { id: 93, itemId: 8, name: 'Chocolate cake', quantity: 1, cancelledQuantity: cancelled ? 1 : 0, unitPrice: 10, lineTotal: cancelled ? 0 : 10, note: null }],
    session: { id: order.tableSessionId, statusId: 7001, openedAt: '2026-12-06T00:20:00Z', closedAt: null },
    note: 'Drinks before dessert. <script>untrusted()</script>', cancellationReason: cancelled ? 'Guest changed plans' : null,
    cancellationRequest: order.cancellationRequestStatusId ? { id: 61, statusId: 2, reason: 'Fewer guests', requestedAt: '2026-12-06T00:40:00Z', forwardedAt: null, resolvedAt: null, decisionReason: null, ingredientsUnused: null, stockReturnMode: null, stockReturnedAt: null, items: [{ orderItemId: 92, quantity: 1, name: 'Americano' }] } : null,
    bill: state.bill === 'none' ? null : { totalAmount: state.bill === 'review' ? null : 100, depositCreditAmount: state.bill === 'review' ? null : 10, paidAmount: state.bill === 'review' ? null : 20, remainingAmount: state.bill === 'review' ? null : 70, hasPendingPayment: state.bill === 'pending', requiresReview: state.bill === 'review' },
    timeZone: order.restaurantId === 250 ? 'America/New_York' : 'Asia/Baku', ...state.detailPatch }
}
const paginate = (items, pageNumber, size) => ({ items: items.slice((pageNumber - 1) * size, pageNumber * size), pageIndex: pageNumber, totalCount: items.length, totalPages: Math.ceil(items.length / size), hasPreviousPage: pageNumber > 1, hasNextPage: pageNumber < Math.ceil(items.length / size) })
async function fixture({ role = 3, language = 'az', globalRole = role, restaurantCount = 300, sourceOptions = null, sourceError = 0, target = '/admin/orders?restaurantId=1' } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const state = { role, globalRole, language, user: '42', currentRestaurant: 1, requests: [], holds: [], sockets: [], errors: [], count: 47, listError: 0, detailError: 0, optionsError: 0, tablesError: 0, sourceOptions, sourceError, malformed: false, bill: 'normal', detailPatch: {}, denied: new Set() }
  if (target === '/admin/localization') {
    state.draft = { revision: 1, publishedVersion: null, entries: Array.from({ length: 57 }, (_, i) => ({ key: 'fixture.label.' + String(i + 1).padStart(2, '0'), az: 'Label', en: 'Label', ru: 'Label' })) }
    state.localizationWrites = []
  }
  const profiles = [1, 5].includes(role) ? [] : [1, 2, 3].map(restaurantId => ({ restaurantId, restaurantName: 'Restaurant ' + restaurantId, roleId: restaurantId === 3 && role === 2 ? 3 : role, roleName: 'QA', isActive: true }))
  const profile = () => ({ userId: state.user, name: state.user === '84' ? 'Fresh' : 'QA', surname: 'Orders', roleId: state.globalRole, restaurantId: [1, 5].includes(state.role) ? null : state.currentRestaurant, isActive: true, profiles: [1, 5].includes(state.role) ? [] : profiles, permissions: ['ViewReports'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'mock-' + state.user + '-' + state.globalRole, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.signature'
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { const entry = { socket, ready: false, closed: false }; state.sockets.push(entry); socket.onMessage(message => { for (const raw of String(message).split('\x1e').filter(Boolean)) if (JSON.parse(raw).protocol) { socket.send('{}\x1e'); entry.ready = true } }); socket.onClose(() => { entry.closed = true }) })
  const ping = setInterval(() => { for (const entry of state.sockets) if (entry.ready && !entry.closed) { try { entry.socket.send('{"type":6}\x1e') } catch {} } }, 5000)
  const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  const failure = (route, status) => status === 'network' ? route.abort('failed') : route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code: status === 403 ? 'AccessDenied' : 'FixtureError', message: 'Fixture request failed' }) })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname, q = url.searchParams
    if (url.origin !== origin) return route.abort()
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) {
      const file = path.join(dist, path.extname(p) ? p.slice(1) : 'index.html')
      if (!file.startsWith(dist) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
      return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
    }
    const read = key => q.get(key) || q.get(key[0].toUpperCase() + key.slice(1))
    const rid = Number(p.match(/restaurants\/(\d+)/)?.[1] || read('restaurantId') || 0), pageNumber = Number(read('pageNumber') || 1), size = Number(read('pageSize') || 20)
    const record = { path: p, method: req.method(), rid, pageNumber, size, search: read('search') || '', statusGroup: read('statusGroup'), from: read('from'), to: read('to'), statusId: read('statusId'), sourceId: read('sourceId'), tableId: read('tableId'), role: req.headers()['x-active-role-id'], scope: req.headers()['x-active-restaurant-id'], language: req.headers()['accept-language'] }
    state.requests.push(record)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) { if (req.method() !== 'GET') state.language = JSON.parse(req.postData() || '{}').language || state.language; return json(route, { language: state.language }) }
    if (p.includes('/localization/dictionaries/')) return json(route, { language: p.split('/').at(-1), version: 'mock', fallbackLanguage: 'az', messages: {} })
    if (state.draft && p === '/api/v1/admin/localization/draft') {
      if (req.method() === 'PUT') {
        const body = req.postDataJSON()
        state.localizationWrites.push({ method: 'PUT', body })
        if (body.expectedRevision !== state.draft.revision) return failure(route, 409)
        const updated = new Map(body.entries.map(entry => [entry.key, entry]))
        state.draft.entries = state.draft.entries.map(entry => updated.get(entry.key) || entry)
        state.draft.revision++
      }
      return json(route, state.draft)
    }
    if (state.draft && p === '/api/v1/admin/localization/releases') return json(route, [])
    if (state.draft && p === '/api/v1/admin/localization/publish' && req.method() === 'POST') {
      const body = req.postDataJSON()
      state.localizationWrites.push({ method: 'POST', body })
      if (body.expectedRevision !== state.draft.revision) return failure(route, 409)
      state.draft.publishedVersion = '2'
      return json(route, { id: 2, revision: state.draft.revision, createdAt: '2026-12-27T15:00:00Z' })
    }
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(record.role) || state.role, restaurantId: Number(record.scope) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, paginate([], 1, 6))
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (/\/orders\/\d+\/refunds$/.test(p)) return failure(route, 404)
    let data, error = 0
    const allowed = [1, 2, 3].includes(state.role) && !state.denied.has(rid || Number(record.scope) || 1)
    if (p === '/api/v1/orders/workspace/restaurants') {
      error = state.optionsError || (!allowed ? 403 : 0)
      let all = Array.from({ length: restaurantCount }, (_, index) => ({ id: index + 1, name: 'Restaurant ' + String(index + 1).padStart(3, '0'), branchName: 'Branch ' + (index + 1), timeZone: index + 1 === 250 ? 'America/New_York' : 'Asia/Baku' }))
      if (state.role !== 1) all = all.filter(item => profiles.some(profile => profile.restaurantId === item.id && profile.roleId === state.role))
      if (read('restaurantId')) all = all.filter(item => item.id === rid)
      if (record.search) all = all.filter(item => (item.name + ' ' + item.branchName).toLowerCase().includes(record.search.toLowerCase()))
      data = paginate(all, pageNumber, size)
    } else if (/\/restaurants\/\d+\/orders\/workspace\/sources$/.test(p)) {
      error = !allowed ? 403 : state.sourceError
      const dictionary = catalogs[record.language?.split('-')[0]] || catalogs[language]
      data = state.sourceOptions ?? [{ id: 1, code: 'customer', name: dictionary['ui.panelOrders.source.customer'] }, { id: 2, code: 'waiter', name: dictionary['ui.panelOrders.source.waiter'] }]
    } else if (/\/restaurants\/\d+\/orders\/workspace(?:\/\d+)?$/.test(p)) {
      const orderId = Number(p.match(/workspace\/(\d+)$/)?.[1] || 0)
      error = !allowed ? 403 : orderId ? state.detailError : state.listError
      let all = records(rid, state.count)
      if (orderId) { const order = all.find(item => item.id === orderId); if (!order) error = 404; else data = details(order, state) }
      else {
        if (read('statusGroup') === 'active') all = all.filter(item => ![2005, 2006, 2007].includes(item.statusId))
        if (read('statusGroup') === 'completed') all = all.filter(item => [2005, 2006].includes(item.statusId))
        if (read('statusGroup') === 'cancelled') all = all.filter(item => item.statusId === 2007)
        for (const key of ['statusId', 'sourceId', 'tableId']) if (read(key)) all = all.filter(item => item[key] === Number(read(key)))
        if (record.search) all = all.filter(item => /^#?\d+$/.test(record.search) ? item.id === Number(record.search.replace('#', '')) : item.tableName.toLowerCase().includes(record.search.toLowerCase()))
        if (read('from') && read('to')) all = all.filter(item => { const local = rid === 250 ? '2026-12-05' : '2026-12-06'; return local >= read('from') && local <= read('to') })
        data = paginate(all, pageNumber, size)
        if (state.malformed && data.items.length) data.items[0].restaurantId = 999
      }
    } else if (/\/restaurants\/\d+\/tables$/.test(p)) {
      error = state.tablesError; data = [7, 8, 9].map(id => ({ id, restaurantId: rid, tableNo: id, name: 'Terrace-' + id, capacity: 4, isActive: true }))
    } else return json(route, {})
    const held = state.holds.find(hold => !hold.used && hold.match(record))
    if (held) { held.used = true; held.started.resolve(); await held.release.promise }
    if (error) return failure(route, error)
    return json(route, data)
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => state.errors.push(error.message))
  await page.goto(origin + target)
  const t = key => catalogs[language]['ui.panelOrders.' + key]
  return { context, page, state, t, language,
    async go(target) { await page.evaluate(target => { history.pushState({ key: String(Math.random()) }, '', target); dispatchEvent(new PopStateEvent('popstate')) }, target) },
    hold(match) { const hold = { match, started: defer(), release: defer(), used: false }; state.holds.push(hold); return hold },
    event(rid = 1, eventId = '00000000-0000-4000-8000-000000000001') { for (const entry of state.sockets) if (entry.ready && !entry.closed) entry.socket.send(JSON.stringify({ type: 1, target: 'OrderChanged', arguments: [{ eventId, restaurantId: rid, tableSessionId: 11, orderId: 1048, occurredAtUtc: new Date().toISOString() }] }) + '\x1e') },
    async close() { for (const hold of state.holds) hold.release.resolve(); clearInterval(ping); check(state.errors, []); check(state.requests.filter(req => req.path.includes('/orders/workspace') && req.method !== 'GET'), [], 'Workspace is GET-only'); check(state.requests.filter(req => req.path.endsWith('/restaurants/getAll')), [], 'Never use broad legacy restaurant metadata'); await context.close() },
  }
}
const rows = fixture => fixture.page.locator('.workspace-orders-table tbody tr')
const sourceSelect = fixture => fixture.page.locator('.workspace-orders-filters select').nth(1)
async function loaded(fixture, id = 1048) {
  try { await fixture.page.locator('.workspace-orders-table tbody tr').first().locator('td').first().getByText('#' + id, { exact: true }).waitFor({ state: 'attached' }) }
  catch (error) { console.error('Fixture state', fixture.page.url(), fixture.state.requests.slice(-10), await fixture.page.locator('main').textContent()); throw error }
}
async function capture(fixture, name) {
  check(await fixture.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name + ' horizontal overflow')
  const visibleText = await fixture.page.locator('main').textContent()
  check(visibleText.includes('ui.panelOrders.'), false, name + ' untranslated keys')
  await fixture.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true, animations: 'disabled' }); screenshots++
}
async function localizationPagination() {
  const f = await fixture({ role: 1, language: 'az', target: '/admin/localization' })
  try {
    const { page, state } = f
    const pager = page.locator('.localization-footer .pagination-row')
    const rows = page.locator('.localization-list [role=listitem]')
    const editor = rows.first().locator('textarea').first()
    await rows.first().waitFor()
    check(await rows.count(), 25)
    check(await pager.locator('.pagination-summary').innerText(), '1–25 / 57 nəticə')
    await editor.fill('Edited across pages')
    const next = pager.locator('.pagination-arrow').last()
    await next.press('Enter')
    await rows.first().getByText('fixture.label.26', { exact: true }).waitFor()
    check(await pager.locator('.pagination-summary').innerText(), '26–50 / 57 nəticə')
    check(await pager.locator('select').count(), 0, 'Fixed-size list does not add a size control')
    await pager.screenshot({ path: path.join(shots, 'localization-pagination-1440.png') }); screenshots++
    for (const width of [320, 390, 393]) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate(() => document.documentElement.dataset.theme = 'dark')
      check(await pager.locator('.pagination-position').isVisible(), true)
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await pager.screenshot({ path: path.join(shots, `localization-pagination-${width}-dark.png`) }); screenshots++
    }
    await page.locator('.localization-commands button').first().click()
    await until(() => state.localizationWrites.length === 1)
    check(state.localizationWrites[0], { method: 'PUT', body: { expectedRevision: 1, entries: [{ key: 'fixture.label.01', az: 'Edited across pages', en: 'Label', ru: 'Label' }] } })
    await page.locator('.localization-commands button').last().click()
    await page.getByRole('dialog').getByRole('button', { name: catalogs.az['ui.localization.publish'], exact: true }).click()
    await until(() => state.localizationWrites.length === 2)
    check(state.localizationWrites[1], { method: 'POST', body: { expectedRevision: 2 } })
    const search = page.locator('.localization-filter input')
    await search.fill('fixture.label.57')
    await rows.first().getByText('fixture.label.57').waitFor()
    check(await pager.locator('button').count(), 0, 'Single page does not show navigation arrows')
    await search.fill('fixture-missing')
    await pager.waitFor({ state: 'detached' })
    check(await rows.count(), 0, 'No results hide pagination')
  } finally { await f.close() }
}

try {
  if (process.argv.includes('--localization-pagination-only')) {
    await localizationPagination()
    console.log(`PASS ${checks} localization pagination and synthetic save/publish checks; ${screenshots} screenshots`)
  } else {
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f)
    await sourceSelect(f).locator('option[value="2"]').waitFor({ state: 'attached' })
    check(await sourceSelect(f).locator('option').allTextContents(), [f.t('allSources'), f.t('source.customer'), f.t('source.waiter')], 'Only API creation sources, not legacy System/Admin options')
    check(await rows(f).count(), 20)
    for (const width of [320, 390, 768, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
      await capture(f, 'list-' + language + '-' + width + '-' + theme)
    }
    await f.page.locator('.pagination-page').filter({ hasText: /^2$/ }).click(); await loaded(f, 1028)
    check(new URL(f.page.url()).searchParams.get('pageNumber'), '2')
    await f.page.locator('.workspace-orders-table tbody tr').first().locator('td').first().getByRole('link').click()
    await f.page.locator('.workspace-order-sheet').waitFor()
    for (const width of [320, 390, 768, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
      await capture(f, 'detail-' + language + '-' + width + '-' + theme)
    }
    check(await f.page.locator('.workspace-order-product').count(), 3)
    check(await f.page.locator('.workspace-order-bill').getByText(f.t('sessionBillHint'), { exact: true }).count(), 1)
    check(await f.page.locator('.workspace-order-detail button').count(), 1, 'Detail has refresh only, no mutations')
    await f.page.locator('.workspace-order-detail-toolbar > a').click(); await loaded(f, 1028)
    check(new URL(f.page.url()).searchParams.get('pageNumber'), '2'); await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    await f.page.getByRole('button', { name: f.t('group.active') }).click(); await until(() => f.state.requests.some(req => req.path.endsWith('/workspace') && req.statusGroup === 'active')); await loaded(f)
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1).statusGroup, 'active')
    check(await rows(f).locator('.ui-badge').allTextContents().then(values => values.some(value => [catalogs.az['ui.orderStatus.closed'], catalogs.az['ui.orderStatus.served'], catalogs.az['ui.orderStatus.cancelled']].includes(value))), false)
    await f.page.getByRole('button', { name: f.t('group.cancelled') }).click(); await loaded(f, 1042)
    await f.page.getByRole('button', { name: f.t('reset'), exact: true }).click(); await loaded(f)
    const search = f.page.locator('.workspace-orders-search input'); await search.fill('1048'); await until(() => f.state.requests.some(req => req.path.endsWith('/workspace') && req.search === '1048'))
    await f.page.locator('.workspace-orders-filter-summary').getByText(f.t('found').replace('{{count}}', '1'), { exact: true }).waitFor()
    check(await rows(f).count(), 1); check(new URL(f.page.url()).searchParams.get('pageNumber'), null)
    await f.page.getByRole('button', { name: f.t('reset'), exact: true }).click(); await loaded(f)
    const status = f.page.locator('.workspace-orders-filters select').nth(0); await status.selectOption('2004')
    await loaded(f, 1045); check(await rows(f).count(), 5)
    await f.close()
  }
  for (const mode of ['review', 'none', 'pending']) {
    const f = await fixture(); f.state.bill = mode; await f.go('/admin/orders/1048?restaurantId=1'); await f.page.locator('.workspace-order-sheet').waitFor()
    if (mode === 'review') { check(await f.page.locator('.workspace-order-bill dd').allTextContents(), ['—', '—', '—', '—']); check(await f.page.getByText(f.t('billReview'), { exact: true }).count(), 1) }
    if (mode === 'none') check(await f.page.locator('.workspace-order-bill').count(), 0)
    if (mode === 'pending') check(await f.page.getByText(f.t('pendingPayment'), { exact: true }).count(), 1)
    check(await f.page.locator('.workspace-order-cancellation .cancellation-request-selection li').textContent(), '1 × Americano')
    check(await f.page.locator('.workspace-order-product').nth(1).locator('[data-label]').nth(1).textContent(), '0', 'Pending request does not change quantities')
    await f.close()
  }
  for (const role of [1, 2, 3, 4, 5, 6]) {
    const f = await fixture({ role })
    if ([1, 2, 3].includes(role)) { await loaded(f); check(f.state.requests.some(req => req.path.endsWith('/workspace')), true) }
    else { await f.page.waitForTimeout(500); check(await f.page.locator('.workspace-orders-results').count(), 0); check(f.state.requests.filter(req => req.path.includes('/orders/workspace') || req.path.endsWith('/workspace')).length, 0) }
    await f.close()
  }
  {
    const f = await fixture({ role: 6, globalRole: 1, target: '/account' })
    await f.page.locator('summary.user-pill').click()
    await f.page.locator('.user-profile-option').first().click()
    await f.page.waitForURL(url => url.pathname.startsWith('/kitchen'))
    await f.go('/admin/orders?restaurantId=1'); await f.page.waitForTimeout(500)
    check(f.state.requests.filter(req => req.path.includes('/orders/workspace') || req.path.endsWith('/workspace')).length, 0, 'Global admin claim cannot expose finance in selected kitchen role')
    await f.close()
  }
  {
    const f = await fixture({ role: 1, language: 'en', target: '/admin/orders?restaurantId=250' }); await loaded(f, 250048)
    check(await f.page.locator('.restaurant-select-trigger').textContent(), 'Restaurant 250 · Branch 250')
    check(f.state.requests.some(req => req.path.endsWith('/workspace/restaurants') && req.rid === 250 && req.size === 1), true, 'Selected option outside first100 uses exact lookup')
    check(await rows(f).first().locator('td').first().locator('small').textContent().then(text => /5.*2026.*19:30/.test(text)), true, 'Restaurant timezone, not browser date')
    await f.page.locator('.restaurant-select-trigger').click()
    const pickerPager = f.page.locator('.restaurant-select-remote-footer .pagination-row')
    await pickerPager.locator('.pagination-position').waitFor()
    check(await pickerPager.locator('.pagination-pages').isVisible(), false, 'Restaurant picker stays compact on desktop')
    const pickerNext = pickerPager.getByRole('button', { name: catalogs.en['ui.shared.ui.pagination_controls.novbeti_sehife_b7c4a2'] })
    await pickerNext.press('Enter')
    await f.page.getByRole('option', { name: 'Restaurant 021 · Branch 21', exact: true }).waitFor()
    check(await pickerPager.locator('.pagination-summary').innerText(), '21–40 / 300 results')
    check(await pickerNext.evaluate(button => document.activeElement === button), true, 'Picker next button keeps keyboard focus')
    await pickerPager.screenshot({ path: path.join(shots, 'restaurant-picker-pagination.png') }); screenshots++
    check(await f.page.locator('.restaurant-select-options').getByRole('option').count(), 21, 'Bounded page plus empty option, never all300')
    await f.page.getByRole('option', { name: 'Restaurant 021 · Branch 21', exact: true }).click(); await loaded(f, 21048)
    await f.page.locator('.restaurant-select-trigger').click()
    await f.page.locator('.restaurant-select-remote-search input').fill('Restaurant 299')
    await f.page.getByRole('option', { name: 'Restaurant 299 · Branch 299', exact: true }).waitFor()
    check(await f.page.locator('.restaurant-select-trigger').count(), 1, 'Single search result must retain dropdown/search')
    await f.page.getByRole('option', { name: 'Restaurant 299 · Branch 299', exact: true }).click(); await loaded(f, 299048)
    check(f.state.requests.some(req => req.path.endsWith('/workspace/restaurants') && req.search === 'Restaurant 299' && req.pageNumber === 1), true)
    await f.close()
  }
  {
    const f = await fixture({ role: 2 }); await loaded(f)
    await f.page.locator('.restaurant-select-trigger').click()
    check(await f.page.getByRole('option', { name: 'Restaurant 003 · Branch 3', exact: true }).count(), 0, 'Other-role restaurant not offered in current-role picker')
    await f.page.getByRole('option', { name: 'Restaurant 002 · Branch 2', exact: true }).click(); await loaded(f, 2048)
    const latest = f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1)
    check(latest.role, '2'); check(latest.scope, '2')
    await f.close()
  }
  for (const failure of [500, 'network', 403]) {
    const f = await fixture(); await loaded(f); f.state.listError = failure
    await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click()
    await f.page.locator('.workspace-orders-feedback .form-message-danger').waitFor()
    if (failure === 403) { check(await rows(f).count(), 0); check(await f.page.locator('.workspace-orders-list .pagination-row').count(), 0) }
    else { f.state.listError = 0; await f.page.getByRole('button', { name: f.t('retry'), exact: true }).click(); await loaded(f); await f.page.locator('.workspace-orders-feedback').waitFor({ state: 'detached' }) }
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.tablesError = 403; await f.go('/admin/orders?restaurantId=2')
    await loaded(f, 2048); await f.page.getByText(f.t('tablesFailed'), { exact: true }).waitFor()
    check(await rows(f).count(), 20, 'Inactive-contract table filter does not block history')
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.count = 0; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click()
    await f.page.getByText(f.t('empty'), { exact: true }).waitFor(); check(await rows(f).count(), 0)
    check(await f.page.locator('.workspace-orders-list .pagination-row').count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    await f.page.locator('.pagination-page').filter({ hasText: /^3$/ }).click(); await loaded(f, 1008)
    f.state.count = 8; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await loaded(f)
    await f.page.waitForURL(url => url.searchParams.get('pageNumber') === '1')
    check(await rows(f).count(), 8); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.malformed = true
    await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click()
    await f.page.getByText(f.t('invalidResponse'), { exact: true }).waitFor()
    check(await rows(f).first().locator('td').first().getByText('#1048', { exact: true }).count(), 1, 'Keep verified old same-scope records, never apply malformed tenant response')
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await f.go('/admin/orders/9999?restaurantId=1')
    await f.page.getByText(f.t('notFound'), { exact: true }).waitFor()
    check(await f.page.locator('.workspace-order-sheet').count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    await f.page.locator('.workspace-orders-filters input[type=date]').nth(0).fill('2026-12-07')
    await f.page.getByText(f.t('empty'), { exact: true }).waitFor()
    const last = f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1); check(last.from, '2026-12-07'); check(last.to, '2026-12-07')
    const before = f.state.requests.filter(req => req.path.endsWith('/workspace')).length
    await f.page.locator('.workspace-orders-filters input[type=date]').nth(1).fill('2026-12-06')
    await f.page.getByText(f.t('dateRange'), { exact: true }).waitFor()
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, before, 'Invalid date range sends no order request')
    check(await rows(f).count(), 0); await f.close()
  }
  for (const transition of ['restaurant', 'aba', 'login']) {
    const f = await fixture(); await loaded(f)
    const held = f.hold(req => req.path.endsWith('/workspace') && req.rid === 1)
    await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await held.started.promise
    check(await rows(f).count(), 20, 'Silent same-query refresh preserves list')
    if (transition === 'login') {
      await f.go('/login'); await f.page.locator('input[type=email]').fill('fresh@example.com'); await f.page.locator('input[type=password]').fill('FreshPassword123!')
      f.state.user = '84'; f.state.role = 5; f.state.globalRole = 5
      await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Orders', { exact: true }).waitFor()
    } else {
      await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 002 · Branch 2', exact: true }).click(); await loaded(f, 2048)
      if (transition === 'aba') { await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 001 · Branch 1', exact: true }).click(); await loaded(f) }
    }
    held.release.resolve(); await f.page.waitForTimeout(50)
    if (transition === 'restaurant') check(await rows(f).first().locator('td').first().textContent().then(text => text.startsWith('#2048')), true)
    if (transition === 'login') { check(await f.page.locator('.workspace-order-sheet, .workspace-orders-results').count(), 0); check(await f.page.locator('.user-pill strong').textContent(), 'Fresh Orders') }
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    await f.page.getByRole('button', { name: f.t('group.completed') }).click(); await loaded(f, 1044)
    check(await rows(f).locator('.ui-badge').allTextContents().then(values => values.every(value => [catalogs.az['ui.orderStatus.served'], catalogs.az['ui.orderStatus.closed']].includes(value))), true)
    await f.page.getByRole('button', { name: f.t('reset'), exact: true }).click(); await loaded(f)
    await f.page.locator('.workspace-orders-filters select').nth(1).selectOption('2')
    await until(() => f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1)?.sourceId === '2')
    await f.page.locator('.workspace-orders-filter-summary').getByText(f.t('found').replace('{{count}}', '13'), { exact: true }).waitFor()
    await f.page.locator('.workspace-orders-filters select').nth(2).selectOption('7')
    await until(() => f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1)?.tableId === '7')
    await f.page.locator('.workspace-orders-filter-summary').getByText(f.t('found').replace('{{count}}', '5'), { exact: true }).waitFor()
    check(await rows(f).count(), 5)
    await f.page.getByRole('button', { name: f.t('reset'), exact: true }).click(); await loaded(f)
    await f.page.locator('.workspace-orders-filter-summary').getByText(f.t('found').replace('{{count}}', '47'), { exact: true }).waitFor()
    await f.page.locator('.pagination-row select').selectOption('10')
    await until(() => f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1)?.size === 10)
    await f.page.getByText(catalogs.az['ui.pagination.range'].replace('{{start}}', '1').replace('{{end}}', '10').replace('{{total}}', '47'), { exact: true }).waitFor()
    await f.page.locator('.pagination-page').filter({ hasText: /^2$/ }).click(); await loaded(f, 1038)
    const identity = await f.page.evaluate(() => { window.__workspaceIdentity = Math.random(); return window.__workspaceIdentity })
    await until(() => f.state.sockets.some(entry => entry.ready && !entry.closed))
    const before = f.state.requests.filter(req => req.path.endsWith('/workspace')).length
    f.event(2, '00000000-0000-4000-8000-000000000002'); await f.page.waitForTimeout(300)
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, before, 'Other restaurant events do not refetch')
    const held = f.hold(req => req.path.endsWith('/workspace')); f.event(); f.event()
    await until(() => held.used)
    check(await rows(f).count(), 10, 'Live refresh preserves existing page rows')
    check(await f.page.locator('.workspace-order-skeleton').count(), 0)
    held.release.resolve(); await loaded(f, 1038); await f.page.waitForTimeout(350)
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, before + 1, 'Duplicate live events coalesced')
    check(new URL(f.page.url()).searchParams.get('pageNumber'), '2')
    check(await f.page.evaluate(() => window.__workspaceIdentity), identity, 'No document refresh')
    await f.close()
  }
  {
    const f = await fixture({ role: 1, target: '/admin/orders?restaurantId=999' }); await f.page.getByText(f.t('denied'), { exact: true }).waitFor()
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, 0, 'Unknown metadata cannot trigger financial requests')
    await f.close()
  }
  {
    const f = await fixture({ role: 1 }); await loaded(f); f.state.optionsError = 500
    await f.page.locator('.restaurant-select-trigger').click(); await f.page.locator('.restaurant-select-remote-search input').fill('fail')
    await f.page.locator('.restaurant-select-remote-footer [role=alert]').waitFor()
    check(await rows(f).count(), 20, 'Transient options failure does not hide verified orders')
    f.state.optionsError = 0; await f.page.locator('.restaurant-select-remote-footer').getByRole('button', { name: f.t('retry') }).click()
    await f.page.locator('.restaurant-select-remote-footer [role=alert]').waitFor({ state: 'detached' }); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await f.go('/admin/orders/1048?restaurantId=1'); await f.page.locator('.workspace-order-sheet').waitFor()
    f.state.detailError = 403; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click()
    await f.page.getByText(f.t('denied'), { exact: true }).waitFor(); check(await f.page.locator('.workspace-order-sheet').count(), 0)
    await f.close()
  }
  for (const role of [1, 2, 3]) {
    const f = await fixture({ role, restaurantCount: 1 }); await loaded(f)
    await f.page.locator('.restaurant-select-readonly').waitFor()
    check(await f.page.locator('.restaurant-select-readonly').textContent(), 'Restaurant 001 · Branch 1')
    check(await f.page.locator('.restaurant-select-trigger').count(), 0, 'No dropdown when only selected restaurant exists')
    await f.page.locator('.restaurant-select-readonly').click()
    check(await f.page.locator('.restaurant-select-options').count(), 0)
    for (const width of [320, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
      await capture(f, 'single-restaurant-' + role + '-' + width + '-' + theme)
    }
    await f.go('/admin/orders/1048?restaurantId=1'); await f.page.locator('.workspace-order-sheet').waitFor()
    check(await f.page.locator('.restaurant-select-trigger').count(), 0, 'Single restaurant detail is readonly too')
    await f.close()
  }
  {
    const supplied = [{ id: 1, code: 'customer', name: 'Server guest label' }, { id: 2, code: 'waiter', name: 'Server waiter label' }]
    const f = await fixture({ sourceOptions: supplied }); await loaded(f)
    await sourceSelect(f).locator('option[value="2"]').waitFor({ state: 'attached' })
    check(await sourceSelect(f).locator('option').allTextContents(), [f.t('allSources'), ...supplied.map(item => item.name)], 'Labels are server data, not local hardcoded names')
    check(await rows(f).locator('td:nth-child(5)').allTextContents().then(values => values.includes(f.t('source.system')) && values.includes(f.t('source.admin'))), true, 'Legacy source facts stay in unfiltered history')
    await f.close()
  }
  {
    const f = await fixture({ sourceOptions: [{ id: 37, code: 'future', name: 'Future server capability' }] }); await loaded(f)
    await sourceSelect(f).selectOption('37')
    await f.page.getByText(f.t('empty'), { exact: true }).waitFor()
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).at(-1).sourceId, '37', 'No separate client source allowlist')
    await f.close()
  }
  for (const sourceError of [500, 'network', 404]) {
    const f = await fixture({ sourceError }); await loaded(f)
    await f.page.getByText(f.t('sourcesFailed'), { exact: true }).waitFor()
    check(await sourceSelect(f).isDisabled(), true)
    check(await sourceSelect(f).locator('option').allTextContents(), [f.t('allSources')], 'No static fallback on API failure')
    f.state.sourceError = 0; await f.page.getByRole('button', { name: f.t('retry'), exact: true }).click()
    await sourceSelect(f).locator('option[value="2"]').waitFor({ state: 'attached' }); check(await sourceSelect(f).isEnabled(), true)
    await f.close()
  }
  {
    const f = await fixture({ sourceOptions: [] }); await loaded(f)
    check(await sourceSelect(f).isDisabled(), true); check(await sourceSelect(f).locator('option').count(), 1)
    await f.close()
  }
  {
    const f = await fixture({ sourceOptions: [{ id: 1, code: 'customer', name: '' }] }); await loaded(f)
    await f.page.getByText(f.t('sourcesFailed'), { exact: true }).waitFor(); check(await sourceSelect(f).isDisabled(), true)
    check(await rows(f).count(), 20, 'Malformed metadata cannot add choices or break unfiltered history')
    await f.close()
  }
  {
    const f = await fixture({ target: '/admin/orders?restaurantId=1&sourceId=3' })
    await f.page.getByText(f.t('invalidFilters'), { exact: true }).waitFor()
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, 0, 'Unavailable legacy source cannot be submitted as a filter')
    await f.close()
  }
  {
    const f = await fixture({ target: '/admin/orders?restaurantId=1&sourceId=2', sourceError: 500 })
    await f.page.getByText(f.t('sourcesFailed'), { exact: true }).waitFor()
    check(f.state.requests.filter(req => req.path.endsWith('/workspace')).length, 0, 'Filtered request waits for metadata validation')
    f.state.sourceError = 0; await f.page.getByRole('button', { name: f.t('retry'), exact: true }).click(); await loaded(f)
    check(await rows(f).count(), 13); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await sourceSelect(f).locator('option[value="2"]').waitFor({ state: 'attached' })
    const held = f.hold(req => req.path.endsWith('/workspace/sources') && req.language === 'en')
    await f.page.locator('.language-switcher-trigger').click(); await f.page.locator('.language-switcher-option[lang=en]').click()
    await until(() => held.used)
    check(await sourceSelect(f).isDisabled(), true); check(await sourceSelect(f).locator('option').count(), 1, 'Clear previous-language choices immediately')
    await f.page.locator('.language-switcher-trigger').click(); await f.page.locator('.language-switcher-option[lang=ru]').click()
    await sourceSelect(f).getByRole('option', { name: catalogs.ru['ui.panelOrders.source.waiter'], exact: true }).waitFor({ state: 'attached' })
    held.release.resolve(); await f.page.waitForTimeout(50)
    check(await sourceSelect(f).locator('option').allTextContents(), [catalogs.ru['ui.panelOrders.allSources'], catalogs.ru['ui.panelOrders.source.customer'], catalogs.ru['ui.panelOrders.source.waiter']], 'Late English metadata cannot overwrite Russian choices')
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await sourceSelect(f).locator('option[value="2"]').waitFor({ state: 'attached' })
    const held = f.hold(req => req.path.endsWith('/workspace/sources') && req.rid === 2)
    f.state.sourceOptions = [{ id: 2, code: 'waiter', name: 'Old branch label' }]
    await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 002 · Branch 2', exact: true }).click()
    await until(() => held.used); await loaded(f, 2048)
    check(await sourceSelect(f).locator('option').count(), 1, 'Old branch choices are not retained while new choices load')
    f.state.sourceOptions = [{ id: 1, code: 'customer', name: 'Current branch label' }]
    await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 001 · Branch 1', exact: true }).click(); await loaded(f)
    await sourceSelect(f).getByRole('option', { name: 'Current branch label' }).waitFor({ state: 'attached' })
    held.release.resolve(); await f.page.waitForTimeout(50)
    check(await sourceSelect(f).locator('option').allTextContents(), [f.t('allSources'), 'Current branch label'], 'ABA scope prevents old restaurant metadata overwrite')
    await f.close()
  }
  {
    const f = await fixture({ sourceError: 403 }); await f.page.getByText(f.t('denied'), { exact: true }).waitFor()
    check(await rows(f).count(), 0); check(await sourceSelect(f).locator('option[value="1"], option[value="2"]').count(), 0)
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    const held = f.hold(req => req.path.endsWith('/workspace/sources') && req.language === 'en')
    await f.page.locator('.language-switcher-trigger').click(); await f.page.locator('.language-switcher-option[lang=en]').click(); await until(() => held.used)
    await f.go('/login'); await f.page.locator('input[type=email]').fill('fresh@example.com'); await f.page.locator('input[type=password]').fill('FreshPassword123!')
    f.state.user = '84'; f.state.role = 5; f.state.globalRole = 5
    await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Orders', { exact: true }).waitFor()
    held.release.resolve(); await f.page.waitForTimeout(50)
    check(await sourceSelect(f).count(), 0, 'Pending old-user metadata cannot restore finance UI')
    check(await f.page.locator('.user-pill strong').textContent(), 'Fresh Orders'); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f)
    const served = { ...records(1)[0], statusId: 2005, readyAt: '2026-12-06T00:50:00Z', servedAt: '2026-12-06T01:10:00Z' }
    const open = { id: 11, statusId: 7001, openedAt: '2026-12-06T00:20:00Z', closedAt: null }
    const closed = { ...open, statusId: 7002, closedAt: '2026-12-06T03:00:00Z' }
    const unpaid = { totalAmount: 100, depositCreditAmount: 0, paidAmount: 0, remainingAmount: 100, requiresReview: false, hasPendingPayment: false }
    const stateText = key => catalogs[language]['ui.orderDetailState.' + key]
    const cases = [
      { name: 'open-unpaid', session: open, bill: unpaid, sessionState: 'open', payment: 'unpaid', capture: true },
      { name: 'closed-settled', session: closed, bill: { ...unpaid, paidAmount: 100, remainingAmount: 0 }, sessionState: 'closed', payment: 'settled', capture: true },
      { name: 'open-deposit-settled', session: open, bill: { ...unpaid, depositCreditAmount: 100, remainingAmount: 0 }, sessionState: 'open', payment: 'settled' },
      { name: 'partial', session: open, bill: { ...unpaid, depositCreditAmount: 10, remainingAmount: 90 }, sessionState: 'open', payment: 'partial' },
      { name: 'pending', session: open, bill: { ...unpaid, hasPendingPayment: true }, sessionState: 'open', payment: 'pending' },
      { name: 'review', session: open, bill: { ...unpaid, totalAmount: null, depositCreditAmount: null, paidAmount: null, remainingAmount: null, requiresReview: true }, sessionState: 'open', payment: 'review' },
      { name: 'unknown-amount', session: open, bill: { ...unpaid, paidAmount: null }, sessionState: 'open', payment: 'review' },
      { name: 'zero', session: open, bill: { ...unpaid, totalAmount: 0, remainingAmount: 0 }, sessionState: 'open', payment: 'notRequired' },
      { name: 'cancelled-session', session: { ...closed, statusId: 7003 }, bill: unpaid, sessionState: 'cancelled', payment: 'unpaid' },
      { name: 'absent', session: null, bill: null, order: { ...served, tableSessionId: null }, sessionState: 'absent', payment: 'unavailable' },
      { name: 'old-api', session: undefined, bill: null, order: { ...served, statusId: 2006, closedAt: '2026-12-06T02:00:00Z' }, sessionState: 'unknown', payment: 'unavailable' },
      { name: 'legacy-no-served-time', session: closed, bill: unpaid, order: { ...served, statusId: 2006, servedAt: null, closedAt: '2026-12-06T02:00:00Z' }, sessionState: 'closed', payment: 'unpaid' },
    ]
    for (const scenario of cases) {
      f.state.detailPatch = { order: scenario.order || served, session: scenario.session, bill: scenario.bill }
      await f.go('/admin/orders/1048?restaurantId=1'); await f.page.locator('.workspace-order-sheet').waitFor()
      check(await f.page.locator('.workspace-order-session-state .ui-badge').textContent(), stateText('session.' + scenario.sessionState), scenario.name)
      check(await f.page.locator('.workspace-order-settlement-state .ui-badge').textContent(), stateText('payment.' + scenario.payment), scenario.name)
      check(await f.page.locator('.workspace-order-timeline').getByText(f.t('stage.closed'), { exact: true }).count(), 0, 'No Closed service stage')
      const times = await f.page.locator('.workspace-order-timeline time').allTextContents()
      check(scenario.name === 'legacy-no-served-time' ? times.at(-1) === '—' : times.at(-1).endsWith('05:10'), true, 'Only actual servedAt, never order/session closedAt')
      check(await f.page.locator('.workspace-order-detail-toolbar button').count(), 1, 'Toolbar remains refresh-only')
      check(await f.page.locator('.workspace-order-context button').count(), 0, 'No payment or session mutation controls')
      if (scenario.name === 'review') check(await f.page.locator('.workspace-order-bill dd').allTextContents(), ['—', '—', '—', '—'])
      if (scenario.name === 'zero') check(await f.page.locator('.workspace-order-settlement-state .ui-badge-success').count(), 0, 'Zero bill is not Paid')
      if (scenario.name === 'absent' || scenario.name === 'old-api') check(await f.page.locator('.workspace-order-session-state dl').count(), 0)
      if (scenario.session) check(await f.page.locator('.workspace-order-session-state dd').last().textContent().then(text => scenario.session.closedAt ? text.endsWith('07:00') : text === '—'), true)
      if (scenario.capture) for (const width of [320, 1440]) for (const theme of ['light', 'dark']) {
        await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
        await capture(f, 'state-' + scenario.name + '-' + language + '-' + width + '-' + theme)
      }
      await f.go('/admin/orders?restaurantId=1'); await loaded(f)
    }
    await f.close()
  }
  await localizationPagination()
  console.log(`PASS ${checks} workspace order and localization browser checks; ${screenshots} screenshots; mocked HTTP/WebSocket only`)
  }
} finally { await browser.close() }
