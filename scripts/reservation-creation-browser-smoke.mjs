import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59992', dist = path.resolve('dist'), shots = path.join(dist, 'reservation-creation')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json'))]))
let checks = 0, screenshots = 0
const check = (a, b, m) => { assert.deepEqual(a, b, m); checks++ }, defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
const time = '2026-12-13T18:00:00+04:00', url = '/restaurants/1/menu?' + new URLSearchParams({ tableId: '7', peopleCount: '2', reservedAt: time })
async function fixture({ language = 'az', ready = true, enabled = true, free = false, missingMenu = false, seatingDeadline = null, route = url, packageBlocked = false } = {}) {
  const state = { user: '42', ready, enabled, deposit: 0, seatingDeadline, tableUnavailable: false, tableReads: 0, saved: null, canonical: null, posts: [], lookups: [], errors: [], loss: '', lookupStatus: 0, reject: '', badReceipt: false, badMoney: false, snapshotStatus: 0, hold: null }
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const json = (r, data) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) }), error = (r, status, code) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic' }) })
  const profile = () => ({ userId: state.user, name: 'QA', surname: state.user, roleId: 5, restaurantId: null, isActive: true, profiles: [], permissions: [] })
  const token = () => 'test.' + Buffer.from(JSON.stringify({ ...profile(), sessionId: 'fixture-' + state.user, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.test'
  const selection = () => ({ reservationId: 208, restaurantId: 1, revision: 1, active: true, mode: state.enabled ? 'edit' : 'reduceOnly', storageSupported: true, canCreateSelection: state.enabled && state.ready, canConvertToOrder: false, maxNoteLength: 500, readOnlyReasonCode: null, updatedAt: '2026-12-13T10:00:00Z', calculableTotal: free ? 0 : 6, items: [{ itemId: 1, name: 'Meal', quantity: 2, note: state.canonical?.preselectionItems[0].note || null, initialUnitPrice: free ? 0 : 3, excluded: false, lineAmount: free ? 0 : 6 }] })
  const receipt = () => ({ reservationId: 208, restaurantId: 1, revision: 1, requestId: state.canonical.preselectionRequestId })
  await context.addInitScript(language => localStorage.setItem('ecafe.language', language), language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async r => {
    const req = r.request(), u = new URL(req.url()), p = u.pathname
    if (u.origin !== origin) return r.abort()
    if (p === '/hubs/user-events/negotiate') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return r.fulfill({ status: 404 }); return r.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }) }
    if (/\/user\/(refresh|login)$/.test(p)) return json(r, { accessToken: token() })
    if (p.endsWith('/profile')) return json(r, profile())
    if (p.includes('/localization/preference')) return json(r, { language })
    if (p.includes('/localization/dictionaries/')) return json(r, { language, version: 'mock', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(r, { roleId: 5, restaurantId: null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(r, { items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(r, { count: 0 })
    if (p.endsWith('/reservation-preselection')) return json(r, { restaurantId: 1, enabled: !packageBlocked && state.enabled && state.ready, ready: state.ready, canCreateSelection: !packageBlocked && state.enabled && state.ready, existingSelectionSupported: packageBlocked || state.ready, unavailableReasonCode: packageBlocked ? 'PackageModuleUnavailable' : state.ready ? null : 'PreselectionFlowNotReady' })
    if (p.endsWith('/restaurants/1/menu')) return json(r, [{ id: 1, name: 'Meals', items: [{ id: 1, name: 'Meal', basePrice: free ? 0 : 3, fileUrl: null, description: 'Local' }, { id: 2, name: 'Soup', basePrice: 2, fileUrl: null }] }])
    if (p.endsWith('/tables/availability')) {
      state.tableReads++
      const tables = state.tableUnavailable
        ? [{ id: 8, name: 'Other table', capacity: 4, isAvailable: true }]
        : [{ id: 7, name: 'Table 7', capacity: 4, isAvailable: true, mustVacateAt: state.seatingDeadline }]
      return json(r, { reservedAt: time, restaurantTimeZone: 'Asia/Baku', isRestaurantOpen: true, isReservationArrivalAllowed: true, hasAvailableTable: true, depositAmount: state.deposit, tables })
    }
    if (p === '/api/v1/restaurants/1/reservations' && req.method() === 'POST') {
      const body = req.postDataJSON(); state.posts.push(body)
      if (state.hold) { const h = state.hold; state.hold = null; h.started.resolve(); await h.release.promise }
      if (state.reject) return error(r, 409, state.reject)
      if (state.loss === 'before') return r.abort('failed')
      if (!state.saved) { state.saved = true; state.canonical = structuredClone(body) }
      if (state.loss === 'after') return r.abort('failed')
      return json(r, { id: 208, restaurantId: 1, preselectionRequestId: state.badReceipt ? crypto.randomUUID() : state.canonical.preselectionRequestId, preselectionRevision: 1 })
    }
    if (p.includes('/preselection-requests/')) {
      state.lookups.push(p.split('/').at(-1))
      return state.lookupStatus ? error(r, state.lookupStatus, 'Unavailable') : state.saved ? json(r, receipt()) : error(r, 404, 'PreselectionRequestNotFound')
    }
    if (p === '/api/v1/reservations/208/preselection') {
      if (state.snapshotStatus) return error(r, state.snapshotStatus, 'SnapshotUnavailable')
      const snapshot = selection()
      if (state.badMoney) { snapshot.items[0].initialUnitPrice = 1.001; snapshot.items[0].lineAmount = 2.002; snapshot.calculableTotal = 2.002 }
      return json(r, snapshot)
    }
    if (p === '/api/v1/public/reservations/208') return json(r, { id: 208, restaurantId: 1, tableId: 7, tableName: 'Table 7', restaurantName: 'Local restaurant', reservedAt: time, noShowDeadlineAt: time, peopleCount: 2, statusId: 1004, depositAmount: 0, timeZone: 'Asia/Baku' })
    if (p.endsWith('/history')) return json(r, { items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.includes('/arrival-offer') || p.includes('/order-conversion') || p.endsWith('/late-arrival')) return error(r, 404, 'NotFound')
    return json(r, [])
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => state.errors.push(e.message)); await page.goto(origin + route)
  const tr = key => catalogs[language]['ui.reservationCreate.' + key]
  if (route === url) {
    if (ready && enabled && !packageBlocked) await page.locator('.selection-product-choice').first().waitFor()
    else await page.getByRole('link', { name: catalogs[language]['ui.preselection.menuTitle'], exact: true }).waitFor()
  }
  return { page, state, context, tr, async second() { const page = await context.newPage(); page.setDefaultTimeout(10000); await page.goto(origin + url); await page.locator('.selection-product-choice').first().waitFor(); return page }, async close() { await context.close(); check(state.errors, []) } }
}
async function draft(f, page = f.page) { const p = page.locator('[data-product-id="1"]'); await p.getByRole('button', { name: f.tr('add'), exact: true }).click(); await p.getByRole('button').nth(1).click(); await p.locator('textarea').fill('  <script>plain text</script>  ') }
async function review(f, page = f.page) { await page.getByRole('button', { name: f.tr('review'), exact: true }).click(); await page.locator('.selection-create-review h2').waitFor() }
async function save(f, page = f.page) { await review(f, page); await page.getByRole('button', { name: f.tr('save'), exact: true }).click() }
async function capture(f, name) {
  await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
  check((await f.page.locator('main').innerText()).includes('ui.reservationCreate.'), false)
  const actions = f.page.locator('.selection-create-actions > .ui-button')
  if (await actions.count() === 2) {
    const [primary, secondary] = await actions.evaluateAll(items => items.map(item => { const r = item.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, fits: item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1 } }))
    check(Math.abs(primary.x - secondary.x) < 1 && Math.abs(primary.width - secondary.width) < 1, true, 'Summary actions have matching full-width alignment')
    check(Math.abs(primary.height - secondary.height) < 1 && primary.height >= 48, true, 'Summary actions have matching accessible heights')
    check(secondary.y - (primary.y + primary.height) >= 10, true, 'Summary actions have visible vertical spacing')
    check(primary.fits && secondary.fits, true, 'Localized button labels fit without clipping')
  }
}
try {
  for (const width of [320, 390]) {
    const route = '/restaurants/1/tables?' + new URLSearchParams({ reviewTable: '7', peopleCount: '2', reservedAt: time })
    const f = await fixture({ route, packageBlocked: true })
    await f.page.setViewportSize({ width, height: 844 })
    await f.page.locator('.reservation-review-submit').waitFor()
    check(await f.page.locator('#reservation-choose-products').count(), 0, 'Unavailable preselection is not offered')
    check(await f.page.locator('.reservation-review-submit').isEnabled(), true, 'Ordinary reservation remains available')
    check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    check(f.state.posts.length, 0)
    await f.close()
  }
  {
    const route = '/restaurants/1/tables?' + new URLSearchParams({ reviewTable: '7', peopleCount: '2', reservedAt: time })
    const f = await fixture({ route })
    const { page } = f
    await page.setViewportSize({ width: 393, height: 852 })
    const open = page.locator('#reservation-choose-products'), dialog = page.locator('.reservation-product-dialog[open]')
    await open.click()
    await draft(f)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    check(f.state.posts.length, 0, 'Closing the modal with a draft only changes navigation')
    await open.click()
    check(await dialog.locator('[data-product-id="1"] textarea').inputValue(), '  <script>plain text</script>  ')
    f.state.loss = 'after'
    f.state.snapshotStatus = 503
    await save(f)
    const lookup = page.getByRole('button', { name: f.tr('check'), exact: true })
    await lookup.waitFor()
    const requestId = f.state.posts[0].preselectionRequestId
    await dialog.locator('header button').click()
    await dialog.waitFor({ state: 'detached' })
    const recoverySnapshot = page.waitForResponse(response => response.url().endsWith('/reservations/208/preselection') && response.status() === 503)
    await page.locator('.reservation-review-submit').click()
    await Promise.all([page.waitForURL('**/restaurants/1/menu?*'), recoverySnapshot])
    await lookup.waitFor()
    check(f.state.posts.length, 1, 'The separate reserve button routes to existing recovery instead of creating a second reservation')
    check(f.state.lookups, [requestId])
    f.state.snapshotStatus = 0
    await lookup.click()
    await page.waitForURL('**/confirmation?reservationId=208')
    check(f.state.posts.length, 1)
    check(f.state.lookups, [requestId, requestId], 'All receipt checks retain the original UUID')
    await f.close()
  }
  for (const reloadBeforeCheck of [false, true]) {
    const route = '/restaurants/1/tables?' + new URLSearchParams({ reviewTable: '7', peopleCount: '2', reservedAt: time })
    const f = await fixture({ route })
    const { page, state } = f
    try {
      await page.setViewportSize({ width: 390, height: 844 })
      const dialog = page.locator('.reservation-product-dialog[open]')
      await page.locator('#reservation-choose-products').click()
      await draft(f)
      state.loss = 'after'
      state.snapshotStatus = 503
      await save(f)
      await dialog.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
      const requestId = state.posts[0].preselectionRequestId
      await dialog.locator('header button').click()
      await dialog.waitFor({ state: 'detached' })
      state.tableUnavailable = true
      state.lookupStatus = 404
      if (reloadBeforeCheck) {
        await page.reload()
        await page.getByRole('heading', { name: 'Other table', exact: true }).waitFor()
      }
      const readsBeforeCheck = state.tableReads
      const checkResult = page.getByRole('button', { name: f.tr('check'), exact: true })
      const lookupResponse = page.waitForResponse(response => response.url().endsWith('/preselection-requests/' + requestId) && response.status() === 404, { timeout: 6000 })
      const startRecovery = reloadBeforeCheck ? checkResult : page.locator('.reservation-review-submit')
      await Promise.all([startRecovery.click({ timeout: 4000 }), lookupResponse, page.waitForURL('**/restaurants/1/menu?*', { timeout: 6000 })])
      await checkResult.waitFor({ timeout: 4000 })
      check(state.lookups, [requestId], 'A missing table does not prevent the original UUID lookup')
      check(state.tableReads, readsBeforeCheck, 'Receipt recovery does not depend on a fresh table quote')
      check(state.posts.length, 1)
      check(await page.getByRole('button', { name: f.tr('retry'), exact: true }).count(), 0, '404 in lookup-only mode does not offer a POST')
      check(await page.locator('[data-product-id]').count(), 0, 'Recovery does not expose the product creation form')
      if (reloadBeforeCheck) {
        const replacement = crypto.randomUUID()
        const pointerKey = await page.evaluate(({ requestId, replacement }) => {
          const key = Object.keys(localStorage).find(key => key.startsWith('ecafe.reservation-selection-create.v1:') && localStorage.getItem(key) === requestId)
          if (!key) throw new Error('Expected stored booking pointer')
          localStorage.setItem(key, replacement)
          return key
        }, { requestId, replacement })
        await checkResult.click()
        check(state.lookups, [requestId], 'The open recovery page cannot adopt a replacement UUID')
        check(await page.evaluate(key => localStorage.getItem(key), pointerKey), replacement)
        await page.evaluate(({ pointerKey, requestId }) => localStorage.setItem(pointerKey, requestId), { pointerKey, requestId })
      }
      state.lookupStatus = 0
      state.snapshotStatus = 0
      await checkResult.click()
      await page.waitForURL('**/confirmation?reservationId=208')
      check(state.lookups, [requestId, requestId])
      check(state.posts.length, 1)
    } finally {
      await f.close()
    }
  }
  {
    const f = await fixture(); await draft(f); f.state.snapshotStatus = 404; await save(f)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    const missingSnapshot = f.page.waitForResponse(response => response.url().endsWith('/reservations/208/preselection') && response.status() === 404)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await missingSnapshot
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.getByRole('button', { name: f.tr('retry'), exact: true }).count(), 0, 'A found UUID plus snapshot404 is not a missing creation')
    check(f.state.posts.length, 1); check(new URL(f.page.url()).pathname, '/restaurants/1/menu')
    f.state.snapshotStatus = 0; await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); check(await f.page.getByRole('button', { name: f.tr('review'), exact: true }).isDisabled(), true)
    await capture(f, `empty-${language}`)
    await draft(f); check(await f.page.locator('[data-product-id="1"] textarea').inputValue(), '  <script>plain text</script>  ')
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `draft-${language}-${width}-${theme}`) }
    await review(f); check(await f.page.locator('.selection-create-review h2').evaluate(e => document.activeElement === e), true); await f.page.keyboard.press('Escape'); check(await f.page.locator('.selection-create-review').count(), 0); check(f.state.posts.length, 0)
    await save(f); await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); check(f.state.posts[0].preselectionItems, [{ itemId: 1, quantity: 2, note: '<script>plain text</script>' }]); check('price' in f.state.posts[0], false); await f.close()
  }
  for (const loss of ['before', 'after']) {
    const f = await fixture(); await draft(f); f.state.loss = loss; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); check(f.state.posts.length, 1)
    const body = structuredClone(f.state.posts[0]); await f.page.reload(); f.state.loss = ''
    if (loss === 'before') { await f.page.getByRole('button', { name: f.tr('retry'), exact: true }).click() }
    await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, loss === 'before' ? 2 : 1); check(f.state.posts.at(-1), body); await f.close()
  }
  {
    const f = await fixture(); await draft(f); f.state.loss = 'before'; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); f.state.lookupStatus = 503; await f.page.reload(); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); check(await f.page.getByRole('button', { name: f.tr('retry'), exact: true }).count(), 0); check(f.state.posts.length, 1); await f.close()
  }
  {
    const f = await fixture(); await draft(f); f.state.loss = 'before'; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    await f.page.evaluate(time => { history.pushState({}, '', '/restaurants/1/tables?' + new URLSearchParams({ reservedAt: time, peopleCount: '2' })); dispatchEvent(new PopStateEvent('popstate')) }, time)
    await f.page.locator('.reservation-table-card-action').click()
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.waitForURL('**/restaurants/1/menu?*'); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); check(f.state.posts.length, 1, 'An uncertain selection cannot be bypassed by ordinary reservation'); await f.close()
  }
  for (const reject of ['PreselectionDisabled', 'PreselectionRequestConflict']) {
    const f = await fixture(); await draft(f); f.state.reject = reject; await save(f); await f.page.getByText(f.tr(reject === 'PreselectionDisabled' ? 'disabled' : 'keyConflict'), { exact: true }).first().waitFor(); check(new URL(f.page.url()).pathname, '/restaurants/1/menu'); check(f.state.posts.length, 1); check(await f.page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.endsWith(':draft')).some(([, value]) => JSON.parse(value)[0]?.note === '  <script>plain text</script>  ')), true); await f.close()
  }
  {
    const f = await fixture(); await draft(f); f.state.badMoney = true; await save(f)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(new URL(f.page.url()).pathname, '/restaurants/1/menu'); check(f.state.posts.length, 1)
    f.state.badMoney = false; await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); await f.close()
  }
  {
    const f = await fixture(); await draft(f); f.state.badReceipt = true; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); check(new URL(f.page.url()).pathname, '/restaurants/1/menu'); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click(); await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); await f.close()
  }
  {
    const f = await fixture(); await draft(f); const second = await f.second(); await review(f); f.state.hold = { started: defer(), release: defer() }; const hold = f.state.hold
    await f.page.getByRole('button', { name: f.tr('save'), exact: true }).evaluate(e => { e.click(); e.click() }); await hold.started.promise
    await second.getByRole('button', { name: f.tr('check'), exact: true }).waitFor(); check(f.state.posts.length, 1); hold.release.resolve(); await f.page.waitForURL('**/confirmation?reservationId=208'); await second.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); await f.close()
  }
  {
    const f = await fixture(); await draft(f); await review(f); f.state.deposit = 10; await f.page.getByRole('button', { name: f.tr('save'), exact: true }).click(); await f.page.getByText(f.tr('termsChanged'), { exact: true }).waitFor(); check(f.state.posts.length, 0); await f.close()
  }
  for (const change of ['same-instant', 'shortened']) {
    const f = await fixture({ seatingDeadline: '2026-12-13T15:00:00Z' })
    await draft(f); await review(f)
    const consent = f.page.locator('.selection-limited-consent'), save = f.page.getByRole('button', { name: f.tr('save'), exact: true })
    await consent.locator('input').check()
    f.state.seatingDeadline = change === 'same-instant' ? '2026-12-13T19:00:00+04:00' : '2026-12-13T14:30:00Z'
    await save.click()
    if (change === 'shortened') {
      await f.page.getByText(f.tr('termsChanged'), { exact: true }).waitFor()
      check(f.state.posts.length, 0, 'Product selection does not write with old seating terms')
      await review(f)
      check((await consent.innerText()).includes('18:30'), true)
      check(await consent.locator('input').isChecked(), false)
      check(await save.isDisabled(), true)
      await consent.locator('input').check()
      await save.click()
    }
    await f.page.waitForURL('**/confirmation?reservationId=208')
    check(f.state.posts.map(r => r.acceptsLimitedSeating), [true])
    await f.close()
  }
  for (const options of [{ ready: false }, { enabled: false }]) { const f = await fixture(options); check(await f.page.locator('.selection-product-choice button,textarea').count(), 0); check(f.state.posts.length, 0); await f.close() }
  {
    const f = await fixture(); await draft(f); await review(f); f.state.enabled = false; await f.page.getByRole('button', { name: f.tr('save'), exact: true }).click(); await f.page.getByText(f.tr('disabled'), { exact: true }).first().waitFor(); check(f.state.posts.length, 0, 'A stale enabled view cannot create after the live setting is off'); await f.close()
  }
  {
    const f = await fixture(); await draft(f); await review(f); f.state.hold = { started: defer(), release: defer() }; const hold = f.state.hold
    await f.page.getByRole('button', { name: f.tr('save'), exact: true }).click(); await hold.started.promise
    await f.page.evaluate(() => { history.pushState({}, '', '/login'); dispatchEvent(new PopStateEvent('popstate')) })
    await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '84'; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('QA 84', { exact: true }).waitFor()
    hold.release.resolve(); await f.page.waitForTimeout(150); check(new URL(f.page.url()).pathname === '/confirmation', false, 'Old completion cannot navigate a new login'); check(await f.page.locator('.user-pill strong').innerText(), 'QA 84'); await f.close()
  }
  { const f = await fixture({ free: true }); await draft(f); await save(f); await f.page.waitForURL('**/confirmation?reservationId=208'); check(f.state.posts.length, 1); await f.close() }
  console.log(`PASS ${checks} creation browser checks; ${screenshots} screenshots; mocked HTTP/WS only`)
} finally { await browser.close() }
