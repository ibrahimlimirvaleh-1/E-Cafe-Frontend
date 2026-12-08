import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { contextData, operation, quote, workspaceDetail } from './manager-refund-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { build } = createRequire(import.meta.url)('esbuild')
const strictBuild = await build({ stdin: { contents: "import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter,Routes,Route} from 'react-router-dom';import {ManagerRefundPage} from './src/pages/admin/ManagerRefundPage';import './src/shared/i18n/i18n';createRoot(document.getElementById('root')).render(<React.StrictMode><MemoryRouter initialEntries={['/admin/orders/1048/refund?restaurantId=1&sourcePaymentId=51&refundId=90']}><Routes><Route path='/admin/orders/:orderId/refund' element={<ManagerRefundPage/>}/></Routes></MemoryRouter></React.StrictMode>)", loader: 'jsx', resolveDir: process.cwd() }, jsx: 'automatic', bundle: true, write: false, format: 'esm', platform: 'browser', define: { 'process.env.NODE_ENV': '"development"' }, loader: { '.css': 'empty' }, plugins: [{ name: 'strict-only-auth', setup(b) {
  b.onResolve({ filter: /\/AuthContext$/ }, () => ({ path: 'auth', namespace: 'strict' })); b.onResolve({ filter: /\/tokenStorage$/ }, () => ({ path: 'token', namespace: 'strict' })); b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'strict' }))
  b.onLoad({ filter: /.*/, namespace: 'strict' }, ({ path }) => ({ contents: path === 'auth' ? "const auth={user:{userId:'42',roleId:'3',restaurantId:'1',name:'QA',surname:'Strict',profiles:[],permissions:['ManagePayments']},scopeRevision:'1:strict',isProfileVerified:true,isCurrentSession:()=>true};export const useAuth=()=>auth" : path === 'token' ? `export const getAccessToken=()=> '${'h.' + Buffer.from(JSON.stringify({ sessionId: 'strict42' })).toString('base64url') + '.s'}'` : "export class ApiError extends Error {constructor(statusCode,message,code){super(message);this.statusCode=statusCode;this.code=code}};export const normalizeCaughtApiError=(e,f)=>({message:e.message||f});export const httpClient=async(path,init={})=>{const r=await fetch('/api/v1'+path,{...init,headers:{'Content-Type':'application/json','X-Active-Role-Id':'3','X-Active-Restaurant-Id':'1'}});const j=await r.json();if(!r.ok)throw new ApiError(r.status,j.message,j.code);return j}" }))
} }] })
const origin = 'https://manager-refunds.test', dist = path.resolve('dist'), shots = path.join(dist, 'manager-refund')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`, 'utf8'))]))
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let checks = 0, screenshots = 0
const check = (a, e, hint) => { assert.deepEqual(a, e, hint); checks++ }
const defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { resolve, promise } }
async function until(predicate) { const end = Date.now() + 10000; while (!predicate()) { assert.ok(Date.now() < end, 'Mock state timeout'); await new Promise(r => setTimeout(r, 10)) } }
const target = '/admin/orders/1048/refund?restaurantId=1'
async function fixture({ language = 'az', role = 3, globalRole = role, patch, initial, strict = false, start = target } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const state = { role, globalRole, user: '42', language, operation: initial || null, requests: [], errors: [], holds: [], createError: '', contextError: 0, errorCode: '', patch, sockets: [] }
  const profiles = () => [1, 2].map(restaurantId => ({ restaurantId, restaurantName: 'Local test ' + restaurantId, roleId: state.role, roleName: 'QA', isActive: true }))
  const profile = () => ({ userId: state.user, name: state.user === '84' ? 'Fresh' : 'QA', surname: 'Refunds', roleId: state.globalRole, restaurantId: [1, 5].includes(state.role) ? null : 1, isActive: true, profiles: [1, 5].includes(state.role) ? [] : profiles(), permissions: ['ViewReports', 'ManagePayments'] })
  const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(state.globalRole), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-' + state.user, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.signature'
  await context.addInitScript(({ language, role }) => { localStorage.setItem('ecafe.language', language); if (![1, 5].includes(role) && !localStorage.getItem('ecafe.activeProfile.42')) localStorage.setItem('ecafe.activeProfile.42', '1:' + role) }, { language, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => { state.sockets.push(socket); socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }) })
  const ping = setInterval(() => { for (const s of state.sockets) { try { s.send('{"type":6}\x1e') } catch {} } }, 5000)
  const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  const failure = (route, status, code = 'FixtureError') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic request failed' }) })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (strict && p === '/strict.html') return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script type="module" src="/strict.js"></script>' })
    if (strict && p === '/strict.js') return route.fulfill({ contentType: 'text/javascript', body: strictBuild.outputFiles[0].text })
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fake', connectionToken: 'fake', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/v1/')) {
      const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
      if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
      return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
    }
    const rec = { path: p, method: req.method(), body: req.postDataJSON(), role: req.headers()['x-active-role-id'], restaurant: req.headers()['x-active-restaurant-id'] }; state.requests.push(rec)
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json(route, { accessToken: token() })
    if (p.includes('/user/logout')) return route.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(route, profile())
    if (p.includes('/localization/preference')) return json(route, { language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'local', fallbackLanguage: 'az', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: Number(rec.role) || role, restaurantId: Number(rec.restaurant) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p.endsWith('/orders/workspace/restaurants')) return json(route, { items: [{ id: 1, name: 'Local test', branchName: 'Test branch', timeZone: 'Asia/Baku' }], pageIndex: 1, totalCount: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/orders/workspace/1048')) return json(route, workspaceDetail())
    if (!p.includes('/orders/1048/refunds')) return json(route, {})
    const held = state.holds.find(h => !h.used && h.match(rec)); if (held) { held.used = true; held.started.resolve(); await held.release.promise }
    if (state.role !== 3 || rec.role !== '3' || rec.restaurant !== '1') return failure(route, 403, 'AccessDenied')
    const suffix = p.split('/refunds')[1]
    if (suffix === '' && req.method() === 'GET') { if (state.contextError) return failure(route, state.contextError); const c = contextData(state.operation); state.patch?.(c); return json(route, c) }
    if (suffix === '/quote') return json(route, quote())
    if (suffix === '' && req.method() === 'POST') {
      if (state.createError === 'business') return failure(route, 409, state.errorCode || 'OrderRefundQuoteChanged')
      if (state.createError === '401') return failure(route, 401, 'SessionInvalid')
      if (state.createError === '503') return failure(route, 503)
      if (state.createError !== 'lost-before') state.operation = operation('pending', rec.body)
      if (['lost-before', 'lost-after'].includes(state.createError)) return route.abort('failed')
      return json(route, state.operation)
    }
    if (suffix.startsWith('/by-request/')) return state.operation?.requestId === suffix.split('/').at(-1) ? json(route, state.operation) : failure(route, 404, 'OrderRefundNotFound')
    if (suffix === '/90') return state.operation ? json(route, state.operation) : failure(route, 404, 'OrderRefundNotFound')
    if (suffix === '/90/refresh') return json(route, state.operation)
    if (suffix === '/90/simulate') { state.operation = operation(rec.body.status, state.operation); return json(route, state.operation) }
    return failure(route, 404)
  })
  const makePage = async () => { const page = await context.newPage(); page.on('pageerror', e => state.errors.push(e.message)); page.setDefaultTimeout(10000); return page }
  const page = await makePage(); await page.goto(origin + (strict ? '/strict.html' : start))
  return { context, page, state, newPage: makePage, t: key => catalogs[language]['ui.managerRefund.' + key],
    hold(match) { const h = { match, used: false, started: defer(), release: defer() }; state.holds.push(h); return h },
    async close() { for (const h of state.holds) h.release.resolve(); clearInterval(ping); await context.close(); check(state.errors, []); check(state.requests.filter(r => /cancel|stock|payment\/create/.test(r.path)), [], 'No cancellation, stock or payment mutations') },
  }
}
const createRequests = f => f.state.requests.filter(r => r.path.endsWith('/refunds') && r.method === 'POST')
async function loaded(page) { await page.locator('.manager-refund-product').first().waitFor() }
async function select(f, page = f.page) { await loaded(page); await page.locator('.manager-refund-product input[type=checkbox]').first().check(); await page.getByRole('textbox', { name: f.t('reason'), exact: true }).fill('Customer requested a refund'); await page.getByRole('textbox', { name: f.t('managerNote'), exact: true }).fill('Verified original payment and selected quantity'); await page.getByRole('button', { name: f.t('reviewAction'), exact: true }).click(); await page.locator('.manager-refund-consent input').waitFor() }
async function submit(f, page = f.page) { await page.locator('.manager-refund-consent input').check(); await page.getByRole('button', { name: f.t('submitTest'), exact: true }).click() }
async function capture(f, label) {
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label + ' overflow')
  check((await f.page.locator('main').textContent()).includes('ui.managerRefund.'), false, label + ' unresolved translations')
  check(await f.page.locator('.manager-refund-actions').evaluate(el => [...el.children].filter(e => e.getBoundingClientRect().width).every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && e.scrollWidth <= e.clientWidth + 2 })), true, label + ' action sizing')
  await f.page.screenshot({ path: path.join(shots, label + '.png'), fullPage: true, animations: 'disabled' }); screenshots++
}
async function captureQuantityFeedback(f, quantity, warning, language) {
  for (const width of [320, 390, 1440]) {
    for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 })
      await f.page.evaluate(value => document.documentElement.dataset.theme = value, theme)
      check(
        await quantity.evaluate(element => getComputedStyle(element).borderTopColor),
        await warning.evaluate(element => getComputedStyle(element).color),
        'Invalid input border uses theme error color',
      )
      await capture(f, `quantity-exceeded-${language}-${width}-${theme}`)
    }
  }
}
try {
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language, patch: c => { c.payments[0].lines[0].refundableQuantity = 1; c.payments[0].lines[1].refundableQuantity = 0 } })
    await loaded(f.page)
    const product = f.page.locator('.manager-refund-product').first(), quantity = product.locator('input[type=number]'), checkbox = product.locator('input[type=checkbox]')
    const warning = product.locator('.manager-refund-quantity-error'), review = f.page.getByRole('button', { name: f.t('reviewAction'), exact: true })
    const financialPosts = () => f.state.requests.filter(r => r.method === 'POST' && /\/refunds(?:\/quote)?$/.test(r.path))
    check(await warning.textContent(), '', 'Untouched row has no warning')
    check(await f.page.locator('.manager-refund-product').nth(1).locator('input[type=checkbox]').isDisabled(), true)
    check(await f.page.locator('.manager-refund-product').nth(1).locator('.manager-refund-quantity-error').textContent(), '', 'Zero-limit disabled row has no warning')
    check(new Set(await f.page.locator('.manager-refund-quantity-error').evaluateAll(elements => elements.map(e => e.id))).size, 2, 'Unique error IDs per line')
    await checkbox.check(); await f.page.getByRole('textbox', { name: f.t('reason'), exact: true }).fill('Valid refund reason'); await f.page.getByRole('textbox', { name: f.t('managerNote'), exact: true }).fill('Valid manager note')
    check(await review.isEnabled(), true)
    await quantity.fill('2')
    check(await quantity.inputValue(), '2', 'Over-limit value is preserved, never silently clamped')
    check(await f.page.locator('.manager-refund-section > header > span').first().textContent(), f.t('selectedCount').replace('{{count}}', '2'), 'Entered item count semantics are unchanged')
    check(await warning.textContent(), f.t('quantityExceeded').replace('{{count}}', '1'))
    check(await quantity.getAttribute('aria-invalid'), 'true')
    check(await quantity.getAttribute('aria-describedby'), await warning.getAttribute('id'))
    check(await warning.getAttribute('role'), 'status'); check(await warning.getAttribute('aria-live'), 'polite'); check(await warning.getAttribute('aria-atomic'), 'true')
    check(await quantity.evaluate(el => document.activeElement === el), true, 'Validation does not move keyboard focus')
    check(await review.isDisabled(), true)
    await captureQuantityFeedback(f, quantity, warning, language)
    const errorId = await warning.getAttribute('id')
    for (const raw of ['', '0', '-1', '1.5', '1e1', '9007199254740992']) {
      await quantity.fill(raw)
      check(await warning.textContent(), f.t('quantityInvalid'), 'Invalid whole number is explained: ' + raw)
      check(await quantity.getAttribute('aria-invalid'), 'true'); check(await warning.getAttribute('id'), errorId)
      check(await quantity.evaluate(el => document.activeElement === el), true)
      check(await review.isDisabled(), true); await review.evaluate(el => el.click()); await quantity.press('Enter')
      check(financialPosts().length, 0, 'Invalid quantity sends neither quote nor create')
    }
    await quantity.fill(''); await quantity.pressSequentially('e'); check(await warning.textContent(), f.t('quantityInvalid'), 'Browser-sanitized nonnumeric input is not silently invalid')
    await quantity.fill('2'); await checkbox.uncheck()
    check(await warning.textContent(), '', 'Deselect clears warning'); check(await quantity.getAttribute('aria-invalid'), null); check(await quantity.getAttribute('aria-describedby'), null)
    await checkbox.check(); check(await quantity.inputValue(), '1'); check(await warning.textContent(), ''); check(await review.isEnabled(), true)
    await quantity.fill('2'); await quantity.fill('1')
    check(await warning.textContent(), ''); check(await quantity.getAttribute('aria-invalid'), null); check(await quantity.getAttribute('aria-describedby'), null)
    check(await review.isEnabled(), true); check(financialPosts().length, 0)
    await review.click(); await f.page.locator('.manager-refund-consent input').waitFor()
    check(financialPosts().length, 1, 'Corrected quantity permits one quote only'); check(financialPosts()[0].path.endsWith('/quote'), true); check(financialPosts()[0].body.items, [{ orderItemId: 91, quantity: 1 }]); check(createRequests(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture(); await loaded(f.page); const product = f.page.locator('.manager-refund-product').first(); await product.locator('input[type=checkbox]').check(); await product.locator('input[type=number]').fill('3')
    check(await product.locator('.manager-refund-quantity-error').textContent(), f.t('quantityExceeded').replace('{{count}}', '2'), 'Message uses server limit, not hardcoded one'); await f.close()
  }
  { const f = await fixture({ strict: true, initial: operation('unknown') }); try { await f.page.locator('[data-outcome=unknown]').waitFor() } catch (e) { console.error('StrictMode diagnostics', f.state.errors, f.state.requests, await f.page.locator('body').textContent()); throw e } check(await f.page.locator('.manager-refund-result').count(), 1, 'Development StrictMode cleanup and second setup load operation'); check(createRequests(f).length, 0); await f.close() }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); await loaded(f.page)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `select-${language}-${width}-${theme}`) }
    check(await f.page.getByRole('button', { name: f.t('reviewAction'), exact: true }).isDisabled(), true)
    await select(f); check(await f.page.getByRole('button', { name: f.t('submitTest'), exact: true }).isDisabled(), true)
    for (const width of [320, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `review-${language}-${width}-${theme}`) }
    await f.page.keyboard.press('Escape'); await loaded(f.page); await f.page.getByRole('button', { name: f.t('reviewAction'), exact: true }).click(); await submit(f)
    await f.page.locator('[data-outcome=pending]').waitFor(); check(createRequests(f).length, 1)
    const body = createRequests(f)[0].body; check(Object.keys(body).sort(), ['requestId', 'sourcePaymentId', 'items', 'reason', 'managerNote', 'expectedAmount', 'quoteFingerprint'].sort()); check(body.expectedAmount, 12); check(body.items, [{ orderItemId: 91, quantity: 1 }])
    check(await f.page.locator('.manager-refund-summary dd').last().textContent().then(t => t.includes('40')), true, 'Pending does not reduce net')
    await f.page.locator('.manager-refund-simulation select').selectOption('succeeded'); await f.page.getByRole('button', { name: f.t('simulate'), exact: true }).click(); await f.page.locator('[data-outcome=succeeded]').waitFor()
    await f.page.locator('.manager-refund-history a').getByText('#90 · ' + f.t('outcome.succeeded'), { exact: true }).waitFor()
    check(await f.page.locator('.manager-refund-summary dd').last().textContent().then(t => t.includes('28')), true, 'Server succeeded summary net28')
    check(await f.page.getByText(f.t('testSucceeded'), { exact: true }).count(), 1)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `succeeded-${language}-${width}-${theme}`) }
    await f.page.reload(); await f.page.locator('[data-outcome=succeeded]').waitFor(); check(createRequests(f).length, 1)
    check(await f.page.evaluate(() => Object.values(localStorage).some(v => v.includes('Customer requested'))), false)
    await f.close()
  }
  for (const status of ['unknown', 'failed']) { const f = await fixture({ initial: operation(status), start: target + '&sourcePaymentId=51&refundId=90' }); await f.page.locator(`[data-outcome=${status}]`).waitFor(); check(await f.page.locator('.manager-refund-summary dd').last().textContent().then(t => t.includes('40')), true); await f.close() }
  {
    const f = await fixture(); await select(f); f.state.createError = 'lost-before'; await submit(f); await f.page.getByRole('button', { name: f.t('retrySameRequest'), exact: true }).waitFor(); const original = createRequests(f)[0].body
    await f.page.reload(); await f.page.getByRole('button', { name: f.t('retrySameRequest'), exact: true }).waitFor(); check(createRequests(f).length, 1, 'Reload only looks up uncertain request')
    f.state.createError = ''; await f.page.getByRole('button', { name: f.t('retrySameRequest'), exact: true }).click(); await f.page.locator('[data-outcome=pending]').waitFor(); check(createRequests(f)[1].body, original, 'Identical UUID and payload retry'); await f.close()
  }
  {
    const f = await fixture(); await select(f); f.state.createError = 'lost-after'; await submit(f); await f.page.locator('[data-outcome=pending]').waitFor(); check(createRequests(f).length, 1, 'Lost response recovered via request ID'); check(f.state.requests.some(r => r.path.includes('/by-request/')), true); await f.close()
  }
  {
    const f = await fixture(); await select(f); const b = await f.newPage(); await b.goto(origin + target); await select(f, b)
    const held = f.hold(r => r.path.endsWith('/refunds') && r.method === 'POST'); await submit(f); await held.started.promise; await b.locator('[data-outcome=unknown]').waitFor()
    check(await b.locator('.manager-refund-consent').count(), 0, 'Actual storage propagation removes second tab confirmation')
    check(await b.evaluate(() => navigator.locks.request('ecafe.managerRefund.v1:42:1:1048:51', { ifAvailable: true }, lock => Boolean(lock))), false, 'Actual browser lock held during request')
    check(createRequests(f).length, 1, 'Real two-page lock blocks duplicate create'); held.release.resolve(); await f.page.locator('[data-outcome=pending]').waitFor(); await b.locator('[data-outcome]').waitFor(); check(createRequests(f).length, 1)
    await b.getByRole('button', { name: f.t('checkStatus'), exact: true }).click(); await b.locator('[data-outcome=pending]').waitFor(); check(createRequests(f).length, 1); await f.close()
  }
  for (const code of ['OrderRefundQuoteChanged', 'OrderRefundPending', 'OrderRefundLimitExceeded']) { const f = await fixture(); await select(f); f.state.createError = 'business'; f.state.errorCode = code; await submit(f); await loaded(f.page); check(createRequests(f).length, 1); check(await f.page.locator('.manager-refund-consent').count(), 0); await f.close() }
  {
    const f = await fixture(); await select(f); f.state.createError = '401'; await submit(f); await f.page.getByText(f.t('denied'), { exact: true }).waitFor(); check(createRequests(f).length, 1, 'No automatic financial POST auth replay'); await f.close()
  }
  for (const code of ['allocationUnavailable', 'unsupportedMethod', 'liveRefundUnavailable', 'paymentReview']) { const f = await fixture({ patch: c => { c.capability.canCreate = false; c.capability.blockedCode = code; c.payments[0].canCreate = false; c.payments[0].blockedCode = code; c.payments[0].lines = [] } }); await f.page.getByText(f.t('blocked.' + code), { exact: true }).waitFor(); check(await f.page.locator('.manager-refund-product').count(), 0); check(createRequests(f).length, 0); await f.close() }
  for (const role of [1, 2, 4, 5, 6]) { const f = await fixture({ role }); await f.page.waitForTimeout(600); check(f.state.requests.some(r => r.path.includes('/refunds')), false, 'Role' + role + ' cannot access manager finance API'); await f.close() }
  {
    const f = await fixture({ globalRole: 2 }); await loaded(f.page); check(f.state.requests.find(r => r.path.endsWith('/refunds')).role, '3', 'Selected manager, not global owner'); await f.close()
  }
  {
    const f = await fixture({ start: '/admin/orders/1048?restaurantId=1' }); await f.page.locator('.manager-refund-entry-link').waitFor(); check(await f.page.locator('.workspace-order-timeline').getByText(catalogs.az['ui.panelOrders.stage.closed'], { exact: true }).count(), 0); check(await f.page.locator('.workspace-order-session-state, .workspace-order-settlement-state').count(), 2); await f.page.locator('.manager-refund-entry-link').click(); await loaded(f.page); await f.close()
  }
  {
    const f = await fixture(); await loaded(f.page); f.state.contextError = 503; await f.page.reload(); await f.page.getByText(f.t('loadFailed'), { exact: true }).waitFor(); f.state.contextError = 0; await f.page.getByRole('button', { name: f.t('retry'), exact: true }).click(); await loaded(f.page); check(createRequests(f).length, 0); await f.close()
  }
  {
    const f = await fixture({ start: target + '&sourcePaymentId=51&refundId=90' }); await f.page.getByText(f.t('notFound'), { exact: true }).waitFor(); check(await f.page.locator('.manager-refund-product').count(), 0, 'Missing explicit operation never becomes new refund form'); await f.close()
  }
  for (const suffix of ['&refundId=broken', '&refundId=0', '&sourcePaymentId=-1']) { const f = await fixture({ start: target + suffix }); await f.page.getByText(f.t('notFound'), { exact: true }).waitFor(); check(f.state.requests.some(r => r.path.includes('/refunds')), false, 'Invalid operation reference fails closed'); await f.close() }
  {
    const f = await fixture(); await select(f); f.state.createError = '503'; await submit(f); await f.page.getByRole('button', { name: f.t('retrySameRequest'), exact: true }).waitFor(); check(await f.page.locator('[data-outcome=unknown]').count(), 1, '503 is uncertain, never succeeded'); check(createRequests(f).length, 1); await f.close()
  }
  {
    const f = await fixture(); await select(f); await f.page.locator('.manager-refund-consent input').check(); await f.page.getByRole('button', { name: f.t('submitTest'), exact: true }).click({ clickCount: 2 }); await f.page.locator('[data-outcome=pending]').waitFor(); check(createRequests(f).length, 1, 'Double click single-flight'); await f.close()
  }
  {
    const f = await fixture(); await loaded(f.page); const held = f.hold(r => r.path.endsWith('/quote')); const started = select(f).catch(() => {}); await held.started.promise
    await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').first().click()
    await f.page.evaluate(target => { history.pushState({}, '', target); dispatchEvent(new PopStateEvent('popstate')) }, target); await loaded(f.page); held.release.resolve(); await started; await f.page.waitForTimeout(200)
    check(await f.page.locator('.manager-refund-consent').count(), 0, 'A-B-A profile does not revive old quote'); check(createRequests(f).length, 0); await f.close()
  }
  {
    const f = await fixture(); await select(f); const held = f.hold(r => r.path.endsWith('/refunds') && r.method === 'POST'); await submit(f); await held.started.promise
    await f.page.evaluate(() => { history.pushState({}, '', '/login'); dispatchEvent(new PopStateEvent('popstate')) }); await f.page.locator('input[type=email]').fill('fresh@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '84'; f.state.role = 5; f.state.globalRole = 5; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('Fresh Refunds', { exact: true }).waitFor(); held.release.resolve(); await f.page.waitForTimeout(250); check(await f.page.locator('.manager-refund-flow').count(), 0); check(await f.page.locator('.user-pill strong').textContent(), 'Fresh Refunds'); await f.close()
  }
  console.log(`PASS ${checks} manager refund browser checks; ${screenshots} responsive screenshots; all HTTP/WS mocked`)
} finally { await browser.close() }
