import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59985', dist = path.resolve('dist')
const output = path.resolve(process.env.ANNOUNCEMENTS_OUTPUT || 'dist/announcements-browser'); fs.mkdirSync(output, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`, 'utf8'))]))
const handoff = JSON.parse(fs.readFileSync('docs/role-targeted-announcements-ui-messages.json', 'utf8'))
for (const l of ['az', 'en', 'ru']) assert.deepEqual(handoff[l], Object.fromEntries(Object.entries(catalogs[l]).filter(([k]) => k.startsWith('ui.announcements.'))))
const destinations = { CustomerProfile: [5], CustomerReservations: [5], CustomerOrders: [5], WaiterTables: [4], KitchenOrders: [6], Inventory: [1, 2, 3], DashboardReports: [1, 2, 3], AnnouncementAdmin: [1] }
const defaultDest = { 1: 'AnnouncementAdmin', 2: 'DashboardReports', 3: 'Inventory', 4: 'WaiterTables', 5: 'CustomerProfile', 6: 'KitchenOrders' }
const now = '2026-11-23T10:00:00Z'
const item = (role, id = 1, version = 1) => ({ id, version, title: `Update ${role}/${id}`, body: `Release for role ${role}.`, destination: defaultDest[role], publishedAtUtc: now })
const adminItem = (id = 9, version = 1) => ({ id, version, destination: 'CustomerProfile', roleIds: [5], texts: ['az', 'en', 'ru'].map(language => ({ language, title: `Draft ${language}`, body: `Release ${language}` })), createdAtUtc: now, updatedAtUtc: null, publishedAtUtc: null, expiresAtUtc: null, isPublished: false })
const mediaPolicy = { fileTypeId: 8, maximumBytes: 10485760, extensions: ['.jpg', '.jpeg', '.png', '.webp', '.avif'], contentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] }
const imageBytes = fs.readFileSync(process.env.ANNOUNCEMENT_IMAGE_FIXTURE || 'public/holiday-themes/national.jpg')
const defer = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const waitFor = async check => { const until = Date.now() + 10000; while (!check()) { assert.ok(Date.now() < until, 'Mock state not reached'); await new Promise(r => setTimeout(r, 10)) } }
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
const problem = (route, code, status) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Provider internals must not display' }) })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let cases = 0, lastContext
const errors = []
async function setup({ role = 5, language = 'en', profiles = [1, 5].includes(role) ? [] : [{ restaurantId: 1, restaurantName: 'Restaurant A', roleId: role, isActive: true }], selected, chooser = false, shared = { seen: new Set() } } = {}) {
  const state = { requests: [], sockets: [], holds: [], feed: null, pendingError: null, ackError: null, ackStatus: 204, loginUser: '84', user: '42', rows: shared.catalog || [adminItem()], adminError: null, capabilities: { roleIds: [1, 2, 3, 4, 5, 6], maximumTargetPathLength: 2048, maximumTitleLength: 120, maximumBodyLength: 600, maximumButtonLabelLength: 120, image: mediaPolicy }, restaurants: [{ id: 1, name: 'Restaurant A' }, { id: 2, name: 'Restaurant B' }], restaurantError: false, adminDrop: null, next: null, hasMore: false, closed: false, imageError: false, uploadError: false, imageId: 91 }
  const profile = id => ({ userId: id, name: id === '84' ? 'Fresh' : 'Current', surname: 'User', email: `user${id}@example.com`, phone: '+994501234567', roleId: id === '84' ? 5 : role, isActive: true, profiles: id === '84' ? [] : profiles })
  const jwt = id => `header.${Buffer.from(JSON.stringify({ ...profile(id), sessionId: 'announcement-smoke-session', sessionVersion: 1, roleId: String(id === '84' ? 5 : role), restaurantId: profiles[0]?.restaurantId, restaurantIds: profiles.map(p => String(p.restaurantId)), restaurantRoles: profiles.map(p => `${p.restaurantId}:${p.roleId}`), permissions: [] })).toString('base64url')}.signature`
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, selected, chooser, profiles }) => {
    localStorage.setItem('ecafe.language', language)
    if (!chooser && profiles.length) localStorage.setItem('ecafe.activeProfile.42', selected || `${profiles[0].restaurantId}:${profiles[0].roleId}`)
    window.__identity = Math.random(); window.__unhandled = []
    window.addEventListener('unhandledrejection', e => window.__unhandled.push(String(e.reason)))
  }, { language, selected, chooser, profiles })
  const page = await context.newPage()
  page.on('dialog', dialog => dialog.accept())
  page.on('pageerror', e => errors.push(e.message))
  await page.routeWebSocket('**/hubs/user-events*', socket => {
    const c = { socket, ready: false, closed: false }; state.sockets.push(c)
    socket.onMessage(m => { for (const p of m.toString().split('\x1e').filter(Boolean)) if (JSON.parse(p).protocol) { socket.send('{}\x1e'); c.ready = true } })
    socket.onClose(() => { c.closed = true })
  })
  const ping = setInterval(() => { for (const c of state.sockets) if (c.ready && !c.closed) { try { c.socket.send('{"type":6}\x1e') } catch {} } }, 5000)
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'test', connectionToken: 'test', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/v1/')) {
      let uid = state.user; try { uid = String(JSON.parse(Buffer.from(req.headers().authorization.split('.')[1], 'base64url').toString()).userId) } catch {}
      const activeRole = Number(req.headers()['x-active-role-id'] || (uid === '84' ? 5 : role)), restaurantId = req.headers()['x-active-restaurant-id'] ? Number(req.headers()['x-active-restaurant-id']) : null
      const record = { path: p, url: req.url(), method: req.method(), body: p === '/api/v1/file/upload' ? null : req.postData(), role: activeRole, restaurantId, uid, headers: req.headers() }; state.requests.push(record)
      const h = state.holds.find(h => !h.used && h.match(record)), snapshot = profile(uid)
      const catalogItems = shared.catalog?.filter(row => row.isPublished && row.roleIds.includes(activeRole) && (!row.restaurantId || [1, 5].includes(activeRole) || row.restaurantId === restaurantId)).map(row => ({ id: row.id, version: row.version, title: row.texts.find(t => t.language === language).title, body: row.texts.find(t => t.language === language).body, buttonLabel: row.texts.find(t => t.language === language).buttonLabel ?? null, imageUrl: row.imageFileId ? `/api/v1/announcements/${row.id}/image?version=${row.version}` : null, destination: row.destination, restaurantId: row.restaurantId ?? null, targetPath: row.targetPath ?? null, publishedAtUtc: row.publishedAtUtc }))
      const feed = structuredClone(state.feed || { roleId: activeRole, restaurantId: activeRole === 5 ? null : restaurantId, items: (catalogItems || [item(activeRole), item(activeRole, 2), item(activeRole, 3)]).filter(i => !shared.seen.has(`${uid}:${activeRole}:${i.id}:${i.version}`)).slice(0, 3), hasMore: !catalogItems })
      const pe = state.pendingError, ae = state.ackError
      if (h) { h.used = true; h.started.resolve(); await h.release.promise; h.released.resolve() }
      if (p === '/api/v1/user/refresh') return state.closed && state.user === '42' ? problem(route, 'SessionInvalid', 401) : json(route, { accessToken: jwt(state.user) })
      if (p === '/api/v1/user/login') { state.user = state.loginUser; return json(route, { accessToken: jwt(state.user) }) }
      if (p === '/api/v1/profile') return json(route, snapshot)
      if (p === '/api/v1/file/upload') {
        if (role !== 1 || uid !== '42') return problem(route, 'AccessDenied', 403)
        if (state.uploadError) return problem(route, 'UploadFailed', 400)
        assert.ok(req.postData().includes('name="FileTypeId"'))
        return json(route, { id: state.imageId })
      }
      if (/^\/api\/v1\/(admin\/)?announcements\/\d+\/image$/.test(p) || /^\/api\/v1\/files\/\d+\/view$/.test(p)) {
        if (state.imageError || uid !== '42') return problem(route, 'AnnouncementNotFound', 404)
        return route.fulfill({ status: 200, contentType: 'image/jpeg', body: imageBytes })
      }
      if (p === '/api/v1/profile/account-deletion') {
        if (req.method() === 'GET') return json(route, { canDelete: true, blockers: [] })
        assert.deepEqual(JSON.parse(record.body), { currentPassword: 'CombinedPassword1!', confirm: true })
        state.closed = true
        return route.fulfill({ status: 204 })
      }
      if (p === '/api/v1/announcements/pending') return pe ? problem(route, pe.code, pe.status) : json(route, feed)
      if (/\/announcements\/\d+\/acknowledge$/.test(p)) {
        if (ae) return problem(route, ae.code, ae.status)
        const version = JSON.parse(req.postData()).version, id = Number(p.split('/').at(-2))
        if (state.ackStatus === 204) shared.seen.add(`${uid}:${activeRole}:${id}:${version}`)
        return state.ackStatus === 204 ? route.fulfill({ status: 204 }) : json(route, {}, state.ackStatus)
      }
      if (p.startsWith('/api/v1/admin/announcements')) {
        if (role !== 1 || uid !== '42') return problem(route, 'AccessDenied', 403)
        if (state.adminError && req.method() !== 'GET') { const error = state.adminError; state.adminError = null; return problem(route, error.code, error.status) }
        if (p.endsWith('/capabilities')) return json(route, state.capabilities)
        if (p.endsWith('/destinations')) return json(route, Object.entries(destinations).map(([key, roleIds]) => ({ key, roleIds })))
        if (p.includes('/announcements/restaurants')) {
          if (state.restaurantError) return problem(route, 'AccessDenied', 403)
          const id = p.match(/restaurants\/(\d+)$/)?.[1]
          if (id) { const row = state.restaurants.find(row => row.id === Number(id)); return row ? json(route, row) : problem(route, 'AnnouncementNotFound', 404) }
          const all = state.restaurants.filter(row => row.id > Number(url.searchParams.get('afterId') || 0) && row.name.toLowerCase().includes((url.searchParams.get('search') || '').toLowerCase())).sort((a, b) => a.id - b.id), rows = all.slice(0, 30)
          return json(route, { items: rows, hasMore: all.length > rows.length, nextAfterId: all.length > rows.length ? rows.at(-1).id : null })
        }
        // Match the actual API's Int32 query binding instead of accepting arbitrary JS numbers.
        if (req.method() === 'GET' && url.searchParams.has('beforeId') && Number(url.searchParams.get('beforeId')) > 2_147_483_647) return problem(route, 'AnnouncementInvalid', 400)
        if (req.method() === 'GET') return json(route, url.searchParams.has('beforeId') ? { items: [...state.rows.filter(row => row.id < Number(url.searchParams.get('beforeId'))), ...(Number(url.searchParams.get('beforeId')) <= 9 ? [{ ...adminItem(8), texts: ['az', 'en', 'ru'].map(language => ({ language, title: `Older ${language}`, body: 'Older release' })) }] : [])], hasMore: false, nextBeforeId: null } : { items: state.rows, hasMore: state.hasMore, nextBeforeId: state.next })
        if (state.adminDrop === 'before') { state.adminDrop = null; return route.abort() }
        const body = JSON.parse(req.postData()), id = Number(p.split('/').findLast(x => /^\d+$/.test(x)))
        if (p.endsWith('/publish') || p.endsWith('/unpublish')) {
          const row = state.rows.find(r => r.id === id)
          if (body.expectedVersion !== row.version) return problem(route, 'AnnouncementChanged', 409)
          row.isPublished = p.endsWith('/publish'); row.publishedAtUtc = row.isPublished ? now : null; row.updatedAtUtc = now
          if (state.adminDrop === 'after') { state.adminDrop = null; return route.abort() }
          return json(route, row)
        }
        const row = req.method() === 'PUT' ? state.rows.find(r => r.id === id) : { ...adminItem(10), version: 0 }
        if (req.method() === 'PUT' && body.expectedVersion !== row.version) return problem(route, 5202, 409)
        if (row.isPublished) return problem(route, 5203, 409)
        const nextTexts = body.texts.map(text => ({ ...text, buttonLabel: Object.hasOwn(text, 'buttonLabel') ? text.buttonLabel : row.texts?.find(old => old.language === text.language)?.buttonLabel ?? null }))
        Object.assign(row, body, { texts: nextTexts, version: row.version + 1 }); delete row.expectedVersion
        row.imageFileId ??= null
        row.imageUrl = row.imageFileId ? `/api/v1/admin/announcements/${row.id}/image?version=${row.version}` : null
        if (req.method() === 'PUT') row.updatedAtUtc = now
        if (req.method() === 'POST') state.rows.unshift(row)
        if (state.adminDrop === 'after') { state.adminDrop = null; return route.abort() }
        return json(route, row)
      }
      if (p.includes('localization/dictionaries')) return json(route, { language, version: 'test', fallbackLanguage: 'az', messages: {} })
      if (p.includes('localization/preference')) return json(route, { language })
      if (p.endsWith('/unread-count')) return json(route, { count: 0 })
      if (p.includes('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasPreviousPage: false, hasNextPage: false })
      if (p.includes('/notifications')) return json(route, [])
      if (/\/dashboard\/(owner|manager|platform)$/.test(p)) return json(route, { view: p.split('/').at(-1), paymentMode: 'real', generatedAtUtc: now, from: now, to: now, timeZone: 'Asia/Baku', restaurants: [], metrics: [], financials: null, chart: { key: 'orders', unit: 'count', granularity: 'hour', points: [] }, alerts: [], branchRows: [], sessionRows: [], pageIndex: 1, pageSize: 20, totalRows: 0 })
      return json(route, {})
    }
    const file = path.join(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream' })
  })
  return lastContext = { page, state, context, shared, t: k => catalogs[language][`ui.announcements.${k}`], e: k => catalogs[language][`ui.announcementEditor.${k}`],
    hold(match) { const h = { match, used: false, started: defer(), release: defer(), released: defer() }; state.holds.push(h); return h },
    async open(route = '/notifications') { await page.goto(origin + route); await page.locator('.user-pill').waitFor(); await waitFor(() => state.sockets.some(s => s.ready)) },
    async go(route) { await page.evaluate(route => { history.pushState({ key: String(Math.random()) }, '', route); dispatchEvent(new PopStateEvent('popstate')) }, route) },
    async switchTo(name) { await page.locator('.user-profile-switcher summary').click(); await page.locator('.user-profile-option').filter({ hasText: name }).click() },
    event(target, payload) { state.sockets.filter(c => c.ready && !c.closed).at(-1).socket.send(JSON.stringify({ type: 1, target, arguments: [payload] }) + '\x1e') },
    async close() { assert.deepEqual(await page.evaluate(() => window.__unhandled), []); clearInterval(ping); await context.close() },
  }
}
const pending = c => c.state.requests.filter(r => r.path === '/api/v1/announcements/pending')
const receipts = c => c.state.requests.filter(r => r.path.endsWith('/acknowledge'))
const panel = c => c.page.locator('.announcement-panel')
async function tick(c) { await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))) }
const restaurantField = c => c.page.locator('.announcement-editor-section').nth(1).locator('.announcement-restaurant-field')
const restaurantTrigger = c => restaurantField(c).getByRole('combobox')
async function chooseRestaurant(c, id) {
  await restaurantTrigger(c).click()
  await c.page.locator(`dialog [data-restaurant-id="${id}"]`).click()
}
async function chooseLink(c, destination = 'CustomerProfile') {
  await c.page.getByLabel(c.e('linkDestination'), { exact: true }).selectOption(destination)
}
async function openReview(c) { await c.page.getByRole('button', { name: c.e('prepare'), exact: true }).click() }
try {
  for (const role of [1, 2, 3, 4, 5, 6]) {
    const c = await setup({ role }); await c.open();
    try { await panel(c).getByText(`Update ${role}/1`, { exact: true }).waitFor({ timeout: 5000 }) }
    catch (error) { console.log(JSON.stringify({ role, requests: c.state.requests.map(r => ({ path: r.path, role: r.role, restaurantId: r.restaurantId })), page: await c.page.locator('body').innerText() })); throw error }
    assert.equal(pending(c).length, 1)
    assert.equal(await panel(c).getAttribute('role'), 'region')
    assert.equal(await c.page.locator('.modal-backdrop').count(), 0)
    await panel(c).getByRole('button', { name: c.t('next'), exact: true }).click()
    await panel(c).getByText(`Update ${role}/2`, { exact: true }).waitFor()
    assert.deepEqual(JSON.parse(receipts(c)[0].body), { version: 1 })
    await panel(c).getByRole('button', { name: c.t('dismiss'), exact: true }).click(); await panel(c).waitFor({ state: 'detached' })
    assert.deepEqual(receipts(c).map(r => Number(r.path.split('/').at(-2))), [1, 2], 'Unseen card3 is not acknowledged')
    assert.equal(pending(c).length, 1); await c.close(); cases += 1
  }
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup({ language }); await c.open(); await panel(c).waitFor()
    for (const width of [1440, 390, 320]) {
      await c.page.setViewportSize({ width, height: 900 })
      for (const theme of ['light', 'dark']) {
        await c.page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme)
        const b = await panel(c).boundingBox(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= 901)
        assert.equal(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        await c.page.screenshot({ path: path.join(output, `announcement-${language}-${width}-${theme}.png`), animations: 'disabled' })
      }
    }
    await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click(); await c.page.waitForURL(origin + '/account')
    assert.equal(receipts(c).length, 1)
    assert.equal(c.state.requests.some(r => r.path.includes('account-deletion')), false, 'Profile CTA never performs account deletion')
    await c.close(); cases += 1
  }
  {
    const c = await setup(); const h = c.hold(r => r.path === '/api/v1/profile'); await c.open(); await h.started.promise
    assert.equal(pending(c).length, 0, 'JWT alone is insufficient')
    h.release.resolve(); await panel(c).waitFor(); await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 2, chooser: true, profiles: [{ restaurantId: 1, restaurantName: 'Restaurant A', roleId: 2, isActive: true }, { restaurantId: 2, restaurantName: 'Restaurant B', roleId: 3, isActive: true }] })
    await c.open(); await c.page.locator('.profile-selection-modal').waitFor()
    assert.equal(pending(c).length, 0)
    await c.page.locator('.profile-selection-list button').filter({ hasText: 'Restaurant B' }).click()
    await panel(c).getByText('Update 3/1', { exact: true }).waitFor()
    assert.equal(pending(c)[0].role, 3); assert.equal(pending(c)[0].restaurantId, 2)
    await c.close(); cases += 1
  }
  for (const obstruction of ['dialog', 'custom', 'sensitive-route', 'dirty-form', 'hidden']) {
    const c = await setup(); await c.open(obstruction === 'sensitive-route' ? '/account' : '/notifications')
    if (obstruction !== 'sensitive-route') {
      await panel(c).waitFor()
      await c.page.evaluate(kind => {
        if (kind === 'dialog') { const n = document.createElement('dialog'); n.id = 'test-obstruction'; document.body.append(n); n.showModal() }
        if (kind === 'custom') { const n = document.createElement('div'); n.id = 'test-obstruction'; n.setAttribute('aria-modal', 'true'); document.body.append(n) }
        if (kind === 'dirty-form') { const f = document.createElement('form'); f.id = 'test-obstruction'; f.innerHTML = '<input>'; document.body.append(f); f.querySelector('input').dispatchEvent(new Event('input', { bubbles: true })) }
        if (kind === 'hidden') { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')) }
      }, obstruction)
    } else await waitFor(() => pending(c).length === 1)
    await panel(c).waitFor({ state: 'detached' }); assert.equal(receipts(c).length, 0)
    await c.page.evaluate(() => { document.querySelector('#test-obstruction')?.remove(); Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')) })
    if (obstruction === 'sensitive-route' || obstruction === 'dirty-form') await c.go('/notifications?ready=1')
    try { await panel(c).waitFor({ timeout: 5000 }) }
    catch (error) { console.log(JSON.stringify({ obstruction, url: c.page.url(), pending: pending(c).length, page: await c.page.locator('body').innerText(), dialogs: await c.page.evaluate(() => [...document.querySelectorAll('dialog[open], [aria-modal="true"], form:focus-within')].map(n => n.outerHTML.slice(0, 100))) })); throw error }
    assert.equal(pending(c).length, 1)
    await c.close(); cases += 1
  }
  for (const wrong of ['role', 'restaurant', 'url', 'html', 'tooMany', 'schema']) {
    const c = await setup()
    c.state.feed = { roleId: wrong === 'role' ? 3 : 5, restaurantId: wrong === 'restaurant' ? 1 : null, items: [item(5)], hasMore: false }
    if (wrong === 'url') c.state.feed.items[0].destination = 'https://evil.test'
    if (wrong === 'html') c.state.feed.items[0].body = '<script>alert(1)</script>'
    if (wrong === 'tooMany') c.state.feed.items = [1, 2, 3, 4].map(id => item(5, id))
    if (wrong === 'schema') c.state.feed = { items: [] }
    await c.open(); await waitFor(() => pending(c).length === 1); await tick(c)
    assert.equal(await panel(c).count(), 0); assert.equal(receipts(c).length, 0)
    assert.ok(await c.page.locator('.logout-action').count()); await c.close(); cases += 1
  }
  for (const error of [{ status: 404, code: 'NotFound' }, { status: 401, code: 'SessionInvalid' }, { status: 403, code: 'AccessDenied' }, { status: 401, code: 'StaffProfileInactive' }, { status: 429, code: 'TooManyRequests' }]) {
    const c = await setup(); c.state.pendingError = error; await c.open(); await waitFor(() => pending(c).length === 1); await tick(c)
    assert.equal(await panel(c).count(), 0); assert.ok(await c.page.locator('.logout-action').count())
    await c.page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')) }); await tick(c)
    assert.equal(pending(c).length, 1, 'Optional failures are quiet for this login')
    await c.close(); cases += 1
  }
  for (const outcome of ['409', 'unknown', '401', '403']) {
    const c = await setup(); if (outcome === 'unknown') c.state.ackStatus = 200; else c.state.ackError = { status: Number(outcome), code: outcome === '409' ? 'AnnouncementChanged' : 'AccessDenied' }
    await c.open(); await panel(c).waitFor(); await panel(c).getByRole('button', { name: c.t('next'), exact: true }).click()
    await panel(c).waitFor({ state: 'detached' }); assert.equal(receipts(c).length, 1); assert.equal(c.shared.seen.size, 0)
    assert.ok(await c.page.locator('.logout-action').count()); await c.close(); cases += 1
  }
  for (const operation of ['get', 'ack']) {
    const c = await setup({ role: 3, profiles: [{ restaurantId: 1, restaurantName: 'Restaurant A', roleId: 3, isActive: true }, { restaurantId: 2, restaurantName: 'Restaurant B', roleId: 3, isActive: true }] })
    const h = c.hold(r => operation === 'get' ? r.path.endsWith('/announcements/pending') : r.path.endsWith('/acknowledge'))
    await c.open()
    if (operation === 'ack') { await panel(c).waitFor(); await panel(c).getByRole('button', { name: c.t('next'), exact: true }).click() }
    await h.started.promise; await c.switchTo('Restaurant B'); await c.go('/notifications')
    await panel(c).waitFor(); assert.equal(await panel(c).getByRole('button', { name: c.t('next'), exact: true }).isEnabled(), true)
    if (operation === 'ack') await panel(c).getByText('Update 3/2', { exact: true }).waitFor()
    const next = c.hold(r => r.path.endsWith('/acknowledge') && r.restaurantId === 2)
    await panel(c).getByRole('button', { name: c.t('next'), exact: true }).click(); await next.started.promise
    h.release.resolve(); await h.released.promise; await tick(c)
    assert.equal(await panel(c).getByRole('button', { name: c.t('next'), exact: true }).isDisabled(), true, 'Old A completion cannot unlock B')
    next.release.resolve(); await panel(c).getByText(operation === 'ack' ? 'Update 3/3' : 'Update 3/2', { exact: true }).waitFor()
    await c.close(); cases += 1
  }
  {
    const shared = { seen: new Set() }, a = await setup({ shared }); await a.open(); await panel(a).waitFor()
    await panel(a).getByRole('button', { name: a.t('dismiss'), exact: true }).click(); await panel(a).waitFor({ state: 'detached' })
    const b = await setup({ shared }); await b.open(); await panel(b).getByText('Update 5/2', { exact: true }).waitFor()
    await a.close(); await b.close(); cases += 1
  }
  for (const role of [2, 3, 4, 5, 6]) {
    const c = await setup({ role }); await c.open('/admin/announcements'); await tick(c)
    assert.equal(c.state.requests.filter(r => r.path.startsWith('/api/v1/admin/announcements')).length, 0)
    assert.equal(await c.page.locator('a[href="/admin/announcements"]').count(), 0)
    await c.close(); cases += 1
  }
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup({ role: 1, language }); await c.open('/admin/announcements')
    await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    const form = c.page.locator('.announcement-editor')
    for (const width of [1440, 390, 320]) for (const theme of ['light', 'dark']) {
      await c.page.setViewportSize({ width, height: 900 }); await c.page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme)
      assert.equal(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await c.page.screenshot({ path: path.join(output, `announcement-admin-${language}-${width}-${theme}.png`), animations: 'disabled', fullPage: true })
    }
    await form.locator('input[data-announcement-title]').fill('Updated AZ')
    await openReview(c)
    assert.equal(await form.getByRole('button', { name: c.t('publish'), exact: true }).isDisabled(), true)
    await form.getByRole('button', { name: c.t('saveDraft'), exact: true }).click()
    await c.page.getByText(c.t('version').replace('{{version}}', '2'), { exact: true }).waitFor()
    await form.getByRole('button', { name: c.t('publish'), exact: true }).click(); await c.page.locator('.confirm-dialog .ui-button-primary').click()
    await form.getByRole('button', { name: c.t('unpublish'), exact: true }).waitFor()
    await form.getByRole('button', { name: c.e('backToEdit'), exact: true }).click()
    assert.equal(await form.locator('input[data-announcement-title]').isDisabled(), true)
    await form.getByRole('button', { name: c.t('unpublish'), exact: true }).click(); await c.page.locator('.confirm-dialog .ui-button-danger').click()
    await form.getByRole('button', { name: c.t('saveDraft'), exact: true }).waitFor()
    const writes = c.state.requests.filter(r => r.path.startsWith('/api/v1/admin/announcements/') && r.method !== 'GET')
    assert.deepEqual(writes.map(r => JSON.parse(r.body).expectedVersion), [1, 2, 2])
    await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('new'), exact: true }).click()
    await chooseLink(c)
    await c.page.locator('.announcement-editor').getByRole('button', { name: c.t('saveDraft'), exact: true }).click()
    await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    const saved = c.state.requests.find(r => r.path === '/api/v1/admin/announcements' && r.method === 'POST')
    assert.equal(JSON.parse(saved.body).texts.every(t => t.title === '' && t.body === ''), true, 'Incomplete drafts may be saved')
    await openReview(c)
    await c.page.getByRole('alert').getByText(c.e('invalidFields'), { exact: true }).waitFor()
    assert.equal(c.state.requests.some(r => r.path.endsWith('/publish')), false)
    await c.close(); cases += 1
  }
  for (const code of ['AnnouncementChanged', 5202, 'AnnouncementMustBeDraft', 5203]) {
    const c = await setup({ role: 1 }); await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    c.state.rows[0].version = 2; c.state.adminError = { code, status: 409 }
    await c.page.locator('.announcement-editor input[data-announcement-title]').fill('Stale edit')
    await c.page.getByRole('button', { name: c.t('saveDraft'), exact: true }).click()
    await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).click()
    assert.equal(await c.page.locator('.announcement-editor input[data-announcement-title]').inputValue(), 'Draft az')
    await c.close(); cases += 1
  }
  for (const error of [{ code: 5200, status: 404, key: 'notFound' }, { code: 5201, status: 400, key: 'invalid' }, { code: 'AccessDenied', status: 403, key: 'denied' }, { code: 'TooManyRequests', status: 429, key: 'rateLimited' }]) {
    const c = await setup({ role: 1 }); await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    c.state.adminError = error
    await c.page.getByRole('button', { name: c.t('saveDraft'), exact: true }).click()
    await c.page.getByText(c.t(error.key), { exact: true }).waitFor()
    assert.ok(await c.page.locator('.logout-action').count())
    if (error.status === 403) await c.page.getByText(c.t('unknownWrite'), { exact: true }).waitFor()
    else assert.equal(await c.page.getByRole('button', { name: c.t('saveDraft'), exact: true }).isEnabled(), true)
    await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 2, profiles: [{ restaurantId: 1, restaurantName: 'Restaurant A', roleId: 2, isActive: true }, { restaurantId: 2, restaurantName: 'Restaurant B', roleId: 2, isActive: true }] })
    await c.open(); await panel(c).waitFor(); await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click()
    await c.page.waitForURL(url => url.pathname === '/admin' && url.searchParams.get('view') === 'reports')
    await c.page.locator('#role-dashboard-tab-reports[aria-selected="true"]').waitFor()
    const reportsUrl = new URL(c.page.url())
    await c.page.locator('#role-dashboard-tab-overview').click()
    await c.page.locator('#role-dashboard-tab-overview[aria-selected="true"]').waitFor()
    await c.go(reportsUrl.pathname + reportsUrl.search)
    await c.page.locator('#role-dashboard-tab-reports[aria-selected="true"]').waitFor()
    await c.switchTo('Restaurant B'); await c.page.locator('#role-dashboard-tab-overview[aria-selected="true"]').waitFor()
    await c.go('/admin?view=not-a-tab'); await c.page.locator('#role-dashboard-tab-overview[aria-selected="true"]').waitFor()
    await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 1 }); c.state.hasMore = true; c.state.next = 9
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('older'), exact: true }).click()
    await c.page.getByText('Older en', { exact: true }).waitFor()
    assert.ok(c.state.requests.some(r => r.url.endsWith('/admin/announcements?beforeId=9')))
    await c.page.getByRole('button', { name: c.t('refresh'), exact: true }).click()
    await c.page.getByText('Draft en', { exact: true }).waitFor()
    await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 1 }); const h = c.hold(r => r.path === '/api/v1/profile')
    await c.open('/admin/announcements'); await h.started.promise
    assert.equal(c.state.requests.some(r => r.path.startsWith('/api/v1/admin/announcements')), false)
    h.release.resolve(); await c.page.getByText('Draft en', { exact: true }).waitFor()
    await c.close(); cases += 1
  }
  {
    const c = await setup({ role: 1 }); c.state.capabilities = { roleIds: [7], maximumTargetPathLength: 2048, maximumTitleLength: 120, maximumBodyLength: 600 }
    await c.open('/admin/announcements'); await c.page.getByText(c.t('failed'), { exact: true }).waitFor()
    assert.equal(await c.page.getByRole('button', { name: c.t('new'), exact: true }).isDisabled(), true)
    assert.equal(await c.page.getByText(c.t('empty'), { exact: true }).count(), 0, 'Failed metadata is not an authoritative empty announcement list')
    await c.close(); cases += 1
  }
  for (const operation of ['get', 'ack']) {
    const c = await setup(); if (operation === 'get') c.state.pendingError = { code: 'SessionInvalid', status: 401 }; else c.state.ackError = { code: 'StaffProfileInactive', status: 401 }
    const h = c.hold(r => operation === 'get' ? r.path.endsWith('/announcements/pending') : r.path.endsWith('/acknowledge'))
    await c.open(); if (operation === 'ack') { await panel(c).waitFor(); await panel(c).getByRole('button', { name: c.t('next'), exact: true }).click() }
    await h.started.promise; c.state.pendingError = null; c.state.ackError = null
    await c.go('/login'); await c.page.locator('input[type=email]').fill('fresh@example.com'); await c.page.locator('input[type=password]').fill('FreshPassword1!'); await c.page.locator('.auth-card button[type=submit]').click()
    await c.page.locator('.user-pill strong').filter({ hasText: 'Fresh' }).waitFor(); await c.go('/notifications'); await panel(c).waitFor()
    h.release.resolve(); await h.released.promise; await tick(c)
    assert.ok(await c.page.locator('.logout-action').count()); assert.ok(await panel(c).count())
    await c.close(); cases += 1
  }
  {
    const shared = { seen: new Set(), catalog: [adminItem()] }, admin = await setup({ role: 1, shared })
    await admin.open('/admin/announcements'); await admin.page.getByRole('button', { name: admin.t('edit'), exact: true }).click()
    const publish = async () => { if (await admin.page.getByRole('button', { name: admin.e('prepare'), exact: true }).count()) await openReview(admin); await admin.page.getByRole('button', { name: admin.t('publish'), exact: true }).click(); await admin.page.locator('.confirm-dialog .ui-button-primary').click(); await admin.page.getByRole('button', { name: admin.t('unpublish'), exact: true }).waitFor() }
    const unpublish = async () => { await admin.page.getByRole('button', { name: admin.t('unpublish'), exact: true }).click(); await admin.page.locator('.confirm-dialog .ui-button-danger').click(); await admin.page.getByRole('button', { name: admin.t('saveDraft'), exact: true }).waitFor(); await admin.page.getByRole('button', { name: admin.e('backToEdit'), exact: true }).click() }
    await publish()
    const first = await setup({ shared }); await first.open(); await panel(first).getByText('Draft en', { exact: true }).waitFor(); await panel(first).getByRole('button', { name: first.t('dismiss'), exact: true }).click(); await panel(first).waitFor({ state: 'detached' }); await first.close()
    await unpublish(); await publish()
    const unchanged = await setup({ shared }); await unchanged.open(); await waitFor(() => pending(unchanged).length === 1); await tick(unchanged); assert.equal(await panel(unchanged).count(), 0); await unchanged.close()
    await unpublish(); await admin.page.locator('.announcement-editor input[data-announcement-title]').fill('New version AZ'); await admin.page.getByRole('button', { name: admin.t('saveDraft'), exact: true }).click(); await admin.page.getByText(admin.t('version').replace('{{version}}', '2'), { exact: true }).waitFor(); await publish()
    const second = await setup({ shared }); await second.open(); await panel(second).waitFor(); assert.equal(shared.catalog[0].version, 2)
    await second.close(); await admin.close(); cases += 1
  }
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup({ language }); await c.open(); await panel(c).waitFor()
    await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click()
    await c.page.waitForURL(origin + '/account')
    assert.equal(c.state.requests.filter(r => r.path.endsWith('/profile/account-deletion')).length, 0, 'Profile CTA never starts deletion')
    await c.page.locator('.account-deletion-section button').click()
    const dialog = c.page.locator('dialog.account-deletion-dialog'); await dialog.locator('input[type=password]').waitFor()
    assert.equal(await panel(c).count(), 0, 'Sensitive deletion flow remains unobstructed')
    await dialog.locator('input[type=password]').fill('CombinedPassword1!'); await dialog.locator('input[type=checkbox]').check(); await dialog.locator('button[type=submit]').click()
    await c.page.waitForURL(origin + '/login')
    await c.page.getByText(catalogs[language]['ui.accountDeletion.completed'], { exact: true }).waitFor()
    await tick(c); assert.equal(await panel(c).count(), 0); assert.equal(await c.page.locator('.logout-action').count(), 0)
    assert.equal(receipts(c).length, 1, 'Unseen cards remain unacknowledged when account closes')
    await c.close(); cases += 1
  }
  {
    const c = await setup(); c.state.pendingError = { code: 'StaffProfileInactive', status: 401 }
    const get = c.hold(r => r.path.endsWith('/announcements/pending'))
    await c.open('/account'); await get.started.promise
    await c.page.locator('.account-deletion-section button').click()
    const dialog = c.page.locator('dialog.account-deletion-dialog'); await dialog.locator('input[type=password]').waitFor()
    const post = c.hold(r => r.path.endsWith('/profile/account-deletion') && r.method === 'POST')
    await dialog.locator('input[type=password]').fill('CombinedPassword1!'); await dialog.locator('input[type=checkbox]').check(); await dialog.locator('button[type=submit]').click(); await post.started.promise
    c.event('UserDeactivated', { message: catalogs.en['ui.accountDeletion.completed'] }); await c.page.waitForURL(origin + '/login')
    c.state.pendingError = null
    await c.page.locator('input[type=email]').fill('fresh@example.com'); await c.page.locator('input[type=password]').fill('FreshPassword1!'); await c.page.locator('.auth-card button[type=submit]').click()
    await c.page.locator('.user-pill strong').filter({ hasText: 'Fresh' }).waitFor(); await c.go('/notifications'); await panel(c).waitFor()
    get.release.resolve(); post.release.resolve(); await get.released.promise; await post.released.promise; await tick(c)
    assert.ok(await panel(c).count()); assert.ok(await c.page.locator('.logout-action').count()); assert.ok(!c.page.url().endsWith('/login'))
    await c.close(); cases += 1
  }
  {
    const c = await setup(); await c.open(); await panel(c).waitFor()
    const ack = c.hold(r => r.path.endsWith('/acknowledge'))
    await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click(); await ack.started.promise
    await c.go('/account'); await c.page.locator('.account-deletion-section button').click()
    const dialog = c.page.locator('dialog.account-deletion-dialog'); await dialog.locator('input[type=password]').waitFor()
    await dialog.locator('input[type=password]').fill('CombinedPassword1!'); await dialog.locator('input[type=checkbox]').check(); await dialog.locator('button[type=submit]').click()
    await c.page.waitForURL(origin + '/login'); ack.release.resolve(); await ack.released.promise; await tick(c)
    assert.equal(c.page.url(), origin + '/login'); assert.equal(await panel(c).count(), 0); assert.equal(await c.page.locator('.logout-action').count(), 0)
    await c.close(); cases += 1
  }
  const internalRow = (overrides = {}) => ({ ...adminItem(50), destination: 'InternalLink', roleIds: [1, 2, 3, 4, 5, 6], restaurantId: 88, targetPath: '/notifications?section=release#details', isPublished: true, publishedAtUtc: now, ...overrides })
  for (const role of [1, 5]) {
    const shared = { seen: new Set(), catalog: [internalRow()] }, c = await setup({ role, profiles: [], shared })
    await c.open(); await panel(c).getByText('Draft en', { exact: true }).waitFor()
    assert.equal(pending(c)[0].restaurantId, null, 'Customer/admin actor scope is not overwritten with the announcement restaurant')
    assert.equal(c.state.requests.some(r => /reservations|visits|orders/.test(r.path)), false, 'Targeted customer visibility needs no restaurant association or visit fetch')
    await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click(); await c.page.waitForURL(origin + internalRow().targetPath)
    assert.equal(receipts(c).length, 1); await c.close(); cases++
  }
  for (const role of [2, 3, 4, 6]) for (const matching of [false, true]) {
    const shared = { seen: new Set(), catalog: [internalRow()] }, c = await setup({ role, shared, profiles: [{ roleId: role, restaurantId: matching ? 88 : 1, restaurantName: 'Staff restaurant', isActive: true }] })
    await c.open(); await waitFor(() => pending(c).length === 1); await tick(c)
    if (matching) await panel(c).waitFor(); else assert.equal(await panel(c).count(), 0)
    assert.equal(receipts(c).length, 0); await c.close(); cases++
  }
  for (const role of [1, 2, 3, 4, 5, 6]) {
    const c = await setup({ role, shared: { seen: new Set(), catalog: [internalRow({ restaurantId: null })] } })
    await c.open(); await panel(c).waitFor(); assert.equal(receipts(c).length, 0); await c.close(); cases++
  }
  {
    const c = await setup({ shared: { seen: new Set(), catalog: [internalRow({ targetPath: '/admin/announcements' })] } })
    await c.open(); await panel(c).getByRole('button', { name: c.t('open'), exact: true }).click(); await c.page.waitForURL(origin + '/admin/announcements')
    assert.equal(c.state.requests.some(r => r.path.startsWith('/api/v1/admin/announcements')), false, 'Internal links never grant the linked route permission')
    await c.close(); cases++
  }
  for (const path of ['//evil.test', '/a?next=https%3A%2F%2Fevil.test', '/%252f%252fevil.test']) {
    const c = await setup({ shared: { seen: new Set(), catalog: [internalRow({ targetPath: path })] } })
    await c.open(); await waitFor(() => pending(c).length === 1); await tick(c)
    assert.equal(await panel(c).count(), 0); assert.equal(receipts(c).length, 0); await c.close(); cases++
  }
  const adminWrites = c => c.state.requests.filter(r => r.path.startsWith('/api/v1/admin/announcements') && r.method !== 'GET')
  for (const [code, missing] of [['AnnouncementChanged', false], [5202, false], ['AnnouncementChanged', true]]) {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: false, restaurantId: 2 })]
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    const submit = c.page.locator('.announcement-editor button[type=submit]')
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    c.state.rows[0].version = 2; c.state.rows[0].texts[0].title = 'Latest same-restaurant text'; c.state.adminError = { code, status: 409 }
    await c.page.locator('[data-announcement-title]').fill('Preserved stale draft')
    await submit.click(); await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Preserved stale draft', 'Conflict does not silently replace the draft')
    const recheck = c.hold(r => r.path.endsWith('/announcements/restaurants/2'))
    if (missing) c.state.restaurants = c.state.restaurants.filter(row => row.id !== 2)
    await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).click(); await recheck.started.promise
    assert.equal(await submit.isDisabled(), true, 'Reloading the same restaurant must await fresh validation')
    recheck.release.resolve(); await recheck.released.promise
    if (missing) {
      await c.page.getByText(c.t('restaurantUnavailable').replace('{{id}}', '2'), { exact: true }).waitFor()
      assert.equal(await restaurantTrigger(c).getAttribute('data-selected-id'), '2')
      assert.equal(await submit.isDisabled(), true, 'The old positive validation cannot enable an unavailable restaurant')
      c.state.restaurants.push({ id: 2, name: 'Restaurant B' })
      await restaurantField(c).getByRole('button', { name: c.t('refresh'), exact: true }).click()
    }
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Latest same-restaurant text')
    await c.page.locator('[data-announcement-title]').fill('Saved after same-restaurant conflict')
    await submit.click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    assert.deepEqual(adminWrites(c).map(row => JSON.parse(row.body).expectedVersion), [1, 2])
    assert.equal(c.state.rows[0].version, 3); assert.equal(c.state.rows[0].restaurantId, 2)
    assert.equal(c.state.rows[0].texts[0].title, 'Saved after same-restaurant conflict')
    await c.close(); cases++
  }
  const beginNew = async c => { await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('new'), exact: true }).click(); await chooseLink(c) }
  {
    const c = await setup({ role: 1 }), sameName = 'A restaurant with the same very long branch name '.repeat(4)
    c.state.restaurants = [{ id: 1, name: sameName }, { id: 2, name: sameName }]
    await beginNew(c)
    const select = restaurantTrigger(c), field = restaurantField(c)
    await select.click()
    await c.page.locator('dialog [data-restaurant-id="2"]').waitFor()
    assert.equal(await c.page.locator('dialog [data-restaurant-id="1"]').textContent(), sameName + ' (#1)')
    assert.equal(await c.page.locator('dialog [data-restaurant-id="2"]').textContent(), sameName + ' (#2)')
    assert.equal(await c.page.locator('dialog [data-restaurant-id=""]').textContent(), c.t('allRestaurants'))
    assert.equal(await c.page.locator('dialog [data-restaurant-id="0"]').count(), 0)
    await c.page.keyboard.press('Escape')
    assert.equal(await field.locator('.announcement-restaurant-id').count(), 0, 'Global context has no fake numeric ID')
    for (const id of ['2', '1']) {
      await chooseRestaurant(c, id)
      await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
      assert.equal(await select.getAttribute('data-selected-id'), id)
      assert.equal(await field.locator('.announcement-restaurant-id').innerText(), c.t('restaurantReference').replace('{{id}}', id))
      assert.ok(c.state.requests.some(r => r.path.endsWith('/announcements/restaurants/' + id)))
    }
    assert.equal(await c.page.getByLabel(c.e('linkDestination'), { exact: true }).inputValue(), 'CustomerProfile', 'Displaying an ID never rewrites the link')
    for (const [width, theme] of [[1440, 'light'], [320, 'dark']]) {
      await c.page.setViewportSize({ width, height: 1000 }); await c.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
      await field.scrollIntoViewIfNeeded()
      assert.equal(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      assert.equal(await field.locator('.announcement-restaurant-id').isVisible(), true)
      await c.page.screenshot({ path: path.join(output, `restaurant-id-${width}-${theme}.png`), fullPage: true, animations: 'disabled' })
    }
    await chooseRestaurant(c, '')
    assert.equal(await field.locator('.announcement-restaurant-id').count(), 0)
    assert.equal(adminWrites(c).length, 0)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    await chooseRestaurant(c, '2')
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    await chooseLink(c, 'CustomerOrders')
    for (const role of ['3', '4']) await c.page.locator(`.announcement-audience input[value="${role}"]`).check()
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    const body = JSON.parse(adminWrites(c)[0].body)
    assert.equal(body.destination, 'InternalLink'); assert.equal(body.restaurantId, 2); assert.equal(body.targetPath, '/orders'); assert.deepEqual(body.roleIds, [5, 3, 4])
    assert.equal(Object.hasOwn(body, 'nonce'), false, 'Local recovery identity is not a server idempotency contract')
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    assert.equal(await c.page.locator('input[data-announcement-path]').count(), 0, 'Raw path entry is not exposed')
    await c.page.getByLabel(c.e('linkDestination'), { exact: true }).selectOption('restaurant')
    await c.page.locator('.announcement-editor button[type=submit]').click()
    await c.page.getByText(c.t('invalidPath'), { exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 0)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: false })]
    c.state.restaurants = Array.from({ length: 90 }, (_, i) => ({ id: i + 1, name: 'Restaurant ' + (i + 1) }))
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    const select = restaurantTrigger(c)
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    assert.equal(await select.getAttribute('data-selected-id'), '88'); assert.ok(c.state.requests.some(r => r.path.endsWith('/restaurants/88')))
    assert.equal(await select.innerText(), 'Restaurant 88 (#88)', 'Selected-by-ID detail includes the authoritative ID outside the current page')
    await select.click()
    assert.equal(await c.page.locator('dialog [data-restaurant-id="1"]').textContent(), 'Restaurant 1 (#1)')
    assert.equal(await c.page.locator('.announcement-restaurant-id').innerText(), c.t('restaurantReference').replace('{{id}}', '88'))
    await c.page.getByRole('button', { name: c.t('moreRestaurants'), exact: true }).click(); await waitFor(() => c.state.requests.some(r => r.url.endsWith('afterId=30')))
    await c.page.getByRole('searchbox', { name: c.t('restaurantSearch') }).fill('Restaurant 2'); await c.page.getByRole('searchbox', { name: c.t('restaurantSearch') }).press('Enter')
    await c.page.waitForFunction(() => document.querySelectorAll('dialog [data-restaurant-id]').length === 13)
    assert.equal(await select.getAttribute('data-selected-id'), '88', 'Search/page changes do not reset selected context to global')
    assert.equal(await select.innerText(), 'Restaurant 88 (#88)')
    await c.page.keyboard.press('Escape')
    assert.equal(adminWrites(c).length, 0); await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: false })]
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    await c.page.getByText(c.t('restaurantUnavailable').replace('{{id}}', '88'), { exact: true }).waitFor()
    assert.equal(await restaurantTrigger(c).getAttribute('data-selected-id'), '88')
    assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    await chooseRestaurant(c, '')
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    assert.equal(await restaurantTrigger(c).getAttribute('data-selected-id'), ''); assert.equal(adminWrites(c).length, 0)
    await c.close(); cases++
  }
  for (const outcome of ['before', 'after']) {
    const c = await setup({ role: 1 }); await beginNew(c)
    await c.page.locator('.announcement-editor input[data-announcement-title]').fill('Preserved unknown draft')
    c.state.adminDrop = outcome
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('unknownWrite'), { exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 1); assert.equal(c.state.rows.length, outcome === 'after' ? 2 : 1)
    await c.page.reload(); await c.page.getByText(c.t('unknownWrite'), { exact: true }).waitFor()
    assert.equal(await c.page.locator('.announcement-editor input[data-announcement-title]').inputValue(), 'Preserved unknown draft')
    assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    await c.page.getByRole('button', { name: c.t('checkRecords'), exact: true }).click()
    await c.page.getByRole('button', { name: c.t('resumeDraft'), exact: true }).click()
    assert.equal(await c.page.locator('.announcement-editor input[data-announcement-title]').inputValue(), 'Preserved unknown draft')
    await c.page.getByRole('button', { name: c.t('checkRecords'), exact: true }).click()
    await c.page.locator('.announcement-admin-item').filter({ hasText: 'Draft en' }).getByRole('button', { name: c.t('edit'), exact: true }).click()
    await c.page.getByRole('dialog').getByText(c.t('reconcileExplanation'), { exact: true }).waitFor()
    await c.page.locator('.confirm-dialog .ui-button-danger').click()
    await c.page.locator('.announcement-editor input[data-announcement-title]').waitFor()
    assert.equal(await c.page.locator('.announcement-editor input[data-announcement-title]').inputValue(), 'Draft az')
    assert.equal(await c.page.getByText(c.t('saved'), { exact: true }).count(), 0, 'Human record selection does not manufacture original write success')
    assert.equal(adminWrites(c).length, 1)
    assert.equal(await c.page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementWrite.'))), false)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: false })]; c.state.restaurants.push({ id: 88, name: 'Outside first page' })
    await c.open('/admin/announcements')
    const old = c.hold(r => r.path.endsWith('/restaurants/88'))
    await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click(); await old.started.promise
    await chooseRestaurant(c, '2')
    await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    old.release.resolve(); await old.released.promise; await tick(c)
    assert.equal(await restaurantTrigger(c).getAttribute('data-selected-id'), '2')
    assert.equal(adminWrites(c).length, 0)
    await restaurantTrigger(c).click()
    const stale = c.hold(r => r.path.endsWith('/restaurants') && r.url.includes('search=Restaurant+A'))
    const search = c.page.getByRole('searchbox', { name: c.t('restaurantSearch') })
    await search.fill('Restaurant A'); await search.press('Enter'); await stale.started.promise
    await search.fill('Restaurant B')
    const fresh = c.page.waitForResponse(response => { const url = new URL(response.url()); return url.pathname.endsWith('/announcements/restaurants') && url.searchParams.get('search') === 'Restaurant B' })
    await search.press('Enter'); await fresh
    await c.page.locator('dialog [role=option]').filter({ hasText: 'Restaurant B' }).waitFor({ state: 'attached' })
    stale.release.resolve(); await stale.released.promise; await tick(c)
    assert.equal(await c.page.locator('dialog [role=option]').filter({ hasText: 'Restaurant A' }).count(), 0)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    await c.page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) { if (key.startsWith('ecafe.announcementWrite.')) throw Error('Synthetic unavailable storage'); return set.call(this, key, value) } })
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('recoveryUnavailable'), { exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 0, 'A write needs working scoped recovery storage first')
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    const held = c.hold(r => r.path === '/api/v1/admin/announcements' && r.method === 'POST')
    await c.page.locator('.announcement-editor button[type=submit]').click(); await held.started.promise
    await c.go('/login'); await c.page.locator('input[type=email]').fill('fresh@example.com'); await c.page.locator('input[type=password]').fill('FreshPassword1!'); await c.page.locator('.auth-card button[type=submit]').click()
    await c.page.locator('.user-pill strong').filter({ hasText: 'Fresh' }).waitFor()
    held.release.resolve(); await held.released.promise; await tick(c)
    assert.equal(await c.page.locator('.announcement-editor').count(), 0); assert.equal(await c.page.getByText(c.t('saved'), { exact: true }).count(), 0)
    assert.equal(adminWrites(c).length, 1); await c.close(); cases++
  }
  for (const language of ['az', 'en', 'ru']) {
    const c = await setup({ role: 1, language }); await c.open('/admin/announcements')
    await c.page.getByRole('button', { name: c.t('new'), exact: true }).click()
    await c.page.reload(); await c.page.locator('.announcement-editor').waitFor()
    assert.equal(await c.page.getByLabel(c.e('linkDestination'), { exact: true }).inputValue(), '', 'Blank new form remains open after refresh')
    await chooseRestaurant(c, '2')
    await c.page.getByRole('tab', { name: 'RU', exact: true }).click()
    await c.page.locator('[data-announcement-title]').fill('Черновик после обновления')
    await c.page.locator('.announcement-editor textarea').fill('Локальный текст, ещё не отправлен')
    await chooseLink(c)
    await c.page.locator('.announcement-audience input:checked').uncheck()
    await c.page.locator('.announcement-extra summary').click()
    await c.page.locator('input[type=datetime-local]').fill('2027-01-03T12:30')
    await c.page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementEditor.') && JSON.parse(sessionStorage[key]).expiry === '2027-01-03T12:30'))
    await c.page.reload(); await c.page.locator('.announcement-editor').waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Черновик после обновления')
    assert.equal(await c.page.locator('.announcement-editor textarea').inputValue(), 'Локальный текст, ещё не отправлен')
    assert.equal(await c.page.getByLabel(c.e('linkDestination'), { exact: true }).inputValue(), 'CustomerProfile')
    assert.equal(await c.page.locator('.announcement-audience input:checked').count(), 0)
    assert.equal(await c.page.locator('input[type=datetime-local]').inputValue(), '2027-01-03T12:30')
    assert.equal(await c.page.getByRole('tab', { name: 'RU', exact: true }).getAttribute('aria-selected'), 'true')
    assert.equal(await restaurantTrigger(c).getAttribute('data-selected-id'), '2')
    await c.page.locator('.announcement-restaurant-id').getByText(c.t('restaurantReference').replace('{{id}}', '2'), { exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 0, 'Refresh is read-only, not an automatic save')
    for (const width of [1440, 320]) {
      await c.page.setViewportSize({ width, height: 1000 })
      await c.page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), width === 320 ? 'dark' : 'light')
      assert.equal(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await c.page.screenshot({ path: path.join(output, `editor-refresh-${language}-${width}.png`), fullPage: true })
    }
    await c.page.getByRole('button', { name: c.t('back'), exact: true }).click()
    await c.page.getByRole('button', { name: c.e('discard'), exact: true }).click()
    await c.page.waitForFunction(() => !Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementEditor.')))
    await c.page.reload(); await c.page.getByRole('button', { name: c.t('new'), exact: true }).waitFor()
    assert.equal(await c.page.locator('.announcement-editor').count(), 0, 'Explicit return to list remains a list on refresh')
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/announcements')
    await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    await c.page.locator('[data-announcement-title]').fill('Unsent legacy edit')
    await c.page.reload(); await c.page.locator('.announcement-editor').waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Unsent legacy edit')
    assert.equal(adminWrites(c).length, 0)
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    assert.equal(adminWrites(c)[0].method, 'PUT'); assert.equal(JSON.parse(adminWrites(c)[0].body).expectedVersion, 1)
    await c.close(); cases++
  }
  for (const changed of ['version', 'deleted', 'published']) {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: false, restaurantId: 2 })]
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    await c.page.locator('[data-announcement-title]').fill('Preserve my local changes')
    await c.page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementEditor.') && JSON.parse(sessionStorage[key]).draft.texts[0].title === 'Preserve my local changes'))
    if (changed === 'deleted') c.state.rows = []
    else { c.state.rows[0].version = 2; c.state.rows[0].texts[0].title = 'Latest server draft'; if (changed === 'published') c.state.rows[0].isPublished = true }
    await c.page.reload(); await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Preserve my local changes')
    assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    assert.equal(adminWrites(c).length, 0)
    if (changed !== 'deleted') {
      await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).click()
      assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Latest server draft')
      if (changed === 'published') assert.equal(await c.page.locator('.announcement-editor button[type=submit]').count(), 0)
      else { await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled); await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor(); assert.equal(JSON.parse(adminWrites(c)[0].body).expectedVersion, 2) }
    }
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    await c.page.locator('[data-announcement-title]').fill('Recheck permission before showing draft')
    await c.page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementEditor.') && JSON.parse(sessionStorage[key]).draft.texts[0].title === 'Recheck permission before showing draft'))
    const held = c.hold(r => r.path.endsWith('/capabilities'))
    c.state.capabilities = null
    await c.page.reload(); await held.started.promise
    assert.equal(await c.page.locator('.announcement-editor').count(), 0)
    held.release.resolve(); await c.page.getByText(c.t('failed'), { exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 0)
    c.state.capabilities = { roleIds: [1, 2, 3, 4, 5, 6], maximumTargetPathLength: 2048, maximumTitleLength: 120, maximumBodyLength: 600 }
    await c.page.getByRole('button', { name: c.t('refresh'), exact: true }).click(); await c.page.locator('.announcement-editor').waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Recheck permission before showing draft')
    assert.equal(adminWrites(c).length, 0)
    await c.close(); cases++
  }
  for (const deleted of [false, true]) {
    const c = await setup({ role: 1 }); c.state.rows = [adminItem(2_147_483_647)]
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('edit'), exact: true }).click()
    await c.page.locator('[data-announcement-title]').fill('Unsent maximum-ID draft')
    await c.page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.announcementEditor.') && JSON.parse(sessionStorage[key]).draft.texts[0].title === 'Unsent maximum-ID draft'))
    if (deleted) c.state.rows = []
    await c.page.reload(); await c.page.locator('.announcement-editor').waitFor()
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Unsent maximum-ID draft')
    assert.equal(c.state.requests.some(r => r.method === 'GET' && Number(new URL(r.url).searchParams.get('beforeId')) > 2_147_483_647), false, 'Restore never exceeds the real Int32 query bound')
    assert.equal(adminWrites(c).length, 0, 'Restoring even the maximum ID is read-only')
    if (deleted) {
      await c.page.getByRole('button', { name: c.t('reloadLatest'), exact: true }).waitFor()
      assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
      assert.equal(c.state.rows.length, 0, 'Deleted IDs are not recreated by recovery')
    } else {
      await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
      await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
      assert.equal(adminWrites(c).length, 1); assert.equal(adminWrites(c)[0].method, 'PUT')
      assert.equal(adminWrites(c)[0].path, '/api/v1/admin/announcements/2147483647')
      assert.equal(JSON.parse(adminWrites(c)[0].body).expectedVersion, 1); assert.equal(c.state.rows[0].version, 2)
    }
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    await chooseRestaurant(c, '1'); await c.page.locator('.announcement-audience input[value="3"]').check()
    const summary = c.page.locator('.announcement-editor .announcement-audience-summary')
    assert.ok((await summary.innerText()).includes(c.e('customerAudience')))
    assert.ok((await summary.innerText()).includes(c.e('staffAudience').replace('{{id}}', '1').replace('{{roles}}', 'Manager')))
    await chooseLink(c, 'restaurant')
    await c.page.locator('.announcement-link-builder .announcement-restaurant-trigger').click(); await c.page.locator('dialog [data-restaurant-id="2"]').click()
    await c.page.getByLabel(c.e('linkSection'), { exact: true }).selectOption('reviews')
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    const body = JSON.parse(adminWrites(c)[0].body)
    assert.equal(body.restaurantId, 1); assert.equal(body.targetPath, '/restaurants/2#restaurant-reviews'); assert.deepEqual(body.roleIds, [5, 3])
    assert.equal(await c.page.locator('input[data-announcement-path]').count(), 0)
    await c.close(); cases++
  }
  {
    const shared = { seen: new Set(), catalog: [] }, c = await setup({ role: 1, shared }); await beginNew(c)
    for (const language of ['az', 'en', 'ru']) {
      await c.page.getByRole('tab', { name: language.toUpperCase(), exact: true }).click()
      await c.page.locator('[data-announcement-title]').fill('Announcement ' + language); await c.page.locator('[data-announcement-body]').fill('Message ' + language)
      if (language !== 'en') await c.page.getByLabel(c.e('buttonText'), { exact: true }).fill(language === 'az' ? 'Rəylərə bax' : 'Посмотреть отзывы')
    }
    await c.page.getByRole('tab', { name: 'AZ', exact: true }).click()
    const upload = c.hold(r => r.path === '/api/v1/file/upload')
    await c.page.locator('[data-announcement-image]').setInputFiles({ name: 'announcement.jpg', mimeType: 'image/jpeg', buffer: imageBytes }); await upload.started.promise
    assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    assert.equal(await c.page.getByRole('button', { name: c.t('preview'), exact: true }).isDisabled(), true)
    assert.equal(adminWrites(c).length, 0, 'Upload is not a draft save')
    upload.release.resolve(); await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    await c.page.locator('.announcement-composer-aside img.announcement-image').waitFor()
    assert.equal(await c.page.locator('.announcement-composer-aside img').evaluate(img => img.src.startsWith('blob:')), true)
    await openReview(c)
    const publish = c.page.getByRole('button', { name: c.t('publish'), exact: true })
    assert.equal(await publish.isDisabled(), true)
    const held = c.hold(r => r.path === '/api/v1/admin/announcements' && r.method === 'POST')
    await c.page.locator('.announcement-editor button[type=submit]').click({ clickCount: 2 }); await held.started.promise; assert.equal(adminWrites(c).length, 1)
    held.release.resolve(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    assert.equal(c.state.requests.some(r => r.path.endsWith('/publish')), false)
    const saved = JSON.parse(adminWrites(c)[0].body)
    assert.equal(saved.imageFileId, 91); assert.deepEqual(saved.texts.map(t => t.buttonLabel), ['Rəylərə bax', null, 'Посмотреть отзывы'])
    await publish.click(); await c.page.locator('.confirm-dialog .ui-button-primary').click(); await c.page.getByRole('button', { name: c.t('unpublish'), exact: true }).waitFor()
    assert.equal(adminWrites(c).length, 2, 'Save and publish remain separate')
    for (const language of ['az', 'en', 'ru']) {
      const consumer = await setup({ language, shared }); await consumer.open(); await panel(consumer).waitFor()
      const label = language === 'en' ? consumer.t('open') : language === 'az' ? 'Rəylərə bax' : 'Посмотреть отзывы'
      assert.equal(await panel(consumer).getByRole('button', { name: label, exact: true }).count(), 1)
      await consumer.page.waitForFunction(() => document.querySelector('.announcement-panel img')?.naturalWidth > 0)
      assert.equal(await panel(consumer).locator('img').evaluate(img => img.src.startsWith('blob:')), true)
      assert.equal(consumer.state.requests.filter(r => r.path.endsWith('/image')).length, 1)
      await consumer.close(); cases++
    }
    await c.close(); cases++
  }
  for (const failure of ['svg', 'upload', 'disabled-policy']) {
    const c = await setup({ role: 1 }); if (failure === 'disabled-policy') c.state.capabilities.image = null
    await beginNew(c)
    if (failure === 'disabled-policy') assert.equal(await c.page.getByRole('button', { name: c.e('chooseImage'), exact: true }).isDisabled(), true)
    else {
      c.state.uploadError = failure === 'upload'
      await c.page.locator('[data-announcement-image]').setInputFiles({ name: failure === 'svg' ? 'unsafe.svg' : 'photo.jpg', mimeType: failure === 'svg' ? 'image/svg+xml' : 'image/jpeg', buffer: failure === 'svg' ? Buffer.from('<svg/>') : imageBytes })
      await c.page.getByText(c.e('uploadFailed'), { exact: true }).waitFor()
      assert.equal(c.state.requests.filter(r => r.path === '/api/v1/file/upload').length, failure === 'svg' ? 0 : 1)
    }
    assert.equal(adminWrites(c).length, 0)
    await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('saved'), { exact: true }).waitFor()
    assert.equal(JSON.parse(adminWrites(c)[0].body).imageFileId, null)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    await c.page.locator('[data-announcement-title]').fill('Unsent image and label'); await c.page.getByLabel(c.e('buttonText'), { exact: true }).fill('Preserve this label')
    await c.page.locator('[data-announcement-image]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: imageBytes }); await c.page.waitForFunction(() => !document.querySelector('.announcement-editor button[type=submit]').disabled)
    c.state.adminDrop = 'after'; await c.page.locator('.announcement-editor button[type=submit]').click(); await c.page.getByText(c.t('unknownWrite'), { exact: true }).waitFor()
    const original = await c.page.evaluate(() => Object.entries(sessionStorage).find(([key]) => key.startsWith('ecafe.announcementWrite.'))[1])
    await c.page.reload(); await c.page.getByText(c.t('unknownWrite'), { exact: true }).waitFor()
    assert.equal(await c.page.evaluate(() => Object.entries(sessionStorage).find(([key]) => key.startsWith('ecafe.announcementWrite.'))[1]), original)
    assert.equal(JSON.parse(original).draft.imageFileId, 91); assert.equal(JSON.parse(original).draft.texts[0].buttonLabel, 'Preserve this label')
    assert.equal(adminWrites(c).length, 1); assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    assert.equal(await c.page.getByText(c.e('savedDraft'), { exact: true }).count(), 0)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c); await c.page.locator('[data-announcement-title]').fill('Exit protection')
    await c.page.getByRole('button', { name: c.t('back'), exact: true }).click()
    const dialog = c.page.locator('dialog.announcement-dialog'); await dialog.waitFor(); await c.page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' })
    assert.equal(await c.page.locator('[data-announcement-title]').inputValue(), 'Exit protection')
    await c.page.getByRole('button', { name: c.t('back'), exact: true }).click(); await dialog.getByRole('button', { name: c.e('saveAndLeave'), exact: true }).click()
    await c.page.getByRole('button', { name: c.t('new'), exact: true }).waitFor(); assert.equal(adminWrites(c).length, 1)
    await c.page.reload(); await c.page.getByRole('button', { name: c.t('new'), exact: true }).waitFor(); assert.equal(await c.page.locator('.announcement-editor').count(), 0)
    await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); await beginNew(c)
    const trigger = restaurantTrigger(c); await trigger.focus(); await trigger.press('ArrowDown')
    await c.page.getByRole('searchbox', { name: c.t('restaurantSearch') }).waitFor()
    assert.equal(await c.page.getByRole('searchbox', { name: c.t('restaurantSearch') }).evaluate(el => el === document.activeElement), true)
    await c.page.keyboard.press('Tab'); await c.page.keyboard.press('Tab'); await c.page.keyboard.press('ArrowDown'); await c.page.keyboard.press('Enter')
    await c.page.locator('dialog.announcement-dialog').waitFor({ state: 'detached' })
    assert.equal(await trigger.getAttribute('data-selected-id'), '1')
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true)
    assert.equal(adminWrites(c).length, 0)
    await c.close(); cases++
  }
  {
    const shared = { seen: new Set(), catalog: [internalRow({ restaurantId: null, imageFileId: 91 })] }
    const c = await setup({ shared }); c.state.imageError = true
    await c.open(); await panel(c).getByText(c.e('imageFailed'), { exact: true }).waitFor()
    assert.equal(await panel(c).locator('img').count(), 0); assert.ok((await panel(c).innerText()).includes('Draft en'))
    assert.equal(receipts(c).length, 0)
    await c.close(); cases++
  }
  {
    const shared = { seen: new Set(), catalog: [internalRow({ restaurantId: null, imageFileId: 91 })] }, c = await setup({ shared })
    const held = c.hold(r => r.path.endsWith('/image') && r.uid === '42')
    await c.open(); await held.started.promise
    await c.go('/login'); await c.page.locator('input[type=email]').fill('fresh@example.com'); await c.page.locator('input[type=password]').fill('FreshPassword1!'); await c.page.locator('.auth-card button[type=submit]').click()
    await c.page.locator('.user-pill strong').filter({ hasText: 'Fresh' }).waitFor(); await c.go('/notifications')
    await panel(c).getByText(c.e('imageFailed'), { exact: true }).waitFor()
    held.release.resolve(); await held.released.promise; await tick(c)
    assert.equal(await panel(c).locator('img').count(), 0, 'Old identity image bytes cannot populate a new actor panel')
    assert.ok(await c.page.locator('.logout-action').count()); await c.close(); cases++
  }
  {
    const c = await setup({ role: 1 }); c.state.rows = [internalRow({ isPublished: true })]
    await c.open('/admin/announcements'); await c.page.getByRole('button', { name: c.t('preview'), exact: true }).click()
    await c.page.getByText(c.t('restaurantUnavailable').replace('{{id}}', '88'), { exact: true }).waitFor()
    const unpublish = c.page.locator('.announcement-editor').getByRole('button', { name: c.t('unpublish'), exact: true })
    assert.equal(await unpublish.isEnabled(), true)
    await unpublish.click(); await c.page.locator('.confirm-dialog .ui-button-danger').click()
    await c.page.locator('.announcement-editor button[type=submit]').waitFor()
    assert.equal(await c.page.locator('.announcement-editor button[type=submit]').isDisabled(), true)
    assert.equal(adminWrites(c).length, 1); assert.ok(adminWrites(c)[0].path.endsWith('/unpublish'))
    await c.close(); cases++
  }
  assert.deepEqual(errors, [])
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify({ status: 'pass', cases, screenshots: fs.readdirSync(output).filter(file => file.endsWith('.png')).length, errors, scope: 'built application, synthetic HTTP/WebSocket fixtures; no production or combined real-backend E2E' }, null, 2))
  console.log(`PASS ${cases} announcement browser scenarios: roles1-6, actual header role, verified/profile chooser gating, nonmodal/deferral, 3-card receipts, mixed rollout/errors, scope races, cross-device seen, admin guards/drafts/publish/version conflicts and AZ/EN/RU desktop/mobile/light/dark`)
} catch (error) {
  if (lastContext && !lastContext.page.isClosed()) { fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ cases, url: lastContext.page.url(), text: await lastContext.page.locator('body').innerText(), requests: lastContext.state.requests }, null, 2)); await lastContext.page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }) }
  throw error
} finally { await browser.close() }
