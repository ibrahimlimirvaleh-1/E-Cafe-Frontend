import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
const origin = 'http://127.0.0.1:59986'
const dist = path.resolve('dist')
const output = path.resolve(process.env.WAITER_PREPARATION_PROOF || 'node_modules/.tmp/waiter-preparation-proof')
const root = '/api/v1/restaurants/1/table-sessions'
const go = session => `${origin}/waiter/restaurants/1/sessions/${session}/orders`
const time = '2026-12-30T10:00:00Z'
let checks = 0
const screenshots = []
const check = (value, label) => { assert.ok(value, label); checks++ }
const equal = (value, expected, label) => { assert.deepEqual(value, expected, label); checks++ }
const paging = items => ({ items, pageIndex: 1, totalPages: 1, totalCount: items.length, hasNextPage: false, hasPreviousPage: false })
const deferred = () => { let resolve; const promise = new Promise(settle => { resolve = settle }); return { promise, resolve } }
fs.mkdirSync(output, { recursive: true })

function session(id) {
  return { id, restaurantId: 1, tableId: id, tableNo: id, tableName: `Masa-${id}`, tableCapacity: 4,
    statusId: 1001, reservationId: null, peopleCount: 2, openedAt: time, timeZone: 'Asia/Baku' }
}

function initial(id, own, eligible, statusId = 2001, sourceId = 2) {
  return { id, restaurantId: 1, tableId: 11, tableSessionId: 11, waiterUserId: 42, sourceId, statusId,
    openedAt: time, sentToKitchenAt: statusId === 2003 ? time : null, servedAt: null, subtotal: 5,
    ...(own === undefined ? {} : { usesWaiterPreparation: own, canMarkReadyByWaiter: eligible }),
    canMarkServed: false, canCancel: statusId === 2001, items: [{ id, itemId: 1, name: 'Tea', quantity: 1, unitPrice: 5, lineTotal: 5 }] }
}

async function setup({ width = 390, language = 'az', theme = 'light' } = {}) {
  const fixture = panoramaFixture(4, language)
  const state = { requests: [], errors: [], failRead: null, hold: null, orders: [
    initial(601, true, true),
    initial(602, true, true, 2009, 1),
    initial(603, true, false),
    initial(604),
    initial(605, false, false, 2003),
    initial(606, true, true),
    initial(607, true, true),
    initial(608, true, true),
    initial(609, true, true),
    initial(610, true, true),
  ] }
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width <= 390, colorScheme: theme })
  await context.addInitScript(({ language, theme }) => {
    localStorage.setItem('ecafe.language', language)
    localStorage.setItem('ecafe.theme', theme)
    localStorage.setItem('ecafe.activeProfile.42', '1:4')
  }, { language, theme })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', error => state.errors.push(error.message))
  await page.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => {
    if (String(message).includes('"protocol"')) socket.send('{}\x1e')
  }))
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method()
    if (url.origin !== origin) return route.abort()
    const pathname = url.pathname
    if (pathname.startsWith('/api/')) state.requests.push({ method, pathname, body: request.postData() })
    const json = data => route.fulfill({ json: { data } })
    const fail = (status, code) => route.fulfill({ status, json: { code, message: 'Fixture ' + code } })
    if (pathname === '/hubs/user-events/negotiate') return route.fulfill({ json: {
      negotiateVersion: 1, connectionId: 'waiter-prep', connectionToken: 'waiter-prep', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }],
    } })
    if (pathname === root + '/mine') return json(paging([session(11), session(12)]))
    if ([root + '/mine/11', root + '/mine/12'].includes(pathname)) return json(session(Number(pathname.split('/').at(-1))))
    if (pathname === root + '/mine/ready-orders') return json(paging([]))
    if (pathname === root + '/11/orders' && method === 'GET') return json(paging(state.orders))
    if (pathname === root + '/12/orders' && method === 'GET') return json(paging([]))
    const orderMatch = pathname.match(/^\/api\/v1\/restaurants\/1\/table-sessions\/11\/orders\/(\d+)(?:\/(ready|serve|send-to-kitchen))?$/)
    if (orderMatch) {
      const id = Number(orderMatch[1]), action = orderMatch[2]
      const order = state.orders.find(row => row.id === id)
      if (!order) return fail(404, 'OrderNotFound')
      const mark = () => Object.assign(order, { statusId: 2004, canMarkReadyByWaiter: false, canMarkServed: true, canCancel: false })
      if (!action && method === 'GET') {
        if (state.failRead === id) { state.failRead = null; return fail(503, 'Unavailable') }
        return json(order)
      }
      if (method !== 'POST') return fail(405, 'MethodNotAllowed')
      if (action === 'ready') {
        if (state.hold?.id === id) {
          const hold = state.hold
          state.hold = null
          hold.started.resolve()
          await hold.release.promise
          if (hold.abort) {
            await route.abort().catch(() => {})
            hold.finished.resolve()
            return
          }
        }
        if (id === 608) return fail(403, 'AccessDenied')
        if (id === 610) return fail(409, 'KitchenOrderStockInsufficient')
        if (id === 606) { mark(); state.failRead = id; return route.abort('failed') }
        if (id === 607) { mark(); return fail(409, 'OrderChanged') }
        if (id === 602) { mark(); return json({ ...order, tableSessionId: 12 }) }
        return json(mark())
      }
      if (action === 'serve') return json(Object.assign(order, { statusId: 2005, servedAt: time, canMarkServed: false }))
      return json(Object.assign(order, { statusId: 2002, sentToKitchenAt: time }))
    }
    if (/\/table-sessions\/(11|12)\/bill$/.test(pathname)) return json({
      tableSessionId: Number(pathname.split('/').at(-2)), restaurantId: 1, currencyCode: 'AZN', totalAmount: 5,
      depositCreditAmount: 0, paidAmount: 0, remainingAmount: 5, isOpen: true, isTest: false, canPay: false, canClose: false,
    })
    const response = await fixture.respond({ url: url.href, method, body: request.postData() || '', headers: request.headers() })
    if (response) return route.fulfill(response)
    const file = path.resolve(dist, path.extname(pathname) ? pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.abort()
    return route.fulfill({ path: file })
  })

  const row = id => page.locator('.waiter-order-row').filter({ hasText: '#' + id })
  const ordersRequests = (id, method, action) => state.requests.filter(req => req.method === method &&
    req.pathname === `${root}/11/orders/${id}${action ? '/' + action : ''}`)
  const close = async () => { equal(state.errors, [], 'No browser runtime errors'); await context.close() }
  return { page, state, row, ordersRequests, close }
}

try {
  {
    const { page, state, row, ordersRequests, close } = await setup({ width: 320 })
    await page.goto(go(11))
    const ready = row(601).getByRole('button', { name: 'Hazır et', exact: true })
    await ready.waitFor()
    equal(await row(601).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).count(), 0, 'No kitchen CTA in waiter preparation')
    equal(await row(603).locator('.waiter-order-row-actions').getByText('Hazır et').count(), 0, 'Server capability false suppresses readiness')
    equal(await row(603).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).count(), 0, 'Ineligible order does not fall back to kitchen')
    check(await row(604).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).isVisible(), 'Legacy omitted properties keep send')
    check(await row(605).locator('.waiter-order-stages').isVisible(), 'Old in-flight kitchen order keeps its timeline')
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '320 px layout fits')
    const shot = 'waiter-preparation-az-320.png'
    await row(601).screenshot({ path: path.join(output, shot), animations: 'disabled' })
    screenshots.push(shot)

    const hold = state.hold = { id: 601, started: deferred(), release: deferred() }
    await ready.focus()
    await page.keyboard.press('Enter')
    await hold.started.promise
    check(await row(601).getByRole('button', { name: 'Yoxlanılır…' }).isDisabled(), 'Pending lock prevents a second click')
    equal(await row(601).getByRole('button', { name: 'Təqdim et' }).count(), 0, 'No optimistic ready/serve')
    check(await row(601).locator('.waiter-order-cancel-action').isDisabled(), 'Conflicting mutation locked')
    equal(ordersRequests(601, 'POST', 'ready').map(request => request.body), [null], 'Exact bodyless readiness request')
    hold.release.resolve()
    await page.getByText('Sifariş #601 hazırdır.', { exact: true }).waitFor()
    await row(601).getByRole('button', { name: 'Təqdim et' }).click()
    await row(601).locator('.status-2005').waitFor()
    equal(await page.getByText('Sifariş #601 hazırdır.', { exact: true }).count(), 0, 'Serving replaces the earlier readiness notice')
    equal(ordersRequests(601, 'POST', 'serve').length, 1, 'Existing serve after confirmed readiness')

    await row(602).getByRole('button', { name: 'Təsdiqlə və hazır et' }).click()
    await row(602).locator('.status-2004').waitFor()
    await page.getByText('Sifariş #602 hazırdır.', { exact: true }).waitFor()
    equal(ordersRequests(602, 'POST', 'ready').length, 1, 'Customer approval and readiness use one explicit request')
    equal(ordersRequests(602, 'GET').length, 1, 'Mismatched write response requires exact-scope readback')
    await row(604).getByRole('button', { name: 'Mətbəxə göndər', exact: true }).click()
    await row(604).locator('.status-2002').waitFor()
    equal(ordersRequests(604, 'POST', 'send-to-kitchen').length, 1, 'Legacy dispatch route unchanged')
    equal(ordersRequests(604, 'POST', 'ready').length, 0, 'Legacy dispatch never calls readiness')

    await row(606).getByRole('button', { name: 'Hazır et' }).click()
    const checkResult = page.getByRole('button', { name: 'Hazırlıq nəticəsini yoxla' })
    await checkResult.waitFor()
    equal(ordersRequests(606, 'GET').length, 1, 'Lost response immediately checks order once')
    check(await row(606).getByRole('button', { name: 'Təqdim et' }).isDisabled(), 'Serve waits for reconciliation')
    await checkResult.click()
    await page.getByText('Sifariş #606 hazırdır.', { exact: true }).waitFor()
    equal(ordersRequests(606, 'GET').length, 2, 'Manual check is a read of the same order')
    equal(ordersRequests(606, 'POST', 'ready').length, 1, 'Readback does not repeat POST')
    await row(607).getByRole('button', { name: 'Hazır et' }).click()
    await page.getByText('Sifariş #607 hazırdır.', { exact: true }).waitFor()
    equal(ordersRequests(607, 'GET').length, 1, '409 reconciles with current server state')
    await row(608).getByRole('button', { name: 'Hazır et' }).click()
    await page.getByText('Bu sifariş artıq sizin üçün əlçatan deyil.', { exact: true }).waitFor()
    equal(ordersRequests(608, 'GET').length, 0, 'Permission failure never reconciles as an unknown success')
    await row(610).getByRole('button', { name: 'Hazır et' }).click()
    await page.getByText('Fixture KitchenOrderStockInsufficient', { exact: true }).waitFor()
    equal(ordersRequests(610, 'GET').length, 1, 'Unapplied conflict is reconciled by a scoped read')
    equal(ordersRequests(610, 'POST', 'ready').length, 1, 'Stock rejection is not retried')
    equal(await row(610).getByRole('button', { name: 'Təqdim et' }).count(), 0, 'Stock rejection does not advance the order')
    check(!state.requests.some(req => req.method === 'POST' && req.pathname === root + '/11/orders'), 'No new order is created by readiness or recovery')
    await close()
  }

  for (const [width, language, label, theme] of [[390, 'ru', 'Отметить готовым', 'dark'], [1440, 'en', 'Mark ready', 'light']]) {
    const { page, state, row, ordersRequests, close } = await setup({ width, language, theme })
    await page.goto(go(11))
    await row(601).getByRole('button', { name: label, exact: true }).waitFor()
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px ${language} fits`)
    const shot = `waiter-preparation-${language}-${width}.png`
    await row(601).screenshot({ path: path.join(output, shot), animations: 'disabled' })
    screenshots.push(shot)
    if (language === 'en') {
      const hold = state.hold = { id: 609, started: deferred(), release: deferred(), finished: deferred(), abort: true }
      await row(609).getByRole('button', { name: label, exact: true }).click()
      await hold.started.promise
      await page.locator('.waiter-orders-page a[href*="/waiter?view=tables"]').first().click()
      const table = id => page.locator('.waiter-session-row').filter({ hasText: `Masa-${id}` })
      await table(12).click()
      await page.waitForURL('**/sessions/12/orders')
      await page.locator('.waiter-orders-page a[href*="/waiter?view=tables"]').first().click()
      await table(11).click()
      await page.waitForURL('**/sessions/11/orders')
      await row(609).getByRole('button', { name: label, exact: true }).waitFor()
      hold.release.resolve()
      await hold.finished.promise
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      check(!await page.getByRole('button', { name: 'Check readiness result' }).isVisible(), 'Late failure does not enter restored A scope')
      equal(ordersRequests(609, 'GET').length, 0, 'Old request performs no recovery GET in new scope')
    }
    await close()
  }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, screenshots, synthetic: true }, null, 2) + '\n')
  console.log(`PASS ${checks} waiter preparation built-app checks, ${screenshots.length} screenshots (synthetic HTTP/WS)`)
} finally {
  await browser.close()
}
