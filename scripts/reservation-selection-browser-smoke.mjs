import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const origin = 'https://selection.test', dist = path.resolve('dist'), shots = path.join(dist, 'reservation-selection')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`))]))
let checks = 0, screenshots = 0
const check = (a, b, message) => { assert.deepEqual(a, b, message); checks++ }
const defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise } }
const snapshot = () => ({ reservationId: 208, restaurantId: 1, revision: 3, active: true, mode: 'reduceOnly', readOnlyReasonCode: null, maxNoteLength: 500, storageSupported: true, canCreateSelection: false, canConvertToOrder: false, updatedAt: '2026-12-09T10:00:00Z', calculableTotal: 22.5, items: [{ itemId: 1, name: 'Latte', quantity: 3, initialUnitPrice: 7.5, lineAmount: 22.5, note: 'Az şəkərli <img src=x onerror=alert(1)>', excluded: false }, { itemId: 2, name: 'Cake', quantity: 1, initialUnitPrice: 9, lineAmount: null, note: 'Special <script>window.hacked=true</script>', excluded: true }] })
async function fixture({ language = 'az', role = 5, globalRole = role, mode = 'reduceOnly', revision = 3, readError = 0, badIdentity = false, additions = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const state = { user: '42', role, globalRole, restaurant: 1, selection: { ...snapshot(), mode, revision }, requests: [], errors: [], holds: [], receipts: new Map(), lost: false, failBefore: false, readError, putError: 0, putCode: 'PreselectionRevisionConflict', conflictingReceipt: false, invalidAppliedRevision: false, invalidRecoveredRevision: false, badIdentity, profiles: [1, 2], sockets: [] }
  state.selection.canCreateSelection = additions
  if (!revision) Object.assign(state.selection, { mode: 'readOnly', items: [], calculableTotal: 0, updatedAt: null })
  const profile = () => ({ userId: state.user, name: state.user === '84' ? 'Fresh' : 'QA', surname: 'Selection', roleId: state.globalRole, restaurantId: state.role === 5 ? null : state.restaurant, isActive: true, profiles: state.role === 5 ? [] : state.profiles.map(restaurantId => ({ restaurantId, restaurantName: 'Local restaurant ' + restaurantId, roleId: state.role, roleName: 'QA', isActive: true })), permissions: ['ManageReservations', 'ViewRestaurantInfo'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-selection-' + state.user, sessionVersion: 1, exp: Date.parse('2026-12-10T12:00:00Z') / 1000 })).toString('base64url') + '.synthetic'
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (role !== 5) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { state.sockets.push(socket); socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }) })
  const ping = setInterval(() => { for (const socket of state.sockets) { try { socket.send('{"type":6}\x1e') } catch {} } }, 5000)
  const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  const error = (route, status, code = 'AccessDenied') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic error' }) })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fake', connectionToken: 'fake', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 }); return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }) }
    const record = { path: p, method: req.method(), body: req.postDataJSON(), role: req.headers()['x-active-role-id'], scope: req.headers()['x-active-restaurant-id'], user: state.user, query: url.searchParams.toString() }; state.requests.push(record)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) return json(route, { language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'mock', fallbackLanguage: 'az', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(record.role) || role, restaurantId: Number(record.scope) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p.endsWith('/restaurants/1/menu')) return json(route, [{ id: 1, name: 'Meals', items: [{ id: 3, name: 'Soup', basePrice: 4, fileUrl: null }] }])
    if (p.endsWith('/late-arrival')) return json(route, { canRequest: false, arrivalChoices: [], timeZone: 'Asia/Baku', offer: null })
    if (p.includes('/arrival-offer') || p.includes('/order-conversion')) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'NotFound' }) })
    if (p.includes('/preselection')) {
      const held = state.holds.find(h => !h.used && h.match(record)), old = structuredClone(state.selection)
      if (held) { held.used = true; held.started.resolve(); await held.release.promise }
      if (p.includes('/requests/')) { const receipt = state.receipts.get(p.split('/').at(-1)); return receipt ? json(route, { ...receipt, appliedRevision: receipt.appliedRevision - (state.invalidRecoveredRevision ? 1 : 0), selection: state.selection }) : error(route, 404, 'PreselectionRequestNotFound') }
      if (p.endsWith('/history')) { const page = Number(url.searchParams.get('pageIndex')); return json(route, { items: [{ revision: page === 1 ? 3 : 1, requestId: '42f570e0-2fae-4cc2-8a13-975dc3851e17', changedAt: '2026-12-09T10:00:00Z', items: snapshot().items.map(({ itemId, name, initialUnitPrice, quantity, note }) => ({ itemId, name, initialUnitPrice, quantity, note })) }], pageIndex: page, totalPages: 2, totalCount: 21, hasPreviousPage: page > 1, hasNextPage: page < 2 }) }
      if (state.user !== '42' || state.restaurant !== 1) return error(route, 403)
      if (req.method() === 'GET') return state.readError ? error(route, state.readError) : json(route, state.badIdentity ? { ...old, restaurantId: 99 } : old)
      if (record.method !== 'PUT' || record.role && record.role !== '5') return error(route, 403)
      if (state.putError) {
        if (state.conflictingReceipt) {
          state.selection.revision = record.body.expectedRevision + 1
          state.receipts.set(record.body.requestId, { requestId: record.body.requestId, appliedRevision: state.selection.revision, selection: structuredClone(state.selection) })
        }
        return error(route, state.putError, state.putCode)
      }
      if (state.failBefore) return route.abort('failed')
      const b = record.body, prior = state.receipts.get(b.requestId)
      if (prior) return json(route, { ...prior, selection: state.selection })
      if (b.expectedRevision !== state.selection.revision) return error(route, 409, 'PreselectionRevisionConflict')
      state.selection.items = b.items.map(d => { const l = state.selection.items.find(l => l.itemId === d.itemId) || { name: 'Soup', initialUnitPrice: 4, excluded: false }; return { ...l, ...d, lineAmount: l.excluded ? null : l.initialUnitPrice * d.quantity } })
      state.selection.revision++; state.selection.updatedAt = '2026-12-09T10:01:00Z'; state.selection.calculableTotal = state.selection.items.reduce((n, l) => n + (l.lineAmount || 0), 0)
      const receipt = { requestId: b.requestId, appliedRevision: state.selection.revision, selection: structuredClone(state.selection) }; state.receipts.set(b.requestId, receipt)
      return state.lost ? route.abort('failed') : json(route, state.invalidAppliedRevision ? { ...receipt, appliedRevision: b.expectedRevision } : receipt)
    }
    if (p === '/api/v1/public/reservations/208' || p === '/api/v1/restaurants/1/reservations/208') return json(route, { id: 208, restaurantId: 1, tableId: 1, tableName: 'Table-1', restaurantName: 'Local restaurant', reservedAt: '2026-12-10T14:00:00Z', noShowDeadlineAt: '2026-12-10T14:15:00Z', peopleCount: 2, statusId: 1004, status: 'Confirmed', depositAmount: 10, timeZone: 'Asia/Baku' })
    if (p.endsWith('/history')) return json(route, { items: [] })
    return json(route, null)
  })
  const prepare = async page => { page.setDefaultTimeout(10000); await page.clock.setFixedTime(new Date('2026-12-09T10:00:00Z')); page.on('pageerror', e => state.errors.push(e.message)) }
  const route = role === 5 ? '/confirmation?reservationId=208' : '/admin/reservations/208?restaurantId=1'
  const page = await context.newPage(); await prepare(page); await page.goto(origin + route)
  return { page, context, state, t: key => catalogs[language]['ui.reservationSelection.' + key],
    hold(match) { const h = { match, used: false, started: defer(), release: defer() }; state.holds.push(h); return h },
    async go(url) { await page.evaluate(url => { history.pushState({}, '', url); dispatchEvent(new PopStateEvent('popstate')) }, url) },
    async secondPage() { const page = await context.newPage(); await prepare(page); await page.goto(origin + route); return page },
    async close() { for (const h of state.holds) h.release.resolve(); clearInterval(ping); await context.close(); check(state.errors, []); check(state.requests.filter(r => r.method !== 'GET' && !/preselection$|user\/(refresh|login|logout)|localization/.test(r.path)), [], 'No unrelated mutation') },
  }
}
const section = p => p.locator('.reservation-selection')
async function loaded(f, page = f.page) { try { await section(page).getByRole('heading', { name: f.t('title'), exact: true }).waitFor() } catch (e) { console.log(JSON.stringify({ errors: f.state.errors, requests: f.state.requests, body: (await page.locator('body').innerText()).slice(0, 4000) })); await page.screenshot({ path: path.join(shots, 'failure.png'), fullPage: true }); throw e } }
const writes = f => f.state.requests.filter(r => r.method === 'PUT' && r.path.endsWith('/preselection'))
async function edit(f, page = f.page) { await section(page).getByRole('button', { name: f.t('edit'), exact: true }).click() }
async function reduce(f, page = f.page) { await section(page).getByRole('button', { name: catalogs.az['ui.reservationSelection.quantityDecrease'].replace('{{name}}', 'Latte'), exact: true }).click() }
async function capture(f, name) { await f.page.evaluate(() => scrollTo(0, 0)); await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++; check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No page overflow'); check(await section(f.page).evaluate(e => e.scrollWidth <= e.clientWidth + 1), true, 'No selection overflow') }
try {
  {
    const f = await fixture({ mode: 'edit', additions: true })
    try {
      const within = section(f.page)
      const archive = within.locator('[data-selection-draft-archive]')
      const row = id => archive.locator(`[data-item-id="${id}"]`)
      const pointer = () => f.page.evaluate(() => localStorage.getItem('ecafe.selection.v1:42:1:208'))
      const body = () => f.page.evaluate(() => JSON.parse(sessionStorage.getItem('ecafe.selection.v1:42:1:208:synthetic-selection-42')))
      const saved = structuredClone(f.state.selection.items)
      const existingNote = 'Draft update to the existing item'
      const newNote = 'Draft note for the new item'
      await loaded(f); await edit(f); await reduce(f)
      await within.locator('[data-item-id="1"] textarea').fill(existingNote)
      await within.locator('[data-product-id="3"] button').click()
      await within.locator('[data-item-id="3"] textarea').fill(newNote)
      await within.locator('[data-item-id="3"] .selection-quantity button').last().click()
      f.state.putError = 409; f.state.putCode = 5213; f.state.readError = 503
      await within.getByRole('button', { name: f.t('save'), exact: true }).click()
      await within.getByRole('button', { name: f.t('check'), exact: true }).waitFor()
      const original = writes(f)[0].body
      await f.page.reload()
      const refresh = f.page.getByRole('button', { name: f.t('refresh'), exact: true })
      await refresh.waitFor()
      check(await pointer(), original.requestId)
      check(await body(), original)

      f.state.readError = 0
      Object.assign(f.state.selection, { mode: 'readOnly', canCreateSelection: false, readOnlyReasonCode: 'PackageModuleUnavailable' })
      const second = await f.secondPage(); await loaded(f, second)
      await section(second).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
      check(await pointer(), original.requestId, 'A tab without the body cannot discard the shared request')
      check(await section(second).locator('[data-selection-draft-archive]').count(), 0)

      await f.page.evaluate(() => {
        const original = Storage.prototype.setItem
        window.restoreArchiveWrite = () => { Storage.prototype.setItem = original }
        Storage.prototype.setItem = function (key, value) {
          if (this === sessionStorage && key.startsWith('ecafe.selection.archive.v1:')) throw new DOMException('Fixture quota', 'QuotaExceededError')
          return original.call(this, key, value)
        }
      })
      await refresh.click()
      await within.getByText(f.t('readonlyHint'), { exact: true }).waitFor()
      const checkResult = within.getByRole('button', { name: f.t('check'), exact: true })
      await checkResult.waitFor()
      check(await pointer(), original.requestId, 'Archive failure keeps the recovery pointer')
      check(await body(), original, 'Archive failure keeps the exact submitted body')
      check(await archive.count(), 0)
      check(await within.getByRole('button', { name: f.t('retry'), exact: true }).count(), 0)
      await f.page.evaluate(() => window.restoreArchiveWrite())
      await checkResult.click()
      await archive.waitFor()
      check(await archive.getByText(newNote, { exact: false }).count(), 1, 'The submitted draft is archived even after reload')
      check(await row(1).textContent().then(s => s.includes('Latte × 2') && s.includes(existingNote)), true)
      check(await row(3).textContent().then(s => s.includes('#3 × 2') && s.includes(newNote)), true)
      check(await archive.locator('button, input, textarea').count(), 0)
      check(await within.locator('.selection-layout').getByText(existingNote).count(), 0, 'Confirmed selection is separate from the archive')
      check(await pointer(), null)
      check(await body(), null)
      await f.page.reload(); await archive.waitFor()
      check(await archive.getByText(newNote, { exact: false }).count(), 1)
      check(await section(second).locator('[data-selection-draft-archive]').count(), 0)
      await within.getByRole('button', { name: f.t('history'), exact: true }).click()
      await within.locator('.selection-history').waitFor()
      check(f.state.selection.items, saved)
      check(writes(f).length, 1)
    } finally { await f.close() }
  }
  {
    const f = await fixture()
    try {
      await loaded(f); await edit(f); await reduce(f)
      const within = section(f.page)
      const checkResult = within.getByRole('button', { name: f.t('check'), exact: true })
      const retry = within.getByRole('button', { name: f.t('retry'), exact: true })
      const pointer = () => f.page.evaluate(() => localStorage.getItem('ecafe.selection.v1:42:1:208'))
      const receiptLookup = () => f.page.waitForResponse(r => r.status() === 404 && r.url().includes('/preselection/requests/'))
      f.state.putError = 409; f.state.putCode = 5213; f.state.readError = 503
      const firstRefresh = f.page.waitForResponse(r => r.status() === 503 && r.url().endsWith('/preselection'))
      await within.getByRole('button', { name: f.t('save'), exact: true }).click()
      await firstRefresh; await checkResult.waitFor()
      const original = writes(f)[0].body
      let lookup = receiptLookup()
      await checkResult.click(); await lookup; await checkResult.waitFor()
      check(await retry.count(), 0, 'A failed current read cannot undo a known package rejection')
      check(await pointer(), original.requestId)
      check(writes(f).length, 1, 'Checking the receipt never sends another PUT')
      await within.getByRole('button', { name: f.t('history'), exact: true }).click()
      await within.locator('.selection-history').waitFor()

      await f.page.reload()
      const refresh = f.page.getByRole('button', { name: f.t('refresh'), exact: true })
      await refresh.waitFor()
      lookup = receiptLookup()
      await refresh.click(); await lookup; await refresh.waitFor()
      check(await retry.count(), 0, 'The write stays blocked across reload')
      check(await pointer(), original.requestId)
      f.state.readError = 0; f.state.putError = 0
      await refresh.click(); await retry.waitFor()
      check(writes(f).length, 1, 'Restored rights do not automatically replay the intent')

      f.state.readError = 503
      const deniedRefresh = f.page.waitForResponse(r => r.status() === 503 && r.url().endsWith('/preselection'))
      await retry.click(); await deniedRefresh; await checkResult.waitFor()
      check(await retry.count(), 0, 'A retry click revalidates a formerly restored permission')
      check(writes(f).length, 1)
      f.state.readError = 0
      await checkResult.click(); await retry.waitFor()
      await retry.click(); await within.getByText(f.t('success'), { exact: true }).waitFor()
      check(writes(f).length, 2)
      check(writes(f)[1].body, original, 'Only an explicit, revalidated retry sends the original UUID and body')
      check(await pointer(), null)
    } finally { await f.close() }
  }
  {
    const f = await fixture({ mode: 'edit', additions: true })
    try {
      await loaded(f); await edit(f)
      const within = section(f.page)
      await within.locator('[data-product-id="3"] button').click()
      await within.locator('[data-item-id="3"] textarea').fill('Keep the original draft')
      f.state.putError = 409; f.state.putCode = 'PackageModuleUnavailable'; f.state.readError = 503
      await within.getByRole('button', { name: f.t('save'), exact: true }).click()
      const checkResult = within.getByRole('button', { name: f.t('check'), exact: true })
      await checkResult.waitFor()
      f.state.readError = 0; f.state.putError = 0; f.state.selection.revision++
      await checkResult.click()
      await within.locator('.selection-comparison').getByText('Keep the original draft', { exact: false }).waitFor()
      check(await within.getByRole('button', { name: f.t('retry'), exact: true }).count(), 0)
      check(writes(f).length, 1, 'Restored rights with a newer revision require explicit conflict review')
    } finally { await f.close() }
  }
  {
    const f = await fixture({ mode: 'edit', additions: true }); await loaded(f); await edit(f)
    await f.page.setViewportSize({ width: 390, height: 844 })
    await section(f.page).locator('[data-product-id="3"] button').click()
    await section(f.page).locator('[data-item-id="3"] textarea').fill('Unsaved package draft')
    const saved = structuredClone(f.state.selection.items)
    Object.assign(f.state.selection, { mode: 'readOnly', canCreateSelection: false, readOnlyReasonCode: 'PackageModuleUnavailable' })
    f.state.putError = 409; f.state.putCode = 'PackageModuleUnavailable'
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click()
    await section(f.page).getByText(f.t('readonlyHint'), { exact: true }).waitFor()
    check(await section(f.page).getByRole('button', { name: f.t('edit'), exact: true }).count(), 0)
    check(await section(f.page).locator('[data-product-id]').count(), 0)
    check(await section(f.page).getByText('Latte', { exact: false }).count() > 0, true)
    check(await section(f.page).getByText('Unsaved package draft', { exact: false }).count(), 1)
    check(f.state.selection.items, saved)
    check(writes(f).length, 1)
    await section(f.page).getByRole('button', { name: f.t('history'), exact: true }).click()
    await section(f.page).getByText('Latte', { exact: false }).first().waitFor()
    await f.close()
  }
  {
    const f = await fixture({ mode: 'edit', additions: true }); await loaded(f); await edit(f)
    await section(f.page).locator('[data-product-id="3"] button').click()
    const added = section(f.page).locator('[data-item-id="3"]'); await added.locator('textarea').fill('New <script>plain</script>')
    check((await section(f.page).locator('.selection-total strong').innerText()).includes('26.50'), true)
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor()
    check(writes(f)[0].body.items.some(l => l.itemId === 3 && l.quantity === 1 && l.note === 'New <script>plain</script>'), true)
    check(await section(f.page).locator('[data-product-id]').count(), 0, 'Saved view never adds unsaved menu rows')
    await f.close()
  }
  {
    const f = await fixture({ mode: 'edit', additions: true }); await loaded(f); await edit(f)
    await section(f.page).locator('[data-product-id="3"] button').click(); await section(f.page).locator('[data-item-id="3"] textarea').fill('Retained new draft')
    f.state.selection.mode = 'reduceOnly'; f.state.selection.canCreateSelection = false; f.state.putError = 409; f.state.putCode = 'PreselectionDisabled'
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).locator('.selection-comparison [data-item-id="3"]').waitFor()
    check((await section(f.page).locator('.selection-comparison').innerText()).includes('Retained new draft'), true)
    await section(f.page).getByRole('button', { name: f.t('restart'), exact: true }).click(); check((await section(f.page).innerText()).includes('Retained new draft'), true)
    await edit(f); check(await section(f.page).locator('[data-product-id]').count(), 0, 'Setting off removes new-item controls'); check(writes(f).length, 1); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f)
    check(await section(f.page).locator('.selection-line').count(), 2); check(await f.page.evaluate(() => Boolean(window.hacked)), false)
    check(await section(f.page).locator('img,script').count(), 0, 'Notes are escaped plaintext')
    check((await section(f.page).locator('.selection-total strong').innerText()).includes('22.50'), true)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `saved-${language}-${width}-${theme}`) }
    await edit(f)
    check(await section(f.page).locator('textarea:disabled').count(), 2)
    check(await section(f.page).locator('.selection-quantity button').last().isDisabled(), true)
    check(await section(f.page).locator('[data-item-id="2"] .selection-quantity').count(), 0)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `draft-${language}-${width}-${theme}`) }
    await f.page.keyboard.press('Escape'); check(await section(f.page).locator('textarea').count(), 0); check(await section(f.page).getByRole('button', { name: f.t('edit'), exact: true }).evaluate(e => e === document.activeElement), true)
    await section(f.page).getByRole('button', { name: f.t('history'), exact: true }).click(); await section(f.page).locator('.selection-history').waitFor()
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
      check(await section(f.page).locator('.selection-history-heading').first().evaluate(e => { const [a,b]=[...e.children].map(x=>x.getBoundingClientRect()); return a.right + 6 <= b.left || a.bottom + 3 <= b.top || b.bottom + 3 <= a.top }), true, 'Version and date have a real gap, or wrap to separate lines')
      await capture(f, `history-${language}-${width}-${theme}`)
    }
    await section(f.page).getByRole('button', { name: catalogs[language]['ui.shared.ui.pagination_controls.novbeti_sehife_b7c4a2'], exact: true }).click(); await f.page.waitForFunction(() => document.querySelector('.selection-history strong')?.textContent.includes('1'))
    check(f.state.requests.some(r => r.query.includes('pageIndex=2')), true)
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f)
    const held = f.hold(r => r.method === 'PUT')
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).evaluate(e => { e.click(); e.click() }); await held.started.promise
    check(writes(f).length, 1); check(f.state.selection.revision, 3)
    check(await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).isDisabled(), true)
    held.release.resolve(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor()
    check(f.state.selection.revision, 4); check(f.state.selection.items[0].quantity, 2); check(f.state.selection.items[1].excluded, true)
    check(Object.keys(writes(f)[0].body).sort(), ['expectedRevision', 'items', 'requestId'])
    await edit(f); await section(f.page).getByRole('button', { name: f.t('clear'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor(); check(f.state.selection.items, []); check(f.state.selection.revision, 5)
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.lost = true
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    check(writes(f).length, 1); check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0)
    await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor(); check(writes(f).length, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.failBefore = true
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    const original = writes(f)[0].body; await f.page.reload(); await loaded(f); await section(f.page).getByRole('button', { name: f.t('retry'), exact: true }).waitFor(); check(writes(f).length, 1)
    f.state.failBefore = false; await section(f.page).getByRole('button', { name: f.t('retry'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor(); check(writes(f)[1].body, original); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.selection.revision = 4; f.state.selection.items[0].quantity = 1; f.state.selection.items[0].lineAmount = 7.5; f.state.selection.calculableTotal = 7.5
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('restart'), exact: true }).waitFor(); check(f.state.selection.items[0].quantity, 1)
    await capture(f, 'conflict-az-desktop'); await f.page.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'conflict-az-mobile')
    await section(f.page).getByRole('button', { name: f.t('restart'), exact: true }).click(); await section(f.page).getByText(f.t('archivedDraft'), { exact: true }).waitFor(); await edit(f); check(await section(f.page).locator('.selection-quantity output').innerText(), '1'); check(await section(f.page).locator('.selection-quantity button').last().isDisabled(), true); await f.close()
  }
  for (const role of [2, 3]) {
    const f = await fixture({ role, globalRole: role === 3 ? 2 : role }); await loaded(f)
    check(await section(f.page).getByRole('button', { name: f.t('edit'), exact: true }).count(), 0); check(await section(f.page).locator('textarea').count(), 0)
    await f.page.setViewportSize({ width: 390, height: 1000 }); await capture(f, `restaurant-role-${role}-390`); check(writes(f).length, 0); await f.close()
  }
  {
    const f = await fixture({ mode: 'readOnly' }); await loaded(f); check(await section(f.page).getByRole('button', { name: f.t('edit'), exact: true }).count(), 0); await f.close()
  }
  {
    const f = await fixture({ revision: 0 }); await f.page.locator('.customer-reservation-context').getByText('Rezervasiya #208', { exact: true }).waitFor(); await f.page.waitForTimeout(300); check(await section(f.page).count(), 0); check(writes(f).length, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); const second = await f.secondPage(); await loaded(f, second); await edit(f); await reduce(f)
    const held = f.hold(r => r.method === 'PUT'); await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await held.started.promise
    await section(second).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(writes(f).length, 1, 'Actual shared storage event blocks a second tab')
    held.release.resolve(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor(); await section(second).getByRole('button', { name: f.t('restart'), exact: true }).waitFor(); await f.close()
  }
  for (const code of [401, 403]) {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.putError = code
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await f.page.getByText(f.t('denied'), { exact: true }).waitFor(); check(await section(f.page).count(), 0); check(writes(f).length, 1); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); const held = f.hold(r => r.method === 'PUT')
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await held.started.promise
    await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '84'; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Selection', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(200); check(await f.page.getByText(f.t('success'), { exact: true }).count(), 0); check(await f.page.locator('.user-pill strong').innerText(), 'Fresh Selection'); await f.close()
  }
  {
    const f = await fixture({ role: 3 }); await loaded(f); const held = f.hold(r => r.method === 'GET' && r.path.endsWith('/preselection'))
    await f.go('/admin'); await f.go('/admin/reservations/208?restaurantId=1'); await held.started.promise
    await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').first().click(); f.state.selection.revision = 4; await f.go('/admin/reservations/208?restaurantId=1'); await loaded(f); held.release.resolve(); await f.page.waitForTimeout(200); check((await section(f.page).locator('.selection-heading p').innerText()).includes('4'), true, 'Profile ABA ignores old response'); check(writes(f).length, 0); await f.close()
  }
  for (const readError of [401, 403, 404, 503]) {
    const f = await fixture({ readError }); await f.page.locator('.customer-reservation-context').getByText('Rezervasiya #208', { exact: true }).waitFor()
    if (readError === 404) { await f.page.waitForTimeout(300); check(await section(f.page).count(), 0) }
    else await f.page.getByText(f.t([401, 403].includes(readError) ? 'denied' : 'loadFailed'), { exact: true }).waitFor()
    check(writes(f).length, 0)
    if (readError === 503) { f.state.readError = 0; await f.page.getByRole('button', { name: f.t('refresh'), exact: true }).click(); await loaded(f) }
    await f.close()
  }
  {
    const f = await fixture({ badIdentity: true }); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); check(await section(f.page).count(), 0); check(writes(f).length, 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.putError = 503
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor(); check(writes(f).length, 1)
    check(await f.page.locator('.user-pill strong').innerText(), 'QA Selection'); check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f)
    await f.page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Unavailable', 'SecurityError') } })
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('storageUnavailable'), { exact: true }).waitFor(); check(writes(f).length, 0); await f.close()
  }
  {
    const f = await fixture({ mode: 'edit' }); await loaded(f); await edit(f)
    const note = section(f.page).locator('[data-item-id="1"] textarea'); check(await note.getAttribute('maxlength'), '500'); await note.fill('  Soğansız <b>plain</b>  ')
    await section(f.page).locator('.selection-quantity button').last().click(); await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor(); check(writes(f)[0].body.items[0].note, 'Soğansız <b>plain</b>'); check(writes(f)[0].body.items[0].quantity, 4); check(await section(f.page).locator('.selection-note b').count(), 0); await f.close()
  }
  for (const code of ['PreselectionRequestConflict', '5143']) {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.putError = 409; f.state.putCode = code; f.state.conflictingReceipt = true
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('reviewRequired'), { exact: true }).waitFor(); check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0); check(f.state.requests.some(r => r.path.includes('/requests/')), false); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.invalidAppliedRevision = true
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click()
    await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0, 'A non-advancing applied revision is not success')
    check(writes(f).length, 1)
    f.state.invalidRecoveredRevision = true
    await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).click()
    await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).waitFor()
    check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0, 'A malformed lookup receipt cannot release the unresolved intent')
    check(writes(f).length, 1)
    f.state.invalidRecoveredRevision = false
    await section(f.page).getByRole('button', { name: f.t('check'), exact: true }).click()
    await section(f.page).getByText(f.t('success'), { exact: true }).waitFor()
    check(writes(f).length, 1, 'Receipt reconciliation performs no additional write')
    await f.close()
  }
  for (const role of [1, 4, 6]) {
    const f = await fixture({ role }); await f.page.waitForTimeout(300); check(f.state.requests.some(r => r.path.includes('/preselection')), false, 'No selection metadata for role ' + role); await f.close()
  }
  for (const active of [true, false]) {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); f.state.selection.active = active; f.state.selection.mode = 'readOnly'; f.state.putError = 409; f.state.putCode = 'PreselectionReadOnly'
    await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByRole('button', { name: f.t('restart'), exact: true }).click(); check(await section(f.page).getByRole('button', { name: f.t('edit'), exact: true }).count(), 0); check(writes(f).length, 1); check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0); await f.close()
  }
  {
    const f = await fixture(); await loaded(f); await edit(f); await reduce(f); await section(f.page).getByRole('button', { name: f.t('save'), exact: true }).click(); await section(f.page).getByText(f.t('success'), { exact: true }).waitFor()
    await f.page.locator('.language-switcher-trigger').click(); await f.page.locator('.language-switcher-option[lang=en]').click(); await section(f.page).getByText(catalogs.en['ui.reservationSelection.success'], { exact: true }).waitFor(); check(await section(f.page).getByText(f.t('success'), { exact: true }).count(), 0); check(writes(f).length, 1); await f.close()
  }
  console.log(`PASS ${checks} selection browser checks; ${screenshots} screenshots; mocked HTTP/WS only`)
} finally { await browser.close() }
