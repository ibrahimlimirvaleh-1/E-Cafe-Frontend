import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const api = new URL(process.env.ECAFE_D_API_URL || 'http://invalid'), run = process.env.ECAFE_D_RUN_ID
assert.equal(api.protocol, 'http:'); assert.ok(['127.0.0.1', '[::1]'].includes(api.hostname)); assert.equal(api.pathname, '/')
assert.match(run || '', /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)
async function http(actor, route, method = 'GET', body, extra = {}, expected = 200) {
  const response = await fetch(new URL(route, api), { method, headers: { 'X-Ecafe-D-Run': run, 'X-Ecafe-D-Actor': actor, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...extra }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const text = await response.text()
  assert.equal(response.status, expected, `${method} ${route}: ${response.status} ${text.slice(0, 500)}`)
  return text ? JSON.parse(text).data ?? JSON.parse(text) : null
}
const fixture = await http('customer', '/__ecafe_d__/fixture')
assert.equal(fixture.runId, run); assert.equal(fixture.isolated, true)
assert.match(fixture.databaseName, /^ecafe_stock_test_[a-f0-9-]{32,36}$/i)
assert.ok(fixture.restaurantId > 0 && fixture.tableId > 0 && fixture.itemIds.length > 0)
const rid = fixture.restaurantId, itemId = fixture.itemIds[0], dist = path.resolve('dist'), shots = path.join(dist, 'preselection-real-e2e')
assert.ok(fs.existsSync(path.join(dist, 'index.html'))); fs.mkdirSync(shots, { recursive: true })
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59991', catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/az.json'))
const tr = (section, key) => catalog['ui.' + section + '.' + key], requests = [], errors = [], contexts = []
async function screen(actor, url) {
  const a = fixture.actors[actor], role = a.roleId
  assert.ok(a.userId > 0 && a.sessionId && a.sessionVersion > 0)
  const profile = { userId: String(a.userId), name: 'Local', surname: actor, roleId: role, restaurantId: role === 5 ? null : rid, isActive: true,
    profiles: role === 5 ? [] : [{ restaurantId: rid, restaurantName: 'Local E2E', roleId: role, isActive: true }],
    permissions: ['ManageOrders', 'RecordReservationArrival', 'ManageReservations', 'EditRestaurantInfo', 'ViewRestaurantInfo', 'ManagePayments'] }
  const token = 'test.' + Buffer.from(JSON.stringify({ ...profile, roleId: String(role), restaurantRoles: profile.profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: a.sessionId, sessionVersion: a.sessionVersion, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.local-fixture'
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' }); contexts.push(context)
  await context.addInitScript(({ role, user, rid }) => { localStorage.setItem('ecafe.language', 'az'); if (role !== 5) localStorage.setItem('ecafe.activeProfile.' + user, rid + ':' + role) }, { role, user: a.userId, rid })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname
    if (u.origin !== origin) return route.abort('blockedbyclient')
    const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'local', connectionToken: 'local', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/')) {
      const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
      if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
      return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' })
    }
    // Only shell authentication/localization/notification bootstrap is synthetic.
    if (/\/user\/(refresh|login)$/.test(p)) return json({ accessToken: token })
    if (p.endsWith('/profile')) return json(profile)
    if (p.includes('/localization/preference')) return json({ language: 'az' })
    if (p.includes('/localization/dictionaries/')) return json({ language: 'az', version: 'local', messages: {} })
    if (p.endsWith('/announcements/pending')) return json({ roleId: role, restaurantId: role === 5 ? null : rid, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json({ items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json({ count: 0 })
    const response = await fetch(new URL(p + u.search, api), { method: req.method(), headers: { 'X-Ecafe-D-Run': run, 'X-Ecafe-D-Actor': actor, 'Content-Type': 'application/json', ...(req.headers()['idempotency-key'] ? { 'Idempotency-Key': req.headers()['idempotency-key'] } : {}) }, ...(req.postData() ? { body: req.postData() } : {}) })
    const body = await response.text(); requests.push({ actor, path: p, method: req.method(), status: response.status })
    if (/arrival-offer|order-conversion/.test(p)) fs.writeFileSync(path.join(shots, `${requests.length}-${req.method()}-${p.replace(/[^a-z0-9-]/gi, '_')}.json`), body)
    await route.fulfill({ status: response.status, body, contentType: response.headers.get('content-type') || 'application/json' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + url)
  return page
}
async function shot(page, name) { await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) }
let customer, waiter
try {
  const setting = await http('manager', `/api/v1/restaurants/${rid}/reservation-preselection`)
  assert.equal(setting.enabled, false); assert.equal(setting.ready, true)
  await http('manager', `/api/v1/restaurants/${rid}/reservation-preselection`, 'PUT', { enabled: true, expectedVersion: setting.version })
  const params = new URLSearchParams({ tableId: String(fixture.tableId), peopleCount: String(fixture.peopleCount), reservedAt: fixture.reservedAt })
  customer = await screen('customer', `/restaurants/${rid}/menu?${params}`)
  const choice = customer.locator(`[data-product-id="${itemId}"]`)
  await choice.getByRole('button', { name: tr('reservationCreate', 'add'), exact: true }).click()
  await choice.getByRole('button', { name: catalog['ui.reservationSelection.quantityIncrease'].replace('{{name}}', await choice.locator('h3').innerText()), exact: true }).click()
  await choice.locator('textarea').fill('Local E2E <script>plain text</script>')
  await shot(customer, 'initial-draft')
  await customer.getByRole('button', { name: tr('reservationCreate', 'review'), exact: true }).click()
  const limited = customer.locator('.selection-limited-consent input'); if (await limited.count()) await limited.check()
  await customer.getByRole('button', { name: tr('reservationCreate', 'save'), exact: true }).click()
  await customer.waitForURL('**/confirmation?reservationId=*')
  const reservationId = Number(new URL(customer.url()).searchParams.get('reservationId')); assert.ok(reservationId > 0)
  const saved = await http('customer', `/api/v1/reservations/${reservationId}/preselection`)
  assert.equal(saved.items[0].quantity, 2); assert.equal(saved.items[0].note, 'Local E2E <script>plain text</script>')
  await customer.locator('.reservation-selection').waitFor(); await shot(customer, 'atomic-saved')
  await http('waiter', `/api/v1/restaurants/${rid}/reservations/${reservationId}/arrival`, 'POST')
  await http('waiter', `/api/v1/restaurants/${rid}/reservations/${reservationId}/check-in`, 'POST')
  await customer.reload()
  const offer = customer.locator('.arrival-offer')
  await offer.getByRole('heading', { name: tr('arrivalOffer', 'title'), exact: true }).waitFor()
  await offer.getByRole('button', { name: tr('arrivalOffer', 'recheck'), exact: true }).click()
  const useUpdated = offer.getByRole('button', { name: tr('arrivalOffer', 'useUpdated'), exact: true })
  if (await useUpdated.isVisible()) await useUpdated.click()
  await offer.locator('input[type="checkbox"]').check()
  await offer.locator('.arrival-actions button').filter({ hasText: tr('arrivalOffer', 'confirm').split('{{amount}}')[0] }).first().click()
  await offer.locator('.arrival-accepted').waitFor(); await shot(customer, 'customer-consent')
  const conversion = await http('waiter', `/api/v1/restaurants/${rid}/service/reservations/${reservationId}/order-conversion`)
  const sid = conversion.tableSessionId; assert.ok(sid > 0); assert.equal(conversion.canConvert, true)
  waiter = await screen('waiter', `/waiter/restaurants/${rid}/sessions/${sid}/orders`)
  const panel = waiter.locator('.order-conversion')
  await panel.getByRole('button', { name: tr('orderConversion', 'convert'), exact: true }).click()
  await panel.getByRole('button', { name: tr('orderConversion', 'confirm'), exact: true }).click()
  await panel.locator('[data-result-heading]').waitFor(); await shot(waiter, 'converted-unsent')
  const current = await http('waiter', `/api/v1/restaurants/${rid}/service/reservations/${reservationId}/order-conversion`)
  const orderId = current.conversion.order.id; assert.equal(current.conversion.order.sentToKitchenAt, null)
  const sendResponse = waiter.waitForResponse(r => r.url().endsWith('/send-to-kitchen') && r.request().method() === 'POST')
  await panel.getByRole('button', { name: catalog['ui.pages.staff.waiter_session_orders_page.metbexe_gonder_784c49'], exact: true }).click()
  assert.equal((await sendResponse).status(), 200)
  // Peripheral existing operations still use real HTTP + services + DB, not mocked counters.
  for (const action of ['accept', 'start', 'ready']) await http('kitchen', `/api/v1/restaurants/${rid}/kitchen/orders/${orderId}/${action}`, 'POST')
  await http('waiter', `/api/v1/restaurants/${rid}/table-sessions/${sid}/orders/${orderId}/serve`, 'POST')
  const before = await http('customer', `/api/v1/table-sessions/${sid}/bill`); assert.ok(before.remainingAmount > 0)
  const checkout = await http('customer', `/api/v1/table-sessions/${sid}/bill/checkout`, 'POST', undefined, { 'Idempotency-Key': crypto.randomUUID() })
  assert.equal(checkout.isTest, true)
  assert.ok(Number.isSafeInteger(checkout.id) && checkout.id > 0)
  await http('customer', `/api/v1/table-sessions/${sid}/bill/payments/${checkout.id}/test-outcome`, 'POST', { outcome: 'Succeeded' })
  const paid = await http('customer', `/api/v1/table-sessions/${sid}/bill`); assert.equal(paid.remainingAmount, 0)
  await http('waiter', `/api/v1/restaurants/${rid}/reservations/${reservationId}/complete-service`, 'POST')
  assert.deepEqual(errors, [])
  assert.equal(requests.filter(r => r.method === 'POST' && r.path === `/api/v1/restaurants/${rid}/reservations`).length, 1)
  fs.writeFileSync(path.join(shots, 'proof.json'), JSON.stringify({ runId: run, isolated: true, reservationId, tableSessionId: sid, orderId, requests, synthetic: ['auth/profile/localization/notifications shell'], realBusiness: true }, null, 2))
  console.log('PASS real frontend/backend/isolated-PostgreSQL D flow; reservation=' + reservationId + '; order=' + orderId)
} catch (error) {
  for (const [name, page] of [['customer', customer], ['waiter', waiter]]) if (page) { await page.screenshot({ path: path.join(shots, 'failure-' + name + '.png'), fullPage: true }); console.error(name + ': ' + (await page.locator('body').innerText()).slice(0, 5000)) }
  console.error(JSON.stringify({ requests, errors })); throw error
} finally { for (const context of contexts) await context.close(); await browser.close() }
