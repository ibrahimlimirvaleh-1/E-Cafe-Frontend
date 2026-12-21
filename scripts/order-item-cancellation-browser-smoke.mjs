import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://item-cancellation.test', dist = path.resolve('dist'), shots = path.resolve(process.env.ITEM_CANCEL_OUTPUT || path.join(dist, 'item-cancellation'))
fs.mkdirSync(shots, { recursive: true })
const messages = JSON.parse(fs.readFileSync('docs/order-item-cancellation-ui-messages.json', 'utf8'))
const stamp = '2026-12-05T10:00:00Z'
let cases = 0, screenshots = 0
const check = (actual, expected, hint) => { assert.deepEqual(actual, expected, hint); cases++ }
const until = async predicate => { const end = Date.now() + 10000; while (!predicate()) { assert.ok(Date.now() < end, 'Mock event timed out'); await new Promise(resolve => setTimeout(resolve, 10)) } }
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
async function fixture(role = 4, language = 'az', preparing = false) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const state = { role, userId: '42', sid: 'fixture-session', phase: preparing ? 2003 : 2002, cancelled: [1, 0, 1], request: null,
    posts: [], mutations: 0, mode: 'ok', receipts: new Set(), failures: [], gets: 0, release: null, billReads: 0 }
  const sessionId = role === 5 ? 21 : 11
  const token = () => `header.${Buffer.from(JSON.stringify({ userId: state.userId, name: 'QA', surname: 'User', roleId: String(state.role), restaurantId: state.role === 5 ? null : '1', restaurantRoles: state.role === 5 ? [] : [`1:${state.role}`], sessionId: state.sid, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`
  const order = () => ({ id: 501, restaurantId: 1, tableId: 1, tableName: 'Masa-1', tableSessionId: sessionId, reservationId: null, waiterUserId: 42, sourceId: 2,
    statusId: state.phase, openedAt: stamp, sentToKitchenAt: stamp, timeZone: 'Asia/Baku', canCancel: state.phase === 2002 && !state.request,
    canRequestCancellation: state.phase === 2003 && !state.request, canForwardCancellationRequest: state.request?.statusId === 1,
    canDecideCancellationRequest: role === 6 && state.request?.statusId === 2, cancellationRequest: state.request,
    canAccept: false, canStartPreparing: false, canMarkReady: !state.request, subtotal: (3 - state.cancelled[0]) * 5 + (2 - state.cancelled[1]) * 6,
    items: [{ id: 101, itemId: 5, name: 'Tea', quantity: 3, cancelledQuantity: state.cancelled[0], unitPrice: 5, lineTotal: (3 - state.cancelled[0]) * 5 },
      { id: 102, itemId: 5, name: 'Tea · without sugar', quantity: 2, cancelledQuantity: state.cancelled[1], unitPrice: 6, lineTotal: (2 - state.cancelled[1]) * 6 },
      { id: 103, itemId: 8, name: 'Cake', quantity: 1, cancelledQuantity: 1, unitPrice: 4, lineTotal: 0 }] })
  const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  const failure = (route, code, status = 409) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code }) })
  await context.addInitScript(language => { localStorage.setItem('ecafe.language', language) }, language)
  await context.routeWebSocket('**', ws => ws.close())
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (!p.startsWith('/api/v1/')) {
      const file = path.join(dist, path.extname(p) ? p.slice(1) : 'index.html')
      if (!file.startsWith(dist) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
      return route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
    }
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.endsWith('/user/logout')) return route.fulfill({ status: 204 })
    if (p === '/api/v1/profile') return json(route, { userId: state.userId, name: 'QA', surname: 'User', roleId: state.role, restaurantId: role === 5 ? null : 1, isActive: true,
      profiles: role === 5 ? [] : [{ restaurantId: 1, restaurantName: 'QA Restaurant', roleId: state.role, isActive: true }] })
    if (p.endsWith('/localization/preference')) return json(route, { language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'fixture', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: role, restaurantId: role === 5 ? null : 1, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalPages: 0, totalCount: 0 })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p.endsWith('/public/table-sessions/my')) return json(route, { items: [{ id: sessionId, restaurantId: 1, restaurantName: 'QA Restaurant', tableId: 1, tableName: 'Masa-1', statusId: 7001, openedAt: stamp, timeZone: 'Asia/Baku' }], pageIndex: 1, totalPages: 1, totalCount: 1 })
    if (p.endsWith(`/table-sessions/mine/${sessionId}`) || p === `/api/v1/public/table-sessions/${sessionId}`) return json(route, { id: sessionId, restaurantId: 1, restaurantName: 'QA Restaurant', tableId: 1, tableName: 'Masa-1', tableNo: 1, tableCapacity: 4, statusId: role === 5 ? 7001 : 1001, openedAt: stamp, peopleCount: 2, timeZone: 'Asia/Baku' })
    if (p.endsWith(`/table-sessions/${sessionId}/orders`) || p.endsWith('/kitchen/orders')) { state.gets++; return json(route, { items: [order()], pageIndex: 1, totalPages: 1, totalCount: 1 }) }
    if (p.endsWith('/orders/501') || p.endsWith('/orders/501/cancellation-request')) return json(route, order())
    if (p.endsWith('/orders/501/cancel-items')) {
      const body = req.postDataJSON(); state.posts.push(body)
      if (state.mode === 'delay') await new Promise(resolve => { state.release = resolve })
      if (state.mode === 'conflict') return failure(route, 'OrderItemCancellationConflict')
      if (state.mode === 'forbidden') return failure(route, 'AccessDenied', 403)
      if (!state.receipts.has(body.requestId)) {
        state.receipts.add(body.requestId); state.mutations++
        if (state.phase === 2003) state.request = { id: 61, statusId: role === 5 ? 1 : 2, reason: body.reason, requestedAt: stamp, items: body.items.map(item => ({ ...item, name: order().items.find(line => line.id === item.orderItemId).name })) }
        else for (const item of body.items) state.cancelled[item.orderItemId - 101] += item.quantity
      }
      if (state.mode === 'unknown') return route.abort('failed')
      if (state.mode === 'malformed') return json(route, { ...order(), tableSessionId: 999 })
      return json(route, order())
    }
    if (p.endsWith('/cancellation-request/stock-return')) return json(route, { orderId: 501, ingredients: [{ inventoryItemId: 9, name: 'Sugar', unitId: 2, unitName: 'g', unitCode: 'g', consumedQuantity: '10' }] })
    if (p.endsWith('/cancellation-request/decision')) {
      const body = req.postDataJSON(); state.decision = body
      if (body.approved) { for (const item of state.request.items) state.cancelled[item.orderItemId - 101] += item.quantity; state.request.statusId = 3 }
      else state.request.statusId = 4
      Object.assign(state.request, { decisionReason: body.reason, stockReturnMode: body.stockReturnMode ?? null, ingredientsUnused: body.stockReturnMode === 2, stockReturnedAt: body.stockReturnMode === 2 ? stamp : null })
      return json(route, order())
    }
    if (p.endsWith(`/table-sessions/${sessionId}/bill`)) { state.billReads++; return json(route, { tableSessionId: sessionId, restaurantId: 1, currencyCode: 'AZN', totalAmount: order().subtotal, paidAmount: 0, remainingAmount: order().subtotal, depositCreditAmount: 0, hasUnservedOrders: true, isOpen: true, enabled: true, isTest: true, canPay: false, canClose: false }) }
    return json(route, {})
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => state.failures.push(error.message))
  const target = role === 5 ? '/orders?sessionId=21' : role === 6 ? '/kitchen' : '/waiter/restaurants/1/sessions/11/orders'
  await page.goto(origin + target)
  const row = () => page.locator(role === 5 ? '.customer-order-row' : role === 6 ? '.kitchen-queue-row' : '.waiter-order-row').first()
  const open = async () => { await row().getByRole('button', { name: messages[language]['ui.itemCancel.action'], exact: true }).click(); await page.locator('.item-cancel-dialog').waitFor() }
  return { context, page, state, order, row, open, language, target }
}
async function choose(f, qty = '1', reason = 'Ordered by mistake') {
  const dialog = f.page.locator('.item-cancel-dialog')
  await dialog.locator('input[type=checkbox]').first().check()
  await dialog.locator('input[type=number]').first().fill(qty)
  await dialog.locator('textarea').fill(reason)
  return dialog
}
async function capture(f, name) {
  const bounds = await f.page.locator('.item-cancel-dialog').evaluate(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, top: r.top, overflow: document.documentElement.scrollWidth > innerWidth, width: innerWidth, height: innerHeight } })
  check(bounds.overflow, false, name + ' page overflow'); check(bounds.left >= 0 && bounds.right <= bounds.width + 1 && bounds.top >= 0 && bounds.bottom <= bounds.height + 1, true, name + ' dialog bounds')
  await f.page.locator('.item-cancel-dialog .reservation-action-dialog-body').evaluate(element => { element.scrollTop = 0 })
  const geometry = await f.page.locator('.item-cancel-dialog').evaluate(element => { const header = element.querySelector('header').getBoundingClientRect(), body = element.querySelector('.reservation-action-dialog-body').getBoundingClientRect(), footer = element.querySelector('footer').getBoundingClientRect(), dialog = element.getBoundingClientRect(); return { ordered: header.bottom <= body.top + 1 && body.bottom <= footer.top + 1 && footer.bottom <= dialog.bottom + 1 && header.top >= dialog.top, inputs: [...element.querySelectorAll('input[type=number]')].every(input => input.getBoundingClientRect().height >= 44) } })
  check(geometry.ordered, true, name + ' overlap'); check(geometry.inputs, true, name + ' touch controls')
  await f.page.screenshot({ path: path.join(shots, name + '.png') }); screenshots++
}
try {
  for (const role of [4, 5]) for (const language of ['az', 'en', 'ru']) {
    const f = await fixture(role, language); await f.open(); const d = await choose(f, '1', '')
    check(await d.locator('footer button').last().isEnabled(), true, 'blank item reason is optional')
    check(await d.locator('label[for=item-cancel-reason]').innerText(), messages[language]['ui.itemCancel.reasonOptional'])
    await d.locator('textarea').fill('ab'); check(await d.locator('footer button').last().isDisabled(), true, 'supplied short reason remains invalid')
    await d.locator('textarea').fill(' \t '); check(await d.locator('footer button').last().isEnabled(), true, 'whitespace is a blank reason')
    await d.locator('textarea').fill('')
    check(await d.locator('input[type=checkbox]').nth(2).isDisabled(), true, 'fully cancelled line unavailable')
    check(await d.locator('input[type=number]').first().getAttribute('max'), '2')
    await d.locator('input[type=number]').first().fill('3'); check(await d.locator('footer button').last().isDisabled(), true)
    await d.locator('input[type=number]').first().fill('1.5'); check(await d.locator('footer button').last().isDisabled(), true)
    await d.locator('input[type=number]').first().fill('1')
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: width === 1440 ? 900 : 844 }); await f.page.evaluate(theme => { document.documentElement.dataset.theme = theme }, theme)
      await capture(f, `role${role}-${language}-${theme}-${width}`)
    }
    await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.posts.length, 1); check(f.state.posts[0].items, [{ orderItemId: 101, quantity: 1 }]); check(f.state.mutations, 1)
    check(f.state.posts[0].reason, '', 'canonical empty reason, no invented explanation')
    check(Object.keys(f.state.posts[0]).sort(), ['items', 'reason', 'requestId']); check(f.state.phase, 2002, 'partial result stays open')
    await f.page.getByText(messages[language]['ui.itemCancel.cancelled'], { exact: true }).waitFor()
    check(f.state.failures, []); await f.context.close()
  }
  for (const role of [4, 5]) {
    const f = await fixture(role, 'az', true); await f.open(); const d = await choose(f, '1', '')
    await d.getByText(messages.az['ui.itemCancel.preparing'], { exact: true }).waitFor()
    await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.cancelled, [1, 0, 1], 'pending approval does not mutate order'); check(f.state.request.items, [{ orderItemId: 101, quantity: 1, name: 'Tea' }])
    check(f.state.request.reason, '', 'preparing approval accepts a blank requester reason')
    await f.page.getByText(messages.az['ui.itemCancel.requested'], { exact: true }).waitFor(); check(await f.row().locator('.cancellation-request-selection li').count(), 1)
    check(await f.row().locator('.cancellation-request-info > p').count(), 0, 'no empty reason caption in the approval summary')
    check(f.state.failures, []); await f.context.close()
  }
  for (const mode of ['unknown', 'malformed']) {
    const f = await fixture(); f.state.mode = mode; await f.open(); const reason = mode === 'unknown' ? '' : 'Ordered by mistake'; let d = await choose(f, '1', reason)
    await d.locator('footer button').last().click(); await until(() => f.state.posts.length === 1)
    await d.locator('.order-cancel-error').waitFor(); check(await d.locator('textarea').isDisabled(), true)
    check(await d.locator('input[type=number]').first().isDisabled(), true)
    check(f.state.mutations, 1)
    await d.locator('header button').click(); await f.page.reload()
    await f.page.locator('.item-cancel-resume button').click(); d = f.page.locator('.item-cancel-dialog'); await d.waitFor()
    check(await d.locator('textarea').inputValue(), reason)
    f.state.mode = 'ok'; await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.posts.length, 2); check(f.state.posts[1], f.state.posts[0], 'uncertain replay keeps exact UUID/reason/selection'); check(f.state.mutations, 1)
    check(f.state.failures, []); await f.context.close()
  }
  for (const mode of ['conflict', 'forbidden']) {
    const f = await fixture(); f.state.mode = mode; await f.open(); const d = await choose(f)
    await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.mutations, 0); check(await f.page.locator('.item-cancel-resume').count(), 0)
    check(await f.page.getByText(messages.az['ui.itemCancel.cancelled'], { exact: true }).count(), 0, 'failure never appears green')
    check(f.state.failures, []); await f.context.close()
  }
  for (const role of [4, 5]) for (const preparing of [false, true]) {
    const f = await fixture(role, 'az', preparing); await f.open(); const d = await choose(f, '2', '')
    await d.locator('input[type=checkbox]').nth(1).check(); await d.locator('input[type=number]').nth(1).fill('2')
    await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.posts[0].items, [{ orderItemId: 101, quantity: 2 }, { orderItemId: 102, quantity: 2 }], 'all remaining quantities still use the selected-items operation')
    check(f.state.posts[0].reason, '')
    check(f.state.cancelled, preparing ? [1, 0, 1] : [3, 2, 1], 'preparing still waits for approval; direct applies exact remaining quantities')
    check(f.state.mutations, 1); check(f.state.failures, []); await f.context.close()
  }
  for (const role of [4, 5]) for (const status of [2004, 2005, 2006, 2007]) {
    const f = await fixture(role); f.state.phase = status; await f.page.reload()
    await f.row().waitFor()
    check(await f.row().getByRole('button', { name: messages.az['ui.itemCancel.action'], exact: true }).count(), 0, 'server capability denies ready/served/closed/cancelled changes')
    check(f.state.posts.length, 0); check(f.state.failures, []); await f.context.close()
  }
  {
    const f = await fixture(); f.state.mode = 'delay'; await f.open(); const d = await choose(f)
    await d.locator('footer button').last().click(); await until(() => f.state.release)
    check(await d.locator('footer button').last().isDisabled(), true); check(f.state.posts.length, 1)
    await f.page.keyboard.press('Escape'); check(await d.isVisible(), true)
    f.state.release(); await d.waitFor({ state: 'hidden' }); check(f.state.mutations, 1); check(f.state.failures, []); await f.context.close()
  }
  for (const approved of [true, false]) {
    const f = await fixture(6, 'az', true)
    f.state.request = { id: 61, statusId: 2, reason: approved ? '' : 'Ordered by mistake', requestedAt: stamp, items: [{ orderItemId: 102, quantity: 1, name: 'Tea · without sugar' }] }
    await f.page.reload(); await f.row().getByRole('button', { name: 'Sorğunu nəzərdən keçir' }).click()
    const d = f.page.locator('.cancellation-request-dialog'); await d.waitFor()
    check(await d.locator('.cancellation-request-selection li').allTextContents(), ['1 × Tea · without sugar'])
    check(await d.locator('.cancellation-request-products').count(), 0, 'not a whole-order decision')
    check((await d.textContent()).includes('AZN'), false, 'kitchen has no prices')
    check(await d.locator('.cancellation-request-summary').count(), approved ? 0 : 1, 'requester reason summary is shown only when supplied')
    await f.page.screenshot({ path: path.join(shots, 'kitchen-selected-subset-390.png') }); screenshots++
    await d.getByRole('button', { name: approved ? 'Ləğvi təsdiqlə' : 'Sorğunu rədd et' }).first().click()
    if (approved) await d.getByRole('radio').first().check()
    await d.locator('footer button').last().click(); await d.locator('.order-cancel-error').waitFor()
    check(f.state.decision, undefined, 'blank kitchen decision reason still cannot send a request')
    await d.locator('#cancellation-request-reason').fill('ab'); await d.locator('footer button').last().click(); await d.locator('.order-cancel-error').waitFor()
    check(f.state.decision, undefined, 'supplied short kitchen decision reason remains invalid')
    await d.locator('#cancellation-request-reason').fill('Decision fixture')
    await d.locator('footer button').last().click(); await d.waitFor({ state: 'hidden' })
    check(f.state.decision, approved ? { approved: true, reason: 'Decision fixture', stockReturnMode: 1 } : { approved: false, reason: 'Decision fixture' })
    check(f.state.cancelled, approved ? [1, 1, 1] : [1, 0, 1], 'decision changes only the selected line and quantity')
    check(f.state.failures, []); await f.context.close()
  }
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify({ checks: cases, screenshots, passed: true, actualChrome: true, mockApi: true, combinedBackendE2E: false }, null, 2))
  console.log(`PASS ${cases} item cancellation browser checks; ${screenshots} screenshots; mocked HTTP/WebSocket only`)
} finally { await browser.close() }
