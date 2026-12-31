import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const origin = 'https://conversion.test', dist = path.resolve('dist'), shots = path.join(dist, 'order-conversion')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`))]))
let checks = 0, screenshots = 0
const check = (a, b, m) => { assert.deepEqual(a, b, m); checks++ }, defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise } }
const canonicalId = '42f570e0-2fae-4cc2-8a13-975dc3851e17'
async function fixture({ language = 'az', role = 4, globalRole = role, readError = 0, eligible = true, empty = false, free = false, existing = false, cancelled = false, badIdentity = false, targetSession = 55, longText = false, ordersOnPage = false, photos = false, photoError = 0, packageBlocked = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const items = [{ itemId: 1, name: 'Latte', quantity: 2, unitPrice: free ? 0 : 7, lineAmount: free ? 0 : 14, note: 'Az şəkərli <img src=x onerror=alert(1)>' }, { itemId: 2, name: 'Toyuqlu sendviç', quantity: 1, unitPrice: free ? 0 : 10, lineAmount: free ? 0 : 10, note: 'Soğansız <script>window.hacked=true</script>' }, { itemId: 4, name: 'Americano', quantity: 1, unitPrice: free ? 0 : 5, lineAmount: free ? 0 : 5, note: null }]
  if (longText) { items[0].name = 'VeryLongAcceptedProductName'.repeat(7); items[0].note = 'Очень длинное примечание клиента. '.repeat(12) }
  const accepted = { id: 21, requestId: '77f570e0-2fae-4cc2-8a13-975dc3851e17', offerId: 11, offerRevision: 2, selectionRevision: 3, acceptedAt: '2026-12-11T10:00:00Z', actorUserId: 84, total: free ? 0 : 29, items }
  const state = { user: role === 5 ? '84' : '42', role, globalRole, readError, badIdentity, eligible, empty, accepted, saved: null, canonicalBody: null, created: 0, dispatches: 0, reserved: 0, consumed: 0, shortage: false, loss: '', lookupError: 0, reject: '', rejectStatus: 409, badReceipt: false, requests: [], holds: [], errors: [], sockets: [] }
  const profile = () => ({ userId: state.user, name: state.user === '99' ? 'Fresh' : 'QA', surname: 'Conversion', roleId: state.globalRole, restaurantId: state.role === 5 ? null : 1, isActive: true, profiles: state.role === 5 ? [] : [1, 2].map(restaurantId => ({ restaurantId, restaurantName: 'Local restaurant ' + restaurantId, roleId: state.role, isActive: true })), permissions: ['ManageOrders', 'RecordReservationArrival', 'ManageReservations', 'ViewRestaurantInfo'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-conversion-' + state.user, sessionVersion: 1, exp: Date.parse('2026-12-12T12:00:00Z') / 1000 })).toString('base64url') + '.synthetic'
  const buildOrder = () => ({ id: 1048, restaurantId: 1, reservationId: 208, tableId: 7, tableSessionId: 55, waiterUserId: 42, sourceId: 2, statusId: cancelled ? 2007 : 2001, openedAt: '2026-12-11T10:01:00Z', sentToKitchenAt: null, cancelledAt: cancelled ? '2026-12-11T10:02:00Z' : null, subtotal: cancelled ? 0 : accepted.total, items: items.map((l, i) => ({ id: i + 101, ...l, cancelledQuantity: cancelled ? l.quantity : 0, lineTotal: cancelled ? 0 : l.lineAmount })), canCancel: false, canMarkServed: false, canRequestCancellation: false, canForwardCancellationRequest: false, cancellationRequest: null, cancellationReason: null, note: null, servedAt: null })
  const create = (requestId, body) => { if (!state.saved) { state.created++; state.canonicalBody = structuredClone(body); state.saved = { id: 31, reservationId: 208, requestId, createdAt: '2026-12-11T10:01:00Z', actorUserId: 42, tableSessionId: 55, accepted: structuredClone(state.accepted), order: buildOrder() } } }
  if (existing || cancelled) create(canonicalId, { requestId: canonicalId, expectedTableSessionId: 55, expectedSelectionRevision: 3, offerId: 11, expectedOfferRevision: 2, consentId: 21 })
  const current = () => ({ restaurantId: state.badIdentity ? 2 : 1, reservationId: 208, tableSessionId: targetSession, canConvert: role === 4 && state.eligible && !state.empty && !state.saved && !packageBlocked, unavailableReasonCode: state.saved ? 'ConversionAlreadyExists' : state.empty ? 'ConversionUnavailable' : packageBlocked ? 'PackageModuleUnavailable' : !state.eligible ? 'ConversionConsentChanged' : null, candidateConsent: state.saved || state.empty ? null : structuredClone(state.accepted), conversion: structuredClone(state.saved), canSendToKitchen: role === 4 && Boolean(state.saved && state.saved.order.statusId === 2001 && !state.saved.order.sentToKitchenAt && state.eligible) })
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (role !== 5) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { state.sockets.push(socket); socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }) })
  const ping = setInterval(() => { for (const socket of state.sockets) try { socket.send('{"type":6}\x1e') } catch {} }, 5000)
  const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  const error = (route, status, code = 'AccessDenied', details = []) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, details, message: 'Synthetic conversion error' }) })
  const reservation = { id: 208, restaurantId: 1, tableId: 7, tableSessionId: 55, tableName: 'Masa-7', restaurantName: 'Local restaurant', customerName: 'Demo customer', reservedAt: '2026-12-11T09:00:00Z', arrivedAt: '2026-12-11T09:05:00Z', seatedAt: '2026-12-11T09:06:00Z', noShowDeadlineAt: '2026-12-11T09:15:00Z', peopleCount: 2, statusId: 1005, status: 'Seated', depositAmount: 10, timeZone: 'Asia/Baku' }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/qa-product.png') return route.fulfill({ body: fs.readFileSync('public/ecafe-icon.png'), contentType: 'image/png' })
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fake', connectionToken: 'fake', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 }); return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }) }
    const record = { path: p, method: req.method(), body: req.postDataJSON(), user: state.user, role: req.headers()['x-active-role-id'], scope: req.headers()['x-active-restaurant-id'] }; state.requests.push(record)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) return json(route, { language: record.body?.language || language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'mock', fallbackLanguage: 'az', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(record.role) || role, restaurantId: Number(record.scope) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p === '/api/v1/public/restaurants/1/menu') { const held = state.holds.find(h => !h.used && h.match(record)); if (held) { held.used = true; held.started.resolve(); await held.release.promise } return photoError && (role !== 4 || state.requests.filter(r => r.path === p).length > 1) ? error(route, photoError) : json(route, photos ? [{ id: 1, name: 'Current catalog', items: [{ id: 1, name: 'Catalog changed name', basePrice: 999, fileUrl: '/qa-product.png' }, { id: 2, name: 'Missing photo' }, { id: 4, name: 'Broken photo', fileUrl: '/broken-photo.png' }] }] : []) }
    if (p.includes('/order-conversion')) {
      const snapshot = current(), held = state.holds.find(h => !h.used && h.match(record))
      if (held) { held.used = true; held.started.resolve(); await held.release.promise }
      if (record.user === '99' || record.scope && record.scope !== '1') return error(route, 403)
      if (req.method() === 'GET' && !p.includes('/requests/')) return state.readError ? error(route, state.readError) : json(route, snapshot)
      if (p.includes('/requests/')) { if (state.lookupError) return error(route, state.lookupError); return state.saved?.requestId === p.split('/').at(-1) ? json(route, { requestId: state.saved.requestId, isReplay: true, context: current() }) : error(route, 404, 'ConversionRequestNotFound') }
      if (record.role !== '4') return error(route, 403)
      if (state.reject) return error(route, state.rejectStatus, state.reject)
      if (state.loss === 'create-before') return route.abort('failed')
      const b = record.body
      if (state.saved?.requestId === b.requestId && JSON.stringify(state.canonicalBody) !== JSON.stringify(b)) return error(route, 409, 'ConversionRequestConflict')
      if (!state.saved && (!state.eligible || state.empty || b.consentId !== state.accepted.id || b.offerId !== state.accepted.offerId || b.expectedOfferRevision !== state.accepted.offerRevision)) return error(route, 409, '5157')
      const isReplay = Boolean(state.saved); create(b.requestId, b)
      const reply = { requestId: b.requestId, isReplay, context: current() }; if (state.badReceipt) reply.context.conversion.order.subtotal++
      return state.loss === 'create-after' ? route.abort('failed') : json(route, reply)
    }
    if (p.endsWith('/send-to-kitchen')) {
      const held = state.holds.find(h => !h.used && h.match(record)); if (held) { held.used = true; held.started.resolve(); await held.release.promise }
      if (state.loss === 'send-before') return route.abort('failed')
      if (state.shortage) return error(route, 409, 'KitchenOrderStockInsufficient', [{ field: 'Ingredient', message: 'Milk' }, { field: 'Required', message: '400' }, { field: 'Available', message: '100' }, { field: 'Unit', message: 'ml' }])
      if (!state.saved.order.sentToKitchenAt) { state.saved.order.sentToKitchenAt = '2026-12-11T10:03:00Z'; state.dispatches++; state.reserved++ }
      return state.loss === 'send-after' ? route.abort('failed') : json(route, state.saved.order)
    }
    if (p.endsWith('/mine/55')) return json(route, { id: 55, restaurantId: 1, tableId: 7, tableNo: 7, tableName: 'Masa-7', reservationId: 208, waiterUserId: 42, customerName: 'Demo customer', peopleCount: 2, statusId: 7001, openedAt: '2026-12-11T09:06:00Z', closedAt: null, timeZone: 'Asia/Baku' })
    if (p.endsWith('/orders')) return json(route, { items: ordersOnPage && state.saved ? [state.saved.order] : [], totalCount: ordersOnPage && state.saved ? 1 : 0, pageIndex: 1, totalPages: ordersOnPage && state.saved ? 1 : 0, hasPreviousPage: false, hasNextPage: false })
    if (p.endsWith('/preselection') || p.includes('/arrival-offer')) return error(route, 404, 'NotFound')
    if (p.endsWith('/late-arrival')) return json(route, { canRequest: false, arrivalChoices: [], offer: null, timeZone: 'Asia/Baku' })
    if (p === '/api/v1/public/reservations/208' || p === '/api/v1/restaurants/1/reservations/208') return json(route, reservation)
    if (p.endsWith('/history')) return json(route, { items: [] })
    return json(route, null)
  })
  const prepare = async page => { page.setDefaultTimeout(10000); await page.clock.setFixedTime(new Date('2026-12-11T10:00:00Z')); page.on('pageerror', e => state.errors.push(e.message)) }
  const url = role === 4 ? '/waiter/restaurants/1/sessions/55/orders' : role === 5 ? '/confirmation?reservationId=208' : '/admin/reservations/208?restaurantId=1'
  const page = await context.newPage(); await prepare(page)
  const initialConversion = empty && role === 4 ? page.waitForResponse(response => response.ok() && new URL(response.url()).pathname.endsWith('/order-conversion')) : null
  await page.goto(origin + url)
  await initialConversion
  return { state, page, context, current, create, t: key => catalogs[language]['ui.orderConversion.' + key], hold(match) { const h = { match, started: defer(), release: defer(), used: false }; state.holds.push(h); return h }, async go(url) { await page.evaluate(url => { history.pushState({}, '', url); dispatchEvent(new PopStateEvent('popstate')) }, url) }, async secondPage() { const page = await context.newPage(); await prepare(page); await page.goto(origin + url); return page }, async close() { for (const h of state.holds) h.release.resolve(); clearInterval(ping); await context.close(); check(state.errors, []); check(state.requests.filter(r => !['GET', 'HEAD'].includes(r.method) && !/order-conversion$|send-to-kitchen$|user\/(login|refresh|logout)|localization/.test(r.path)), [], 'No A/B/payment/stock mutation') } }
}
const panel = page => page.locator('.order-conversion')
const posts = f => f.state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/order-conversion'))
const sends = f => f.state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/send-to-kitchen'))
async function loaded(f, page = f.page) {
  try {
    await panel(page).locator('h2').first().waitFor()
    const disclosure = panel(page).locator('.conversion-compact-heading h2 button')
    if (await disclosure.count() && await disclosure.getAttribute('aria-expanded') === 'false') await disclosure.click()
  } catch (e) { console.log(JSON.stringify({ errors: f.state.errors, requests: f.state.requests, body: (await page.locator('body').innerText()).slice(0, 2800) })); throw e }
}
async function review(f, page = f.page) { await panel(page).getByRole('button', { name: f.t('convert'), exact: true }).click(); await panel(page).getByRole('heading', { name: f.t('reviewTitle'), exact: true }).waitFor() }
async function confirm(f, page = f.page) { await review(f, page); await panel(page).getByRole('button', { name: f.t('confirm'), exact: true }).click() }
async function result(f, page = f.page) { await panel(page).locator('[data-result-heading]').waitFor() }
async function capture(f, name) { await f.page.evaluate(() => scrollTo(0, 0)); await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true, animations: 'disabled' }); screenshots++; check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); check(await panel(f.page).evaluate(e => e.scrollWidth <= e.clientWidth + 1), true) }
try {
  for (const [language, width] of [['az', 320], ['en', 390], ['ru', 390]]) {
    const f = await fixture({ language, packageBlocked: true }); await f.page.setViewportSize({ width, height: 844 }); await loaded(f)
    await panel(f.page).getByText(f.t('packageConversionBlocked'), { exact: true }).waitFor()
    check(await panel(f.page).getByText('Latte', { exact: false }).count() > 0, true)
    check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).count(), 0)
    check(posts(f).length, 0); await capture(f, `package-blocked-${language}-${width}`); await f.close()
  }
  {
    const f = await fixture(); await loaded(f)
    f.state.reject = 'PackageModuleUnavailable'
    await confirm(f)
    await panel(f.page).getByText(f.t('packageConversionBlocked'), { exact: true }).waitFor()
    check(await panel(f.page).locator('[data-convert]').count(), 0)
    check(await panel(f.page).getByText(f.t('changed'), { exact: true }).count(), 0)
    check(posts(f).length, 1); check(f.state.created, 0); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language, photos: true, existing: true, ordersOnPage: true }); await loaded(f); await result(f)
    const sendLabel = catalogs[language]['ui.pages.staff.waiter_session_orders_page.metbexe_gonder_784c49']
    await f.page.locator('.waiter-order-row').waitFor(); check(await f.page.getByRole('button', { name: sendLabel, exact: true }).count(), 1); check(await panel(f.page).getByRole('button', { name: sendLabel, exact: true }).count(), 0)
    check(await panel(f.page).locator('.conversion-compact-heading > .ui-badge').innerText(), catalogs[language]['ui.orderStatus.notSent'])
    await panel(f.page).locator('img[data-product-photo]').first().waitFor(); await f.page.waitForFunction(() => [...document.querySelectorAll('.conversion-terms img')].every(i => i.complete && i.naturalWidth > 0))
    check(await panel(f.page).getByText('Catalog changed name', { exact: true }).count(), 0); check(f.state.saved.accepted.total, 29)
    check(f.state.requests.filter(r => r.path.endsWith('/public/restaurants/1/menu')).length, 2, 'One photo batch plus the existing order-menu read; no per-line requests')
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `single-send-photos-${language}-${width}-${theme}`) }
    const sent = f.page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/send-to-kitchen')); await f.page.getByRole('button', { name: sendLabel, exact: true }).click(); await sent; await f.page.waitForFunction(label => ![...document.querySelectorAll('button')].some(b => b.textContent.trim() === label), sendLabel); check(sends(f).length, 1); check(f.state.reserved, 1); check(f.state.created, 1); await f.close()
  }
  for (const photoError of [401, 403, 404, 503]) { const f = await fixture({ photos: true, photoError }); await loaded(f); check(await panel(f.page).locator('[data-convert]').isEnabled(), true); check(await f.page.locator('.user-pill strong').innerText(), 'QA Conversion'); check(posts(f).length, 0); check(await panel(f.page).locator('img[data-product-photo]').count(), 0); await f.close() }
  {
    const f = await fixture({ photos: true }); await loaded(f); await f.go('/waiter'); const prior = f.state.requests.filter(r => r.path.endsWith('/public/restaurants/1/menu')).length
    const held = f.hold(r => r.path.endsWith('/public/restaurants/1/menu') && f.state.requests.filter(x => x.path === r.path).length >= prior + 2)
    await f.go('/waiter/restaurants/1/sessions/55/orders'); await held.started.promise; await loaded(f)
    await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '99'; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Conversion', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(150)
    check(await f.page.locator('img[data-product-photo]').count(), 0, 'Late photo data does not return into a fresh account'); check(await f.page.locator('.user-pill strong').innerText(), 'Fresh Conversion'); check(posts(f).length + sends(f).length, 0); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f); check(await panel(f.page).locator('.conversion-line').count(), 3); check(await panel(f.page).locator('input,textarea,img,script').count(), 0); check(await f.page.evaluate(() => Boolean(window.hacked)), false)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `eligible-${language}-${width}-${theme}`) }
    await review(f); check(await panel(f.page).getByRole('heading', { name: f.t('reviewTitle'), exact: true }).evaluate(e => document.activeElement === e), true); await f.page.keyboard.press('Escape'); check(await panel(f.page).locator('.conversion-review').count(), 0); check(posts(f).length, 0); check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).evaluate(e => document.activeElement === e), true)
    await review(f); await capture(f, `review-${language}`); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/order-conversion')); await panel(f.page).getByRole('button', { name: f.t('confirm'), exact: true }).evaluate(e => { e.click(); e.click() }); await held.started.promise; check(posts(f).length, 1); check(await panel(f.page).locator('[data-result-heading]').count(), 0); check(await panel(f.page).getByRole('button', { name: f.t('history'), exact: true }).count(), 0); held.release.resolve(); await result(f); check(f.state.created, 1); check(f.state.saved.accepted.total, 29); check(f.state.reserved, 0); check(f.state.consumed, 0); check(sends(f).length, 0); check(Object.keys(posts(f)[0].body).sort(), ['consentId', 'expectedOfferRevision', 'expectedSelectionRevision', 'expectedTableSessionId', 'offerId', 'requestId']); await capture(f, `created-${language}`)
    await panel(f.page).getByRole('button', { name: f.t('history'), exact: true }).click(); check(await panel(f.page).locator('.conversion-history li').count(), 2); await f.page.reload(); await loaded(f); await result(f); check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).count(), 0); check(f.state.created, 1); await f.close()
  }
  {
    const f = await fixture({ free: true }); await loaded(f); await confirm(f); await result(f); check(f.state.saved.accepted.total, 0); check(f.state.created, 1); await f.close()
  }
  {
    const f = await fixture({ eligible: false }); await loaded(f)
    check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).isDisabled(), true)
    check(posts(f).length, 0); await f.close()
  }
  {
    const f = await fixture({ empty: true })
    await f.page.getByRole('group', { name: catalogs.az['ui.waiter.workspaceTabs'] }).waitFor()
    check(await panel(f.page).count(), 0); check(posts(f).length, 0); await f.close()
  }
  {
    const f = await fixture({ cancelled: true }); await loaded(f); await result(f); check(await panel(f.page).getByText(f.t('historicalTotal'), { exact: true }).count(), 1); check(f.state.saved.order.subtotal, 0); check(f.state.saved.accepted.total, 29); check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).count(), 0); check(await panel(f.page).locator('button').filter({ hasText: 'Mətbəxə göndər' }).count(), 0); await capture(f, 'cancelled-replay'); await panel(f.page).getByRole('button', { name: f.t('orderTab'), exact: true }).click(); check(await panel(f.page).locator('.conversion-current-order .conversion-total strong').innerText(), '0.00 AZN'); await f.page.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'cancelled-current-mobile'); await f.close()
  }
  {
    const f = await fixture({ existing: true }); await loaded(f); f.state.shortage = true; await panel(f.page).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).click(); await panel(f.page).getByText(f.t('stockBlocked'), { exact: true }).waitFor(); check(f.state.saved.order.sentToKitchenAt, null); check(f.state.reserved, 0); check(f.state.created, 1); await capture(f, 'shortage'); f.state.shortage = false; await panel(f.page).getByRole('button', { name: 'Eyni sifarişi təkrar göndər', exact: true }).click(); await panel(f.page).getByText(f.t('sent'), { exact: true }).waitFor(); check(f.state.dispatches, 1); check(f.state.reserved, 1); check(f.state.consumed, 0); check(sends(f).map(r => r.path), ['/api/v1/restaurants/1/table-sessions/55/orders/1048/send-to-kitchen', '/api/v1/restaurants/1/table-sessions/55/orders/1048/send-to-kitchen']); await f.close()
  }
  for (const loss of ['create-before', 'create-after']) {
    const f = await fixture(); await loaded(f); f.state.loss = loss; await confirm(f); await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); const body = posts(f)[0].body; check(await panel(f.page).locator('[data-result-heading]').count(), 0); await f.page.reload(); await loaded(f)
    if (loss.endsWith('before')) { await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).waitFor(); f.state.loss = ''; await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).click() }
    await result(f); check(posts(f).length, loss.endsWith('before') ? 2 : 1); check(posts(f).at(-1).body, body); check(f.state.created, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await review(f); f.create(canonicalId, { requestId: canonicalId }); await panel(f.page).getByRole('button', { name: f.t('confirm'), exact: true }).click(); await result(f); check(f.state.created, 1); check(f.state.saved.requestId, canonicalId); check(await panel(f.page).getByText(f.t('restored'), { exact: true }).count(), 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.loss = 'create-before'; await confirm(f); await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); f.create(canonicalId, { requestId: canonicalId }); await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).click(); await result(f); check(posts(f).length, 1); check(f.state.created, 1); check(f.state.requests.some(r => r.path.includes('/requests/')), true); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const second = await f.secondPage(); await loaded(f, second); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/order-conversion')); await confirm(f); await held.started.promise; await panel(second).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(posts(f).length, 1); held.release.resolve(); await result(f); await result(f, second); check(f.state.created, 1); await f.close()
  }
  for (const loss of ['send-before', 'send-after']) {
    const f = await fixture({ existing: true }); await loaded(f); f.state.loss = loss; await panel(f.page).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).click(); await panel(f.page).getByText(f.t('unknown'), { exact: true }).waitFor(); await f.page.reload(); await loaded(f); f.state.loss = ''
    if (loss.endsWith('before')) await panel(f.page).getByRole('button', { name: 'Eyni sifarişi təkrar göndər', exact: true }).click()
    await panel(f.page).getByText(f.t('sent'), { exact: true }).waitFor(); check(f.state.created, 1); check(f.state.dispatches, 1); check(f.state.reserved, 1); check(f.state.consumed, 0); await f.close()
  }
  for (const role of [2, 3, 5]) { const f = await fixture({ role, globalRole: role === 3 ? 2 : role, existing: true }); await loaded(f); await result(f); check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).count(), 0); check(posts(f).length + sends(f).length, 0); await f.page.setViewportSize({ width: 390, height: 1000 }); await capture(f, `readonly-${role}`); await f.close() }
  for (const language of ['az', 'en', 'ru']) for (const cancelled of [false, true]) {
    const f = await fixture({ role: 5, language, existing: true, cancelled }); await loaded(f); await result(f)
    check(await panel(f.page).locator('h2').innerText(), catalogs[language]['ui.customerPreselection.orderTitle'])
    check(await panel(f.page).locator('a').first().getAttribute('href'), '/orders?sessionId=55&orderId=1048')
    check(await panel(f.page).locator('.customer-accepted-line strong').innerText(), (cancelled ? '0.00' : '29.00') + ' AZN')
    check(await panel(f.page).locator('.customer-product-history').getAttribute('open'), null)
    check(posts(f).length + sends(f).length, 0)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `customer-${cancelled ? 'cancelled' : 'created'}-${language}-${width}-${theme}`) }
    await f.close()
  }
  for (const role of [2, 3, 5]) {
    const f = await fixture({ role, empty: true })
    for (let i = 0; i < 100 && !f.state.requests.some(r => r.path.endsWith('/order-conversion')); i++) await f.page.waitForTimeout(100)
    check(f.state.requests.some(r => r.path.endsWith('/order-conversion')), true)
    await f.page.locator('.order-conversion [role=status]').waitFor({ state: 'hidden' })
    check(await panel(f.page).count(), 0); check(posts(f).length + sends(f).length, 0); await f.close()
  }
  for (const status of [401, 403, 404, 503]) { const f = await fixture({ readError: status }); await f.page.waitForTimeout(350); if (status === 503) await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); else check(await panel(f.page).count(), 0); check(posts(f).length, 0); await f.close() }
  {
    const f = await fixture({ badIdentity: true }); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); check(posts(f).length, 0); await f.close()
  }
  {
    // A historical binding cannot be installed under an inconsistent context/session, even without send capability.
    const f = await fixture({ existing: true, eligible: false, targetSession: 56 }); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); check(await f.page.locator('[data-result-heading]').count(), 0); check(posts(f).length, 0); check(sends(f).length, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await review(f); f.state.eligible = false; f.state.reject = '5157'; await panel(f.page).getByRole('button', { name: f.t('confirm'), exact: true }).click(); await panel(f.page).getByText(f.t('customerOnlyConsent'), { exact: true }).first().waitFor(); check(f.state.created, 0); check(f.state.reserved, 0); check(await panel(f.page).locator('[data-result-heading]').count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await review(f); await f.page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Unavailable', 'SecurityError') } }); await panel(f.page).getByRole('button', { name: f.t('confirm'), exact: true }).click(); await panel(f.page).getByText(f.t('storageUnavailable'), { exact: true }).waitFor(); check(posts(f).length, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/order-conversion')); await confirm(f); await held.started.promise; await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '99'; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Conversion', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(150); check(await panel(f.page).count(), 0); check(await f.page.locator('.user-pill strong').innerText(), 'Fresh Conversion'); await f.close()
  }
  {
    const f = await fixture({ targetSession: 56 }); await loaded(f); check(await panel(f.page).getByRole('button', { name: f.t('convert'), exact: true }).isDisabled(), true); check(posts(f).length, 0); await f.close()
  }
  for (const role of [1, 6]) { const f = await fixture({ role }); await f.page.waitForTimeout(350); check(f.state.requests.some(r => r.path.includes('/order-conversion')), false); await f.close() }
  {
    const f = await fixture({ language: 'ru', longText: true }); await loaded(f); await f.page.setViewportSize({ width: 320, height: 1000 }); await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(f, 'long-ru-mobile'); await f.page.setViewportSize({ width: 1440, height: 1000 }); await f.page.evaluate(() => document.documentElement.dataset.theme = 'light'); await capture(f, 'long-ru-desktop'); await confirm(f); await result(f); check(f.state.saved.order.items[0].name, f.state.accepted.items[0].name); check(f.state.saved.order.items[0].note, f.state.accepted.items[0].note); await f.close()
  }
  {
    const f = await fixture({ globalRole: 2 }); await loaded(f); await confirm(f); await result(f); check(posts(f)[0].role, '4'); check(f.state.created, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.loss = 'create-before'; await confirm(f); await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).click(); await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).waitFor(); f.state.lookupError = 503; await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).click(); await f.page.waitForTimeout(150); check(posts(f).length, 1); check(f.state.created, 0); check(await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).count(), 0); await f.close()
  }
  for (const status of [401, 403, 503]) {
    const f = await fixture(); await loaded(f); f.state.reject = status === 503 ? 'ServiceUnavailable' : 'SessionInvalid'; f.state.rejectStatus = status; await confirm(f)
    if (status === 503) await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); else await panel(f.page).waitFor({ state: 'detached' })
    check(posts(f).length, 1); check(f.state.created, 0); check(await f.page.locator('.user-pill strong').innerText(), 'QA Conversion'); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.badReceipt = true; await confirm(f); await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(await panel(f.page).locator('[data-result-heading]').count(), 0); check(await panel(f.page).getByRole('button', { name: f.t('history'), exact: true }).count(), 0); check(f.state.created, 1); f.state.badReceipt = false; await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).click(); await result(f); check(posts(f).length, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const held = f.hold(r => r.method === 'GET' && r.path.endsWith('/order-conversion')); await panel(f.page).getByRole('button', { name: f.t('refresh'), exact: true }).click(); await held.started.promise; await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').first().click(); f.state.accepted.id = 22; await f.go('/waiter/restaurants/1/sessions/55/orders'); await loaded(f); held.release.resolve(); await f.page.waitForTimeout(150); check((await panel(f.page).locator('.conversion-facts dd').first().innerText()), '#22'); check(posts(f).length, 0); await f.close()
  }
  console.log(`PASS ${checks} conversion browser checks; ${screenshots} screenshots; synthetic HTTP/WS only`)
} finally { await browser.close() }
