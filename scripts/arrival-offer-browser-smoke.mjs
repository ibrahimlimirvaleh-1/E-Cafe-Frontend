import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const origin = 'https://arrival.test', dist = path.resolve('dist'), shots = path.join(dist, 'arrival-offer')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`))]))
let checks = 0, screenshots = 0
const check = (a, b, message) => { assert.deepEqual(a, b, message); checks++ }
const defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise } }
const line = (itemId, name, quantity, initialUnitPrice, currentUnitPrice, availability = 'available') => ({ itemId, name, currentName: availability === 'notOnSale' ? null : name, quantity, note: itemId === 1 ? 'Az şəkərli <img src=x onerror=alert(1)>' : itemId === 2 ? 'Soğansız <script>window.hacked=true</script>' : null, initialUnitPrice, currentUnitPrice, availability, excludedByCustomer: false, included: availability === 'available', lineAmount: availability === 'available' ? quantity * currentUnitPrice : null })
const lines = () => [line(1, 'Latte', 2, 6, 7), line(2, 'Sandwich', 1, 11, 10), line(3, 'San Sebastian', 1, 9, 9, 'unavailable'), line(4, 'Americano', 1, 5, 5)]
function withTotals(offer) { offer.total = offer.items.reduce((n, l) => n + (l.included ? l.lineAmount : 0), 0); offer.initialIncludedTotal = offer.items.reduce((n, l) => n + (l.included ? l.quantity * l.initialUnitPrice : 0), 0); offer.priceDifference = offer.total - offer.initialIncludedTotal; return offer }
async function fixture({ language = 'az', role = 5, globalRole = role, variant = 'mixed', initial = true, arrived = true, readError = 0, assigned = true, anonymous = false, badIdentity = false, photos = false, photoError = 0 } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const catalog = lines()
  if (variant !== 'mixed') for (const l of catalog) { l.availability = 'available'; l.currentName = l.name; l.currentUnitPrice = l.initialUnitPrice }
  if (variant === 'increase') catalog[0].currentUnitPrice += 2
  if (variant === 'decrease') catalog[0].currentUnitPrice -= 2.5
  if (variant === 'netzero') { catalog[0].currentUnitPrice += 1; catalog[1].currentUnitPrice -= 2 }
  if (variant === 'free') for (const l of catalog) l.currentUnitPrice = 0
  if (variant === 'empty') { for (const l of catalog) l.availability = 'unavailable'; catalog[2].availability = 'notOnSale'; catalog[2].currentName = null }
  for (const l of catalog) { l.included = l.availability === 'available'; if (l.availability === 'notOnSale') l.currentUnitPrice = null; l.lineAmount = l.included ? l.quantity * l.currentUnitPrice : null }
  const state = { user: '42', role, globalRole, assigned, anonymous, arrived, available: arrived, sourceRevision: 3, catalog, readError, badIdentity, corruptReceipt: '', stale: false, afterConsentChange: false, failCode: 0, failName: 'ProductOfferChanged', loss: null, holds: [], requests: [], errors: [], sockets: [], quoteReceipts: new Map(), consentReceipts: new Map(), offer: initial && arrived ? withTotals({ id: 11, revision: 1, selectionRevision: 3, createdAt: '2026-12-10T10:00:00Z', termsCurrent: true, items: structuredClone(catalog) }) : null, consent: null, quoteCount: 0, consentCount: 0 }
  const profile = () => ({ userId: state.user, name: state.user === '84' ? 'Fresh' : 'QA', surname: 'Arrival', roleId: state.globalRole, restaurantId: state.role === 5 ? null : 1, isActive: true, profiles: state.role === 5 ? [] : [1, 2].map(restaurantId => ({ restaurantId, restaurantName: 'Local restaurant ' + restaurantId, roleId: state.role, roleName: 'QA', isActive: true })), permissions: ['ManageReservations', 'RecordReservationArrival', 'ViewRestaurantInfo'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-arrival-' + state.user, sessionVersion: 1, exp: Date.parse('2026-12-11T12:00:00Z') / 1000 })).toString('base64url') + '.synthetic'
  const current = (customer = true) => { const offer = state.offer ? { ...structuredClone(state.offer), termsCurrent: !state.stale } : null; const consentCurrent = Boolean(state.available && offer?.termsCurrent && state.consent?.offerId === offer.id && state.consent?.offerRevision === offer.revision); return { reservationId: 208, restaurantId: state.badIdentity ? 99 : 1, selectionRevision: state.sourceRevision, arrivalConfirmed: state.arrived, available: state.available, canRequestQuote: customer && state.available, canConsent: customer && state.available && !consentCurrent && Boolean(offer?.termsCurrent && offer.items.some(l => l.included)), canConvertToOrder: false, unavailableReasonCode: !state.arrived ? 'ProductOfferArrivalRequired' : !state.available ? 'ProductOfferUnavailable' : null, offer, consent: structuredClone(state.consent), consentCurrent } }
  const makeConsent = (requestId, actor = 42) => ({ id: 30 + state.consentCount, requestId, offerId: state.offer.id, offerRevision: state.offer.revision, selectionRevision: state.offer.selectionRevision, acceptedAt: '2026-12-10T10:01:00Z', actorUserId: actor, total: state.offer.total, items: state.offer.items.filter(l => l.included).map(l => ({ itemId: l.itemId, name: l.currentName, quantity: l.quantity, note: l.note, unitPrice: l.currentUnitPrice, lineAmount: l.lineAmount })) })
  const receiptResponse = result => {
    const copy = structuredClone(result)
    if (state.corruptReceipt === 'missingOffer') { copy.context.offer = null; copy.context.consent = null; copy.context.consentCurrent = false; copy.context.canConsent = false }
    if (state.corruptReceipt === 'wrongActor' && copy.context.consent) copy.context.consent.actorUserId = 84
    return copy
  }
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (role !== 5) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { state.sockets.push(socket); socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }) })
  const ping = setInterval(() => { for (const socket of state.sockets) { try { socket.send('{"type":6}\x1e') } catch {} } }, 5000)
  const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  const error = (route, status, code = 'AccessDenied') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic local error' }) })
  const reservation = () => ({ id: 208, restaurantId: 1, tableId: 1, tableName: 'Table-1', tableSessionId: state.arrived ? 55 : null, restaurantName: 'Local restaurant', customerName: 'QA Arrival', reservedAt: '2026-12-10T09:00:00Z', noShowDeadlineAt: '2026-12-10T09:15:00Z', arrivedAt: state.arrived ? '2026-12-10T09:05:00Z' : null, seatedAt: state.arrived ? '2026-12-10T09:06:00Z' : null, peopleCount: 2, statusId: 1004, status: 'Confirmed', depositAmount: 10, timeZone: 'Asia/Baku' })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/qa-product.png') return route.fulfill({ body: fs.readFileSync('public/ecafe-icon.png'), contentType: 'image/png' })
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fake', connectionToken: 'fake', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 }); return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream' }) }
    const record = { path: p, query: url.searchParams.toString(), method: req.method(), body: req.postDataJSON(), user: state.user, role: req.headers()['x-active-role-id'], scope: req.headers()['x-active-restaurant-id'] }; state.requests.push(record)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return state.anonymous ? error(route, 401, 'SessionInvalid') : json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) return json(route, { language: record.body?.language || language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'mock', fallbackLanguage: 'az', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(record.role) || role, restaurantId: Number(record.scope) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p === '/api/v1/public/restaurants/1/menu') return photoError ? error(route, photoError) : json(route, photos ? [{ id: 1, name: 'Catalog metadata only', items: [{ id: 1, name: 'Not accepted catalog name', basePrice: 999, fileUrl: '/qa-product.png' }] }] : [])
    if (p.includes('/order-conversion')) return error(route, 404, 'NotFound')
    if (p.endsWith('/arrival-offer') || p.includes('/arrival-offer/')) {
      const customer = !p.includes('/restaurants/'), old = current(customer), held = state.holds.find(h => !h.used && h.match(record))
      if (held) { held.used = true; held.started.resolve(); await held.release.promise }
      if (p.includes('/service/') && (!state.assigned || record.role !== '4')) return error(route, 403)
      if (record.user !== '42' || record.scope && record.scope !== '1') return error(route, 403)
      if (p.endsWith('/arrival-offer')) return state.readError ? error(route, state.readError) : json(route, old)
      if (p.includes('/requests/')) { const quote = p.includes('/quotes/'), found = (quote ? state.quoteReceipts : state.consentReceipts).get(p.split('/').at(-1)); return found ? json(route, receiptResponse({ ...found.result, context: current(customer) })) : error(route, 404, 'ProductOfferRequestNotFound') }
      if (p.endsWith('/history')) { const page = Number(url.searchParams.get('pageIndex')); const c = state.consent || makeConsent('99f570e0-2fae-4cc2-8a13-975dc3851e17'); return json(route, { items: [{ consent: { ...c, id: page === 1 ? c.id : 9 }, isCurrent: page === 1 && current(customer).consentCurrent }], totalCount: 21, totalPages: 2, pageIndex: page, hasPreviousPage: page > 1, hasNextPage: page < 2 }) }
      if (!customer || state.role !== 5) return error(route, 403)
      const kind = p.endsWith('/quotes') ? 'quote' : 'consent', b = record.body, receipts = kind === 'quote' ? state.quoteReceipts : state.consentReceipts, key = JSON.stringify(b), found = receipts.get(b.requestId)
      if (found) return found.key === key ? json(route, { ...found.result, context: current() }) : error(route, 409, 'ProductOfferRequestConflict')
      if (state.failCode) return error(route, state.failCode, state.failName)
      if (state.loss === kind + '-before') return route.abort('failed')
      if (!state.arrived) return error(route, 409, 'ProductOfferArrivalRequired')
      if (kind === 'quote') {
        if (b.expectedSelectionRevision !== state.sourceRevision || b.expectedOfferRevision !== (state.offer?.revision || 0)) return error(route, 409, 'ProductOfferChanged')
        const items = state.catalog.map(l => ({ ...structuredClone(l), excludedByCustomer: b.excludedItemIds.includes(l.itemId), included: l.availability === 'available' && !b.excludedItemIds.includes(l.itemId), lineAmount: l.availability === 'available' && !b.excludedItemIds.includes(l.itemId) ? l.quantity * l.currentUnitPrice : null }))
        state.offer = withTotals({ id: (state.offer?.id || 10) + 1, revision: (state.offer?.revision || 0) + 1, selectionRevision: state.sourceRevision, createdAt: '2026-12-10T10:02:00Z', termsCurrent: true, items }); state.stale = false; state.quoteCount++
        const result = { requestId: b.requestId, appliedOfferId: state.offer.id, appliedOfferRevision: state.offer.revision, context: current() }; receipts.set(b.requestId, { key, result }); return state.loss === kind + '-after' ? route.abort('failed') : json(route, receiptResponse(result))
      }
      if (!b.accepted || !state.offer || b.offerId !== state.offer.id || b.expectedOfferRevision !== state.offer.revision || state.stale || state.offer.selectionRevision !== state.sourceRevision) return error(route, 409, 'ProductOfferChanged')
      if (current().consentCurrent) return error(route, 409, '5154')
      if (!state.offer.items.some(l => l.included)) return error(route, 409, 'ProductOfferEmpty')
      state.consentCount++; state.consent = makeConsent(b.requestId, Number(record.user))
      if (state.afterConsentChange) state.stale = true
      const result = { requestId: b.requestId, consent: structuredClone(state.consent), context: current() }; receipts.set(b.requestId, { key, result }); return state.loss === kind + '-after' ? route.abort('failed') : json(route, receiptResponse(result))
    }
    if (p.endsWith('/preselection')) return json(route, { reservationId: 208, restaurantId: 1, revision: 3, active: true, mode: state.arrived ? 'readOnly' : 'reduceOnly', readOnlyReasonCode: null, maxNoteLength: 500, storageSupported: true, canCreateSelection: false, canConvertToOrder: false, items: state.catalog.map(l => ({ itemId: l.itemId, name: l.name, quantity: l.quantity, note: l.note, initialUnitPrice: l.initialUnitPrice, excluded: l.availability === 'notOnSale', lineAmount: l.availability === 'notOnSale' ? null : l.quantity * l.initialUnitPrice })), calculableTotal: state.catalog.reduce((n, l) => n + (l.availability === 'notOnSale' ? 0 : l.quantity * l.initialUnitPrice), 0), updatedAt: '2026-12-10T09:00:00Z' })
    if (p === '/api/v1/public/reservations/208' || p === '/api/v1/restaurants/1/reservations/208') return json(route, reservation())
    if (p.endsWith('/reservations/service')) return json(route, { items: [reservation()], totalCount: 1, pageIndex: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/late-arrival')) return json(route, { canRequest: false, arrivalChoices: [], offer: null, timeZone: 'Asia/Baku' })
    if (p.endsWith('/history')) return json(route, { items: [] })
    return json(route, null)
  })
  const prepare = async page => { page.setDefaultTimeout(10000); await page.clock.setFixedTime(new Date('2026-12-10T10:00:00Z')); page.on('pageerror', e => state.errors.push(e.message)) }
  const url = role === 5 ? '/confirmation?reservationId=208' : role === 4 ? '/waiter?view=arrivals&waitingOnly=true&reservationId=208' : '/admin/reservations/208?restaurantId=1'
  const page = await context.newPage(); await prepare(page); await page.goto(origin + url)
  return { state, page, context, current, makeConsent, t: k => catalogs[language]['ui.arrivalOffer.' + k], hold(match) { const h = { match, started: defer(), release: defer(), used: false }; state.holds.push(h); return h }, async go(url) { await page.evaluate(url => { history.pushState({}, '', url); dispatchEvent(new PopStateEvent('popstate')) }, url) }, async secondPage() { const page = await context.newPage(); await prepare(page); await page.goto(origin + url); return page }, async close() { for (const h of state.holds) h.release.resolve(); clearInterval(ping); await context.close(); check(state.errors, []); check(state.requests.filter(r => !['GET', 'HEAD'].includes(r.method) && !/arrival-offer\/(quotes|consents)$|user\/(login|refresh|logout)|localization/.test(r.path)), [], 'No A/order/payment/stock mutation') } }
}
const panel = page => page.locator('.arrival-offer')
const posts = (f, kind) => f.state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/arrival-offer/' + (kind === 'quote' ? 'quotes' : 'consents')))
const checkbox = page => panel(page).locator('.arrival-consent input')
async function loaded(f, page = f.page) { try { await panel(page).getByRole('heading', { name: f.t('title'), exact: true }).waitFor() } catch (e) { console.log(JSON.stringify({ errors: f.state.errors, requests: f.state.requests, body: (await page.locator('body').innerText()).slice(0, 3000) })); throw e } }
async function confirm(f, page = f.page) { await checkbox(page).check(); await panel(page).locator('.arrival-actions button').filter({ hasText: f.t('confirm').split('{{amount}}')[0] }).first().click() }
async function capture(f, name) { await f.page.evaluate(() => scrollTo(0, 0)); await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++; check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); check(await panel(f.page).evaluate(e => e.scrollWidth <= e.clientWidth + 1), true); check(await panel(f.page).evaluate(element => [...element.querySelectorAll('.arrival-table-head')].every(header => getComputedStyle(header).display === 'none' || [...header.children].every(cell => {
  const range = document.createRange(); range.selectNodeContents(cell)
  const bounds = cell.getBoundingClientRect()
  return [...range.getClientRects()].every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1)
}))), true, 'Translated table headers stay inside their columns') }
try {
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language, photos: true }); await loaded(f); check(await checkbox(f.page).isChecked(), false); check(await panel(f.page).locator('.arrival-lines .arrival-line').count(), 4); check(await panel(f.page).locator('textarea,img:not([data-product-photo]),script').count(), 0); check(await f.page.evaluate(() => Boolean(window.hacked)), false)
    await panel(f.page).locator('img[data-product-photo]').waitFor(); check(f.state.requests.filter(r => r.path.endsWith('/public/restaurants/1/menu')).length, 1, 'One photo batch shared across customer A/B/C'); check(await panel(f.page).getByText('Not accepted catalog name', { exact: true }).count(), 0)
    check(await f.page.locator('.customer-selection-archive').getAttribute('open'), null, 'Original selection is secondary after arrival')
    check(await panel(f.page).locator('.arrival-meta,.arrival-tabs').count(), 0, 'Technical metadata and duplicate views are not primary customer content')
    check(await panel(f.page).getByRole('button', { name: f.t('recheck'), exact: true }).count(), 0, 'Current offer has no duplicate quote regeneration command')
    await checkbox(f.page).check(); await panel(f.page).getByRole('button', { name: f.t('refresh'), exact: true }).click(); await f.page.waitForFunction(() => document.querySelector('.arrival-consent input')?.checked === false); check(posts(f, 'quote').length, 0, 'Normal refresh is GET only')
    check((await panel(f.page).locator('.arrival-summary .arrival-total strong').innerText()).includes('29.00'), true)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `offer-${language}-${width}-${theme}`) }
    const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/consents')); await checkbox(f.page).check(); await panel(f.page).getByRole('button', { name: f.t('confirm').replace('{{amount}}', '29.00 AZN'), exact: true }).evaluate(e => { e.click(); e.click() }); await held.started.promise; check(posts(f, 'consent').length, 1); check(await panel(f.page).locator('.arrival-accepted').count(), 0); held.release.resolve(); await panel(f.page).locator('.arrival-accepted').waitFor(); check(f.state.consentCount, 1); check(f.state.consent.items.map(l => l.itemId), [1, 2, 4]); check(f.state.consent.total, 29)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `accepted-${language}-${width}-${theme}`) }
    await f.page.reload(); await loaded(f); check(await checkbox(f.page).count(), 0); check(posts(f, 'consent').length, 1)
    await panel(f.page).locator('summary').filter({ hasText: f.t('history') }).click(); await panel(f.page).locator('.arrival-history-record').waitFor(); await panel(f.page).getByRole('button', { name: '2', exact: true }).click(); await f.page.waitForFunction(() => document.querySelector('.arrival-history-record .ui-badge')?.textContent.includes('·')); check(f.state.requests.some(r => r.query.includes('pageIndex=2')), true); await f.close()
  }
  for (const [variant, total] of [['same', 37], ['increase', 41], ['decrease', 32], ['free', 0], ['netzero', 37]]) {
    const f = await fixture({ variant }); await loaded(f); check(await checkbox(f.page).isChecked(), false); check((await panel(f.page).locator('.arrival-summary .arrival-total strong').innerText()).includes(total.toFixed(2)), true)
    if (variant === 'netzero') check(await panel(f.page).getByText(f.t('samePrice'), { exact: true }).count(), 0)
    await confirm(f); await panel(f.page).locator('.arrival-accepted').waitFor(); check(f.state.consent.total, total); await capture(f, variant + '-desktop'); await f.close()
  }
  {
    const f = await fixture({ variant: 'empty' }); await loaded(f); check(await checkbox(f.page).count(), 0); check(posts(f, 'consent').length, 0); check(await panel(f.page).getByText(f.t('removed'), { exact: true }).count(), 1); check(await panel(f.page).getByText(f.t('unavailable'), { exact: true }).count(), 3); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const arrived of [false, true]) {
    const f = await fixture({ language, arrived, variant: arrived ? 'empty' : 'same' }); await loaded(f)
    check(posts(f, 'quote').length + posts(f, 'consent').length, 0)
    check(await f.page.locator('.customer-selection-archive').getAttribute('open') !== null, !arrived)
    if (arrived) check(await panel(f.page).locator('.arrival-heading .ui-badge').innerText(), catalogs[language]['ui.customerPreselection.status.empty'])
    else check(await f.page.locator('.reservation-selection h2').isVisible(), true)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `${arrived ? 'empty' : 'before-arrival'}-${language}-${width}-${theme}`) }
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await checkbox(f.page).check();
    const row = panel(f.page).locator('[data-item-id="1"]'); await row.locator('[data-remove-product]').click(); check(posts(f, 'quote').length, 0); await f.page.waitForFunction(() => document.activeElement?.hasAttribute('data-confirm-remove')); check(await row.locator('[data-confirm-remove]').evaluate(e => e === document.activeElement), true); await f.page.keyboard.press('Escape'); check(await row.locator('[data-remove-product]').evaluate(e => e === document.activeElement), true); check(posts(f, 'quote').length, 0)
    await row.locator('[data-remove-product]').click(); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/quotes')); await row.getByRole('button', { name: catalogs.az['ui.customerPreselection.removeConfirm'], exact: true }).click(); await held.started.promise; check(await checkbox(f.page).count(), 0); held.release.resolve(); await f.page.waitForFunction(() => document.querySelector('.arrival-summary .arrival-total strong')?.textContent.includes('15.00')); check(await checkbox(f.page).isChecked(), false); check(posts(f, 'quote')[0].body.excludedItemIds, [1]); check(posts(f, 'consent').length, 0); await panel(f.page).locator('.customer-removal-notice').waitFor()
    for (const id of [2, 4]) { const row = panel(f.page).locator(`[data-item-id="${id}"]`); await row.locator('[data-remove-product]').click(); await row.getByRole('button', { name: catalogs.az['ui.customerPreselection.removeConfirm'], exact: true }).click(); await f.page.waitForFunction(id => !document.querySelector(`[data-remove-product="${id}"]`), id) }
    await panel(f.page).getByRole('heading', { name: f.t('empty'), exact: true }).waitFor(); check(await checkbox(f.page).count(), 0); check(posts(f, 'quote').at(-1).body.excludedItemIds, [1, 2, 4]); check(f.state.catalog[0].quantity, 2); check(await panel(f.page).locator('.arrival-heading .ui-badge').innerText(), catalogs.az['ui.customerPreselection.status.empty']); check(await panel(f.page).getByText(catalogs.az['ui.customerPreselection.status.awaiting'], { exact: true }).count(), 0); await capture(f, 'empty-after-removal'); await f.close()
  }
  for (const change of ['price', 'quantity', 'availability', 'name']) {
    const f = await fixture(); await loaded(f); f.state.stale = true
    if (change === 'price') f.state.catalog[0].currentUnitPrice = 8
    if (change === 'quantity') { f.state.sourceRevision = 4; f.state.catalog[0].quantity = 1 }
    if (change === 'availability') f.state.catalog[3].availability = 'unavailable'
    if (change === 'name') f.state.catalog[0].currentName = 'Latte updated'
    await confirm(f); await panel(f.page).getByText(f.t('stale'), { exact: true }).first().waitFor(); check(posts(f, 'quote').length, 0); check((await panel(f.page).locator('.arrival-summary .arrival-total strong').innerText()).includes('29.00'), true)
    await panel(f.page).getByRole('button', { name: f.t('recheck'), exact: true }).click(); await panel(f.page).getByRole('button', { name: f.t('useUpdated'), exact: true }).waitFor(); if (change === 'price') { await capture(f, 'stale-desktop'); await f.page.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'stale-mobile') }
    await panel(f.page).getByRole('button', { name: f.t('useUpdated'), exact: true }).click(); check(await checkbox(f.page).isChecked(), false); await confirm(f); await panel(f.page).locator('.arrival-accepted').waitFor(); check(f.state.consentCount, 1); if (change === 'name') check(f.state.consent.items[0].name, 'Latte updated'); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.afterConsentChange = true; await confirm(f); await panel(f.page).locator('summary').filter({ hasText: f.t('historical') }).waitFor(); check(await panel(f.page).locator('.arrival-accepted').isVisible(), false); await panel(f.page).locator('summary').filter({ hasText: f.t('historical') }).click(); await panel(f.page).locator('.arrival-accepted').waitFor(); check(await panel(f.page).getByText(f.t('historical'), { exact: true }).count(), 2); check(await checkbox(f.page).count(), 0); check(f.state.consentCount, 1); await capture(f, 'historical-not-current'); await f.close()
  }
  for (const kind of ['quote', 'consent']) for (const loss of ['before', 'after']) {
    const f = await fixture({ initial: kind !== 'quote' }); await loaded(f); f.state.loss = kind + '-' + loss
    if (kind === 'quote') await panel(f.page).getByRole('button', { name: f.t('recheck'), exact: true }).click(); else await confirm(f)
    await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); const body = posts(f, kind)[0].body; check(posts(f, kind).length, 1); await f.page.reload(); await loaded(f)
    if (loss === 'before') { await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).waitFor(); f.state.loss = null; await panel(f.page).getByRole('button', { name: f.t('retry'), exact: true }).click() }
    if (kind === 'consent') await panel(f.page).locator('.arrival-accepted').waitFor(); else await checkbox(f.page).waitFor()
    check(posts(f, kind).length, loss === 'before' ? 2 : 1); check(posts(f, kind).at(-1).body, body); check(kind === 'quote' ? f.state.quoteCount : f.state.consentCount, 1); await f.close()
  }
  for (const role of [2, 3, 4]) {
    const f = await fixture({ role, globalRole: role === 3 ? 2 : role }); await loaded(f); check(await checkbox(f.page).count(), 0); check(await panel(f.page).locator('.arrival-remove').count(), 0); check(posts(f, 'quote').length + posts(f, 'consent').length, 0)
    if (role === 4) { check(f.state.requests.some(r => r.path.includes('/service/reservations/208/arrival-offer')), true); check(f.state.requests.some(r => r.path.endsWith('/preselection')), false); check(await panel(f.page).getByRole('button', { name: f.t('history'), exact: true }).count(), 0) }
    await f.page.setViewportSize({ width: 390, height: 1000 }); await capture(f, `readonly-role-${role}`); await f.close()
  }
  {
    const f = await fixture({ role: 4, assigned: false }); await f.page.waitForTimeout(500); check(await panel(f.page).count(), 0); check(f.state.requests.some(r => r.path.includes('/service/reservations/208/arrival-offer')), true); await f.close()
  }
  {
    const f = await fixture({ arrived: false }); await loaded(f); await panel(f.page).getByText(f.t('notArrived'), { exact: true }).waitFor(); check(posts(f, 'quote').length + posts(f, 'consent').length, 0); check(await checkbox(f.page).count(), 0); check(f.state.requests.some(r => r.path.endsWith('/consents/history')), false); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const second = await f.secondPage(); await loaded(f, second); await checkbox(second).check(); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/consents')); await confirm(f); await held.started.promise; await panel(second).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(posts(f, 'consent').length, 1); held.release.resolve(); await panel(f.page).locator('.arrival-accepted').waitFor(); await panel(second).locator('.arrival-accepted').waitFor(); check(f.state.consentCount, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); f.state.consent = f.makeConsent('99f570e0-2fae-4cc2-8a13-975dc3851e17'); await confirm(f); await panel(f.page).locator('.arrival-accepted').waitFor(); check(f.state.consentCount, 0); check(f.state.consentReceipts.size, 0); check(posts(f, 'consent').length, 1); await f.close()
  }
  for (const readError of [401, 403, 404, 503]) {
    const f = await fixture({ readError }); await f.page.locator('.customer-reservation-context').getByText('Rezervasiya #208', { exact: true }).waitFor()
    if (readError === 404) { await f.page.waitForTimeout(250); check(await panel(f.page).count(), 0) }
    else await f.page.getByText(f.t([401, 403].includes(readError) ? 'denied' : 'loadFailed'), { exact: true }).waitFor()
    check(posts(f, 'quote').length + posts(f, 'consent').length, 0)
    if (readError === 503) { f.state.readError = 0; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await loaded(f); check(await checkbox(f.page).isChecked(), false) }
    await f.close()
  }
  {
    const f = await fixture({ badIdentity: true }); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); check(await checkbox(f.page).count(), 0); check(posts(f, 'consent').length, 0); await f.close()
  }
  for (const kind of ['quote', 'consent']) {
    const f = await fixture({ initial: kind !== 'quote' }); await loaded(f)
    f.state.corruptReceipt = kind === 'quote' ? 'missingOffer' : 'wrongActor'
    if (kind === 'quote') await panel(f.page).getByRole('button', { name: f.t('recheck'), exact: true }).click()
    else await confirm(f)
    await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    check(await panel(f.page).locator('.arrival-accepted').count(), 0, 'Malformed immediate receipt cannot display applied success')
    await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).click()
    await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    check(await panel(f.page).locator('.arrival-accepted').count(), 0, 'Malformed lookup cannot release the unresolved intent')
    check(posts(f, kind).length, 1)
    f.state.corruptReceipt = ''
    await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).click()
    if (kind === 'consent') await panel(f.page).locator('.arrival-accepted').waitFor()
    else await checkbox(f.page).waitFor()
    check(posts(f, kind).length, 1, 'Recovery only reads the same operation')
    check(await checkbox(f.page).count() ? await checkbox(f.page).isChecked() : false, false)
    await f.close()
  }
  for (const status of [401, 403, 503]) {
    const f = await fixture(); await loaded(f); f.state.failCode = status; f.state.failName = status === 503 ? 'ServiceUnavailable' : 'SessionInvalid'; await confirm(f)
    if (status === 503) { await panel(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(await f.page.locator('.user-pill strong').innerText(), 'QA Arrival') }
    else await f.page.getByText(f.t('denied'), { exact: true }).waitFor()
    check(posts(f, 'consent').length, 1); check(f.state.consentCount, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await checkbox(f.page).check(); await f.page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Unavailable', 'SecurityError') } }); await panel(f.page).getByRole('button', { name: f.t('confirm').replace('{{amount}}', '29.00 AZN'), exact: true }).click(); await panel(f.page).getByText(f.t('storageUnavailable'), { exact: true }).waitFor(); check(posts(f, 'consent').length, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const held = f.hold(r => r.method === 'POST' && r.path.endsWith('/consents')); await confirm(f); await held.started.promise
    await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '84'; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Arrival', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(150); check(await panel(f.page).count(), 0); check(await f.page.locator('.user-pill strong').innerText(), 'Fresh Arrival'); await f.close()
  }
  {
    const f = await fixture({ role: 3 }); await loaded(f); const held = f.hold(r => r.method === 'GET' && r.path.endsWith('/arrival-offer')); await f.go('/admin'); await f.go('/admin/reservations/208?restaurantId=1'); await held.started.promise
    await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').first().click(); f.state.offer.revision = 2; f.state.offer.id = 12; await f.go('/admin/reservations/208?restaurantId=1'); await loaded(f); held.release.resolve(); await f.page.waitForTimeout(150); check((await panel(f.page).locator('.arrival-meta').first().innerText()).includes('#12/v2'), true); check(posts(f, 'quote').length + posts(f, 'consent').length, 0); await f.close()
  }
  for (const role of [1, 6]) { const f = await fixture({ role }); await f.page.waitForTimeout(300); check(f.state.requests.some(r => r.path.includes('/arrival-offer')), false); await f.close() }
  {
    const f = await fixture({ anonymous: true }); await f.page.waitForURL('**/login**'); check(f.state.requests.some(r => r.path.includes('/arrival-offer')), false); check(await panel(f.page).count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await checkbox(f.page).focus(); await f.page.keyboard.press('Space'); check(await checkbox(f.page).isChecked(), true); await f.page.keyboard.press('Space'); check(await checkbox(f.page).isChecked(), false); check(posts(f, 'consent').length, 0); await f.close()
  }
  console.log(`PASS ${checks} arrival-offer browser checks; ${screenshots} screenshots; synthetic HTTP/WS only`)
} finally { await browser.close() }
