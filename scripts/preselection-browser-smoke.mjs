import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const origin = 'https://preselection.test', dist = path.resolve('dist'), shots = path.join(dist, 'preselection')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`, 'utf8'))]))
let checks = 0, screenshots = 0
const check = (a, e, message) => { assert.deepEqual(a, e, message); checks++ }
const defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise } }
const setting = () => ({ restaurantId: 1, enabled: false, ready: false, canEnable: false, canCreateSelection: false, existingSelectionSupported: false, version: 1, unavailableReasonCode: 'PreselectionFlowNotReady', blockers: ['selectionStorage', 'selectionRevisionAndHistory', 'arrivalConsentAndOrderConversion'] })
const target = '/admin/restaurants/1/reservation-settings'
const reservedAt = '2026-12-08T18:00:00+04:00'
const originalSeatingDeadline = '2026-12-08T15:00:00Z'
const shortenedSeatingDeadline = '2026-12-08T14:30:00Z'
async function fixture({ language = 'az', role = 3, globalRole = role, initial = setting(), route = target, timeZone = 'Asia/Baku', tableList, seatingDeadline = originalSeatingDeadline } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const state = { role, globalRole, user: '42', setting: structuredClone(initial), requests: [], errors: [], holds: [], getError: 0, putError: 0, malformed: false, lost: false, availabilityAllowed: true, availabilityError: false, hideSelectedTable: false, seatingDeadline, deposit: 0, sockets: [] }
  const profile = () => ({ userId: state.user, name: state.user === '84' ? 'Fresh' : 'QA', surname: 'Preselection', roleId: state.globalRole, restaurantId: [1, 5].includes(state.role) ? null : 1, isActive: true, profiles: [1, 5].includes(state.role) ? [] : [1, 2].map(restaurantId => ({ restaurantId, restaurantName: 'Local restaurant ' + restaurantId, roleId: state.role, roleName: 'QA', isActive: true })), permissions: ['EditRestaurantInfo', 'ViewRestaurantInfo'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-preselection-' + state.user, sessionVersion: 1, exp: Date.parse('2026-12-08T11:00:00Z') / 1000 })).toString('base64url') + '.synthetic'
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { state.sockets.push(socket); socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }) })
  const ping = setInterval(() => { for (const socket of state.sockets) { try { socket.send('{"type":6}\x1e') } catch {} } }, 5000)
  const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  const error = (route, status, code = 'AccessDenied') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Local synthetic error' }) })
  async function waitForHold(record) {
    const held = state.holds.find(h => !h.used && h.match(record))
    if (held) { held.used = true; held.started.resolve(); await held.release.promise }
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fake', connectionToken: 'fake', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 }); return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' }) }
    const record = { path: p, method: req.method(), query: url.searchParams, body: req.postDataJSON(), role: req.headers()['x-active-role-id'], scope: req.headers()['x-active-restaurant-id'] }; state.requests.push(record)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) return json(route, { language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'mock', fallbackLanguage: 'az', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(record.role) || role, restaurantId: Number(record.scope) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p.includes('/arrival-offer') || p.includes('/order-conversion')) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'NotFound' }) })
    if (p.endsWith('/reservation-preselection')) {
      const snapshot = structuredClone(state.setting)
      await waitForHold(record)
      if (p.includes('/public/')) { if (state.getError) return error(route, state.getError); const { restaurantId, ready, canCreateSelection, existingSelectionSupported, unavailableReasonCode } = snapshot; return json(route, { restaurantId, enabled: snapshot.enabled && ready, ready, canCreateSelection, existingSelectionSupported, unavailableReasonCode }) }
      if (record.role !== '3' || record.scope !== '1' || !p.includes('/restaurants/1/')) return error(route, 403)
      if (req.method() === 'GET') return state.getError ? error(route, state.getError) : json(route, state.malformed ? { ...snapshot, restaurantId: 99 } : snapshot)
      if (state.putError) return error(route, state.putError, state.putError === 409 ? 'PreselectionSettingChanged' : 'SessionInvalid')
      if (record.body.enabled && !state.setting.ready) return error(route, 409, 'PreselectionFlowNotReady')
      if (record.body.expectedVersion !== state.setting.version) return error(route, 409, 'PreselectionSettingChanged')
      state.setting.enabled = record.body.enabled; state.setting.version++; state.setting.canCreateSelection = state.setting.ready && state.setting.existingSelectionSupported && state.setting.enabled
      return state.lost ? route.abort('failed') : json(route, state.setting)
    }
    if (p.endsWith('/restaurants/1/menu')) return json(route, [{ id: 9, name: 'Drinks', items: [{ id: 7, name: 'Latte', basePrice: 6, isActive: true, description: 'Coffee and milk', fileUrl: null }] }])
    if (tableList && p === '/api/v1/restaurants/1/table-panoramas') return route.fulfill({ json: {
      success: true, statusCode: 200, data: {
        restaurantId: 1, items: [{ tableId: 1, version: 1, imageUrl: '/api/v1/restaurants/1/tables/1/panorama/1', width: 2048, height: 1024 }],
      },
    } })
    if (p === '/api/v1/public/restaurants/1') {
      await waitForHold(record)
      return json(route, { id: 1, name: 'Local restaurant', timeZone })
    }
    if (p.endsWith('/tables/availability')) {
      await waitForHold(record)
      if (state.availabilityError) return error(route, 503, 'AvailabilityUnavailable')
      const tables = state.hideSelectedTable ? [] : tableList ?? [{ id: 1, tableNo: 1, name: 'Table-1', capacity: 4, isAvailable: true, mustVacateAt: state.seatingDeadline, availableUntil: state.seatingDeadline }]
      return json(route, { reservedAt: record.query.get('reservedAt') ?? reservedAt, restaurantTimeZone: timeZone, isRestaurantOpen: true, isReservationArrivalAllowed: state.availabilityAllowed, hasAvailableTable: state.availabilityAllowed, availableCount: state.availabilityAllowed ? tables.length : 0, depositAmount: state.deposit, messageCode: '', tables: state.availabilityAllowed ? tables : [] })
    }
    if (p === '/api/v1/restaurants/1/reservations' && req.method() === 'POST') {
      await waitForHold(record)
      return json(route, { id: 208, restaurantId: 1, tableId: 1, tableName: 'Table-1', restaurantName: 'Local restaurant', reservedAt, peopleCount: 2, statusId: 1004, depositAmount: 0, timeZone })
    }
    if (p === '/api/v1/public/reservations/208') return json(route, { id: 208, restaurantId: 1, tableId: 1, tableName: 'Table-1', restaurantName: 'Local restaurant', reservedAt, noShowDeadlineAt: '2026-12-08T14:15:00Z', peopleCount: 2, statusId: 1004, depositAmount: 0, timeZone: 'Asia/Baku' })
    return json(route, [])
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); await page.clock.setFixedTime(new Date('2026-12-08T10:00:00Z')); page.on('pageerror', e => state.errors.push(e.message)); await page.goto(origin + route)
  return { page, state, context, t: key => catalogs[language]['ui.preselection.' + key],
    hold(match) { const h = { match, started: defer(), release: defer(), used: false }; state.holds.push(h); return h },
    async go(route) { await page.evaluate(route => { history.pushState({}, '', route); dispatchEvent(new PopStateEvent('popstate')) }, route) },
    async close() { for (const h of state.holds) h.release.resolve(); clearInterval(ping); await context.close(); check(state.errors, []); check(state.requests.filter(r => /cancel-items|refunds|send-to-kitchen|simulate|inventory/.test(r.path)), [], 'No financial/stock/kitchen mutations') },
  }
}
const writes = f => f.state.requests.filter(r => r.path.endsWith('/reservation-preselection') && r.method === 'PUT')
async function loaded(f) { await f.page.getByRole('switch').waitFor() }
async function capture(f, name) { check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name + ' overflow'); check((await f.page.locator('main').textContent()).includes('ui.preselection.'), false); await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true, animations: 'disabled' }); screenshots++ }
const ready = { ...setting(), ready: true, enabled: true, canEnable: true, canCreateSelection: true, existingSelectionSupported: true, unavailableReasonCode: null, blockers: [] }
const bookingUrl = (restaurant, instant = reservedAt) => '/restaurants/' + restaurant + '/tables?' + new URLSearchParams({ reservedAt: instant, peopleCount: '2' })
const bookingWrites = f => f.state.requests.filter(req => req.method === 'POST' && req.path.endsWith('/reservations'))
const availabilityReads = f => f.state.requests.filter(req => req.path.endsWith('/tables/availability'))

async function seatingRecheck(scenario) {
  const f = await fixture({ role: 5, initial: ready, route: bookingUrl(1), seatingDeadline: scenario === 'new-limit' ? null : originalSeatingDeadline })
  const page = f.page, review = page.locator('.reservation-booking-review')
  const input = review.locator('.reservation-limited-seating-confirmation input')
  const label = review.locator('.reservation-limited-seating-confirmation')
  const reserve = review.getByRole('button', { name: f.t('reserveAction'), exact: true })
  const deposit = page.locator('dialog[aria-labelledby="reservation-deposit-review-title"]')
  const writes = () => bookingWrites(f)
  const postOrWarning = action => Promise.all([
    Promise.race([
      page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/reservations')).then(() => 'post'),
      page.locator('.reservation-availability-message[role="alert"]').first().waitFor().then(() => 'warning'),
    ]),
    action(),
  ]).then(([outcome]) => outcome)
  try {
    await page.locator('.reservation-table-card-action').click()
    await review.waitFor()
    if (scenario === 'new-limit') check(await input.count(), 0)
    else { check((await label.innerText()).includes('19:00'), true); await input.check() }

    if (scenario === 'unchanged' || scenario === 'same-instant') {
      if (scenario === 'same-instant') f.state.seatingDeadline = '2026-12-08T19:00:00+04:00'
      await reserve.evaluate(button => { button.click(); button.click() })
      await page.waitForURL('**/confirmation?*')
      check(writes().map(r => r.body.acceptsLimitedSeating), [true], 'One ordinary write with the same accepted instant')
      return
    }
    if (scenario === 'not-listed') f.state.hideSelectedTable = true
    if (scenario === 'read-fails') f.state.availabilityError = true
    if (scenario === 'deposit-confirm') {
      f.state.deposit = 12
      await reserve.click()
      await deposit.waitFor()
    }
    if (scenario === 'both-changed') f.state.deposit = 12
    if (scenario === 'products') {
      const products = review.getByRole('button', { name: catalogs.az['ui.reservationCreate.chooseProducts'], exact: true })
      f.state.seatingDeadline = shortenedSeatingDeadline
      const outcome = Promise.race([
        review.getByRole('alert').waitFor().then(() => 'warning'),
        page.locator('.reservation-product-dialog[open]').waitFor().then(() => 'navigated'),
      ])
      await products.click()
      check(await outcome, 'warning', 'New seating terms stop navigation to optional products')
      check(await products.isDisabled(), true)
      await input.check()
      await products.click()
      await page.locator('.reservation-product-dialog[open]').waitFor()
      check(await input.isChecked(), true, 'Opening the menu does not silently discard current seating consent')
      check(writes().length, 0, 'Entering optional products never creates a reservation')
      return
    }

    f.state.seatingDeadline = scenario === 'no-longer-limited' ? null : scenario === 'invalid-time' ? 'not-a-timestamp' : shortenedSeatingDeadline
    const outcome = await postOrWarning(() => scenario === 'deposit-confirm' ? deposit.locator('footer button').first().click() : reserve.click())
    check(outcome, 'warning', `${scenario}: no POST with stale or missing terms (posts: ${writes().length})`)
    check(writes().length, 0)
    if (scenario === 'not-listed' || scenario === 'read-fails' || scenario === 'invalid-time') {
      if (scenario === 'not-listed') await review.waitFor({ state: 'detached' })
      if (scenario === 'invalid-time') {
        check(await reserve.isDisabled(), true)
        f.state.seatingDeadline = originalSeatingDeadline
        await review.getByRole('button', { name: catalogs.az['ui.bookingJourney.changeTable'], exact: true }).click()
        await page.locator('.reservation-table-card-action').click()
        await input.waitFor()
        check(await input.isChecked(), false, 'Malformed metadata does not persist after choosing the table again')
        check(writes().length, 0)
      }
      return
    }
    check(await deposit.count(), 0, 'Stale seating clears the previous deposit confirmation')
    if (scenario === 'no-longer-limited') {
      check(await input.count(), 0, 'Changed seating is now unlimited')
    } else {
      check((await label.innerText()).includes('18:30'), true, 'Show the new seating deadline')
      check(await input.isChecked(), false)
      check(await reserve.isDisabled(), true)
      if (scenario === 'shortened') {
        await review.getByRole('button', { name: catalogs.az['ui.bookingJourney.changeTable'], exact: true }).click()
        await page.locator('.reservation-table-card-action').click()
        check((await label.innerText()).includes('18:30'), true, 'Returning to the same table retains its latest known deadline')
        check(await input.isChecked(), false, 'Going back does not retain consent')
      }
      await input.check()
    }
    await reserve.click()
    if (scenario === 'both-changed') {
      await deposit.getByText('12.00 AZN', { exact: true }).waitFor()
      check(writes().length, 0, 'New deposit still needs independent confirmation')
      await deposit.locator('footer button').first().click()
    }
    await page.waitForURL('**/confirmation?*')
    check(writes().map(r => r.body.acceptsLimitedSeating), [scenario !== 'no-longer-limited'], 'Exactly one POST after review')
  } finally {
    await f.close()
  }
}

async function restaurantLocalTime(language) {
  const timeZone = 'America/Los_Angeles'
  const f = await fixture({ role: 5, language, timeZone, route: bookingUrl(1, '2026-12-08T18:00:00-08:00') })
  const form = f.page.locator('.reservation-time-form')
  const hour = form.locator('select').first()
  const date = form.locator('input[type=date]')
  const submit = form.locator('button[type=submit]')
  const summary = f.page.locator('.reservation-booking-summary')
  const restaurant = f.hold(req => req.path === '/api/v1/public/restaurants/1')
  await f.page.locator('.reservation-table-card-action').waitFor()
  check((await summary.locator('time').innerText()).includes('18:00'), true)
  await summary.getByRole('link').click()
  await restaurant.started.promise
  check(await submit.count(), 0, 'The time editor must wait for the restaurant time zone')
  restaurant.release.resolve()
  check(await hour.inputValue(), '18')
  check(await date.inputValue(), '2026-12-08')
  await hour.selectOption('19')
  await submit.click()
  await f.page.waitForURL('**/tables?*')
  check(availabilityReads(f).at(-1).query.get('reservedAt'), '2026-12-08T19:00:00-08:00')
  check(new URL(f.page.url()).searchParams.get('reservedAt'), '2026-12-08T19:00:00-08:00')
  await summary.getByRole('link').click()

  await date.fill('2027-03-14')
  await hour.selectOption('02')
  check(await submit.isDisabled(), true)
  check(await f.page.getByRole('alert').getByText(catalogs[language]['ui.bookingJourney.invalidLocalTime'], { exact: true }).count(), 1)
  await hour.selectOption('03')
  await submit.click()
  await f.page.waitForURL('**/tables?*')
  check(availabilityReads(f).at(-1).query.get('reservedAt'), '2027-03-14T03:00:00-07:00')

  const laterOverlap = '2027-11-07T01:30:00-08:00'
  await f.go('/restaurants/1/reserve?' + new URLSearchParams({ reservedAt: laterOverlap, peopleCount: '2' }))
  check(await hour.inputValue(), '01')
  await form.locator('input[type=number]').fill('3')
  await submit.click()
  await f.page.waitForURL('**/tables?*')
  check(availabilityReads(f).at(-1).query.get('reservedAt'), laterOverlap)
  check(bookingWrites(f).length, 0)
  await f.close()
}

async function staleReservationAttempt(stage) {
  const f = await fixture({ role: 5, route: bookingUrl(1) })
  await f.page.locator('.reservation-table-card-action').click()
  await f.page.locator('.reservation-limited-seating-confirmation input').check()
  const reserve = f.page.getByRole('button', { name: f.t('reserveAction'), exact: true })
  let submit = reserve
  if (stage === 'quote') {
    f.state.deposit = 12
    await reserve.click()
    submit = f.page.locator('dialog[aria-labelledby="reservation-deposit-review-title"] footer button').first()
    await submit.waitFor()
  }
  const hold = f.hold(req => stage === 'posted'
    ? req.method === 'POST' && req.path.endsWith('/reservations')
    : req.path.endsWith('/tables/availability'))
  await submit.click()
  await hold.started.promise
  let next = stage === 'quote' ? bookingUrl(1, '2026-12-08T19:00:00+04:00') : bookingUrl(2)
  await f.go(next)
  await f.page.waitForURL(url => url.pathname + url.search === next)
  await f.page.locator('.reservation-table-card-action').waitFor()
  if (stage === 'aba') {
    next = bookingUrl(1)
    await f.go(next)
    await f.page.waitForURL(url => url.pathname + url.search === next)
    await f.page.locator('.reservation-table-card-action').waitFor()
  }
  hold.release.resolve()
  await f.page.waitForTimeout(150)
  check(bookingWrites(f).length, stage === 'posted' ? 1 : 0, `Old scope must not POST again after ${stage}`)
  check(new URL(f.page.url()).pathname + new URL(f.page.url()).search, next, `Old scope must not navigate after ${stage}`)
  await f.close()
}
async function mobileBookingLayout(language, width, theme) {
  const tableList = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1, tableNo: i + 1, name: i === 1 ? 'Terrace table with an intentionally long restaurant label' : `Masa-${i + 1}`,
    capacity: 4, isAvailable: true, status: 'Available', fileUrl: i === 1 ? '/holiday-themes/national.jpg' : null,
  }))
  const f = await fixture({ language, role: 5, initial: ready, tableList, route: `/restaurants/1/reserve?${new URLSearchParams({ reservedAt, peopleCount: '2' })}` })
  const form = f.page.locator('.reservation-time-form')
  await form.waitFor()
  await f.page.setViewportSize({ width, height: 844 })
  await f.page.evaluate(theme => { document.documentElement.dataset.theme = theme; scrollTo(0, 0) }, theme)
  const fits = locator => locator.evaluate(el => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.height >= 44 && b.bottom <= innerHeight })
  const mobile = width < 600
  check(await f.page.locator('h1').count(), 1, 'One booking page heading')
  if (mobile) {
    check(await fits(form.locator('[type=submit]')), true, 'Time CTA is visible at 844px')
    const toggle = f.page.locator('.booking-nav-toggle')
    if (width <= 520) {
      check(await f.page.locator('.site-nav').isVisible(), false, 'Booking navigation starts collapsed')
      await toggle.click()
    }
    check(await f.page.locator('.site-nav a').evaluateAll(links => links.length === 4 && links.every(link => link.getBoundingClientRect().width >= 44 && link.scrollWidth <= link.clientWidth && link.getBoundingClientRect().right <= innerWidth)), true, 'All four navigation labels fit')
    if (width <= 520) await toggle.click()
  }
  if (language === 'az' && mobile) await capture(f, `compact-time-${width}-${theme}`)
  if (theme === 'dark') f.state.deposit = 10
  await form.locator('[type=submit]').click()
  const cards = f.page.locator('.reservation-table-card')
  await cards.first().waitFor()
  await f.page.evaluate(() => scrollTo(0, 0))
  check(await cards.count(), 6, 'All six eligible tables are shown')
  check(await cards.first().locator('img').count(), 0, 'No empty media placeholder')
  check(await cards.nth(1).locator('img').count(), 1, 'Image remains on the pictured table')
  const choice = cards.first().locator('.reservation-table-card-action')
  await cards.first().locator('.table-panorama-entry').waitFor()
  if (mobile) check(await fits(choice), true, 'First table selection is fully visible at 844px')
  check(f.state.requests.some(request => request.path.includes('/panorama/')), false, 'Showing the panorama action does not prefetch media')
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  if (language === 'az' && mobile) await capture(f, `compact-tables-${width}-${theme}`)
  await choice.press('Enter')
  const review = f.page.locator('.reservation-booking-review')
  await review.waitFor()
  check(await f.page.locator('.reservation-step[aria-current="step"]').getAttribute('data-step'), '3')
  check(await review.locator('h2').evaluate(el => el === document.activeElement), true, 'Keyboard selection focuses inline review')
  check(await f.page.getByRole('dialog').count(), 0)
  check(bookingWrites(f).length, 0, 'Opening the review never creates a reservation')
  if (theme === 'dark') check(await review.getByText('10.00 AZN', { exact: true }).count(), 1)
  await review.locator('.reservation-review-products button').waitFor()
  checks++
  if (language === 'az' && mobile) await capture(f, `compact-review-${width}-${theme}`)
  await f.page.reload()
  await review.waitFor()
  check(await review.getByText('Masa-1', { exact: true }).count(), 1, 'Selected table survives refresh after availability read')
  await review.getByRole('button', { name: catalogs[language]['ui.bookingJourney.changeTable'], exact: true }).click()
  await choice.waitFor()
  check(await choice.evaluate(el => el === document.activeElement), true, 'Return focus remains on the selected table')
  check(bookingWrites(f).length, 0)
  await f.close()
}
try {
  for (const scenario of ['shortened', 'unchanged', 'same-instant', 'new-limit', 'no-longer-limited', 'products', 'both-changed', 'deposit-confirm', 'not-listed', 'read-fails', 'invalid-time']) await seatingRecheck(scenario)
  if (process.argv.includes('--seating-recheck-only')) {
    console.log(`PASS ${checks} seating recheck assertions; mocked HTTP/WS only`)
  } else {
  for (const language of ['az', 'en', 'ru']) await restaurantLocalTime(language)
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) await mobileBookingLayout(language, width, theme)
  for (const stage of ['availability', 'quote', 'posted', 'aba']) await staleReservationAttempt(stage)
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f); check(await f.page.getByRole('switch').isDisabled(), true); await f.page.getByText(f.t('notReady'), { exact: true }).waitFor(); check(await f.page.locator('.preselection-blockers li').count(), 3)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `unready-${language}-${width}-${theme}`) }
    check(writes(f).length, 0); await f.close()
    const r = await fixture({ language, initial: ready }); await loaded(r); await r.page.getByRole('switch').click(); await r.page.locator('.preselection-close-confirm').waitFor(); check(writes(r).length, 0); check(await r.page.getByRole('switch').isChecked(), true)
    check(await r.page.locator('.preselection-close-confirm h3').evaluate(el => document.activeElement === el), true)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await r.page.setViewportSize({ width, height: 1000 }); await r.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(r, `confirm-off-${language}-${width}-${theme}`) }
    await r.page.keyboard.press('Escape'); check(await r.page.locator('.preselection-close-confirm').count(), 0); check(await r.page.getByRole('switch').evaluate(el => document.activeElement === el), true)
    await r.page.getByRole('switch').click(); await r.page.getByRole('button', { name: r.t('cancel'), exact: true }).click(); check(writes(r).length, 0)
    await r.page.getByRole('switch').click(); await r.page.getByRole('button', { name: r.t('closeAction'), exact: true }).click(); await r.page.getByText(r.t('disabledSaved'), { exact: true }).waitFor(); check(writes(r).length, 1); check(writes(r)[0].body, { enabled: false, expectedVersion: 1 }); check(await r.page.getByRole('switch').isChecked(), false); await r.close()
  }
  for (const role of [1, 2, 4, 5, 6]) { const f = await fixture({ role }); await f.page.waitForTimeout(400); check(f.state.requests.filter(r => r.path.endsWith('/reservation-preselection')).length, 0, 'Role ' + role + ' cannot read manager settings'); await f.close() }
  { const f = await fixture({ route: target.replace('/1/', '/2/') }); await f.page.getByText(f.t('denied'), { exact: true }).waitFor(); check(f.state.requests.some(r => r.path.endsWith('/reservation-preselection')), false); await f.close() }
  { const f = await fixture({ globalRole: 2 }); await loaded(f); check(f.state.requests.find(r => r.path.endsWith('/reservation-preselection')).role, '3'); await f.close() }
  {
    const f = await fixture({ initial: { ...ready, enabled: false, canCreateSelection: false } }); await loaded(f); const held = f.hold(r => r.method === 'PUT'); await f.page.getByRole('switch').click(); await held.started.promise; check(await f.page.getByRole('switch').isDisabled(), true); check(await f.page.getByRole('switch').isChecked(), false, 'No optimistic success'); held.release.resolve(); await f.page.getByText(f.t('enabledSaved'), { exact: true }).waitFor(); check(writes(f).length, 1); await f.close()
  }
  for (const status of [409, 401, 403, 503]) {
    const f = await fixture({ initial: ready }); await loaded(f); f.state.putError = status; await f.page.getByRole('switch').click(); await f.page.getByRole('button', { name: f.t('closeAction'), exact: true }).click(); await f.page.getByText(f.t([401, 403].includes(status) ? 'denied' : status === 409 ? 'changed' : 'saveUncertain'), { exact: true }).waitFor(); check(writes(f).length, 1); check(await f.page.getByText(f.t('disabledSaved'), { exact: true }).count(), 0); await f.close()
  }
  {
    const f = await fixture({ initial: ready }); await loaded(f); f.state.lost = true; await f.page.getByRole('switch').click(); await f.page.getByRole('button', { name: f.t('closeAction'), exact: true }).click(); await f.page.getByText(f.t('saveUncertain'), { exact: true }).waitFor(); check(await f.page.getByRole('switch').isDisabled(), true); f.state.lost = false; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await f.page.locator('input[role=switch]:not(:checked)').waitFor(); check(await f.page.getByRole('switch').isChecked(), false); check(writes(f).length, 1, 'Unknown write reconciled by GET only'); await f.close()
  }
  for (const failure of [404, 503, 'malformed']) { const f = await fixture(); await loaded(f); if (failure === 'malformed') f.state.malformed = true; else f.state.getError = failure; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); check(await f.page.getByRole('switch').count(), 0); check(writes(f).length, 0); await f.close() }
  {
    const f = await fixture(); await loaded(f); const held = f.hold(r => r.method === 'GET' && r.path.endsWith('/reservation-preselection')); await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await held.started.promise
    await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').first().click(); f.state.setting = structuredClone(ready); await f.go(target); await loaded(f); held.release.resolve(); await f.page.waitForTimeout(200); check(await f.page.getByRole('switch').isChecked(), true, 'Profile ABA ignores old closed response'); await f.close()
  }
  {
    const f = await fixture({ initial: ready }); await loaded(f); const held = f.hold(r => r.method === 'PUT'); await f.page.getByRole('switch').click(); await f.page.getByRole('button', { name: f.t('closeAction'), exact: true }).click(); await held.started.promise
    await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '84'; f.state.role = 5; f.state.globalRole = 5; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Preselection', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(200)
    check(await f.page.locator('.preselection-settings-layout').count(), 0); check(await f.page.getByText(f.t('disabledSaved'), { exact: true }).count(), 0); check(await f.page.locator('.user-pill strong').textContent(), 'Fresh Preselection'); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ role: 5, language, route: '/restaurants/1/menu?reservedAt=' + encodeURIComponent(reservedAt) + '&peopleCount=2&tableId=1' }); await f.page.locator('.selection-product-choice').waitFor(); check(await f.page.locator('.selection-product-controls, input, textarea').count(), 0, 'Off capability keeps menu read-only'); check(await f.page.getByRole('heading', { name: f.t('menuTitle'), exact: true }).count(), 1)
    f.state.setting = structuredClone(ready); await f.page.reload(); await f.page.locator('.selection-product-choice').waitFor(); check(await f.page.locator('.selection-product-choice button').count(), 1, 'Ready enabled server capability exposes the persisted selection adapter')
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `menu-readonly-${language}-${width}-${theme}`) }
    check(f.state.requests.filter(r => r.method !== 'GET' && !r.path.includes('/user/') && !r.path.includes('/localization/')).length, 0); await f.close()
  }
  {
    const f = await fixture({ role: 5, route: '/restaurants/1/tables?reservedAt=' + encodeURIComponent(reservedAt) + '&peopleCount=2' }); await f.page.locator('.reservation-table-card').first().waitFor(); check(await f.page.locator('.reservation-step').count(), 3); check(await f.page.locator('.reservation-step strong').allTextContents(), ['Vaxt', 'Masa', 'Yekun'])
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); check(await f.page.locator('.reservation-stepper').evaluate(el => el.scrollWidth <= el.clientWidth), true, 'Three-step layout has no inner scrolling'); await capture(f, `tables-${width}-${theme}`) }
    await f.page.locator('.reservation-table-card-action').first().click(); await f.page.getByRole('heading', { name: catalogs.az['ui.bookingJourney.reviewBooking'], exact: true }).waitFor(); check(await f.page.getByRole('button', { name: 'Menyuya keç', exact: true }).count(), 0)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `reservation-confirm-${width}-${theme}`) }
    const create = f.page.getByRole('button', { name: f.t('reserveAction'), exact: true }); check(await create.isDisabled(), true, 'Limited seating consent retained'); await f.page.locator('.reservation-limited-seating-confirmation input').check(); await create.click(); await f.page.waitForURL(u => u.pathname === '/confirmation'); const posted = f.state.requests.find(r => r.path === '/api/v1/restaurants/1/reservations' && r.method === 'POST'); check(Boolean(posted), true); check('preselectionItems' in posted.body || 'items' in posted.body, false, 'Ordinary reservation has no selection/order payload'); await f.close()
  }
  {
    const f = await fixture({ role: 5, route: '/restaurants/1/tables?reservedAt=' + encodeURIComponent(reservedAt) + '&peopleCount=2' }); await f.page.locator('.reservation-table-card-action').first().click(); await f.page.locator('.reservation-limited-seating-confirmation input').check(); f.state.availabilityAllowed = false; await f.page.getByRole('button', { name: f.t('reserveAction'), exact: true }).click(); await f.page.locator('.reservation-availability-message.warning').first().waitFor(); check(f.state.requests.some(r => r.method === 'POST' && r.path.endsWith('/reservations')), false, 'Cutoff/availability is rechecked before ordinary create'); check(new URL(f.page.url()).pathname, '/restaurants/1/tables'); await f.close()
  }
  {
    const f = await fixture({ role: 5, route: '/restaurants/1/tables?reservedAt=' + encodeURIComponent(reservedAt) + '&peopleCount=2' })
    await f.page.locator('.reservation-table-card-action').first().click()
    const reserve = f.page.getByRole('button', { name: f.t('reserveAction'), exact: true })
    await f.page.locator('.reservation-limited-seating-confirmation input').check()
    f.state.deposit = 12
    await reserve.click()
    const depositReview = f.page.locator('dialog[aria-labelledby="reservation-deposit-review-title"]')
    await depositReview.getByText('12.00 AZN', { exact: true }).waitFor()
    const writes = () => f.state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/reservations'))
    check(writes().length, 0)
    await f.page.keyboard.press('Escape')
    await reserve.waitFor()
    check(await f.page.locator('.reservation-booking-review').getByText('12.00 AZN', { exact: true }).count(), 1)
    f.state.deposit = 15
    await reserve.click()
    await depositReview.getByText('15.00 AZN', { exact: true }).waitFor()
    await depositReview.locator('footer button').first().click()
    await f.page.waitForURL('**/confirmation?*')
    check(writes().map(r => r.body.expectedDepositAmount), [15])
    check(writes()[0].body.acceptsLimitedSeating, true)
    await f.close()
  }
  console.log(`PASS ${checks} preselection browser checks; ${screenshots} screenshots; mocked HTTP/WS only`)
  }
} finally { await browser.close() }
