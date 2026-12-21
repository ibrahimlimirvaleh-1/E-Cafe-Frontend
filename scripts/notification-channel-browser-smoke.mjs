import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { feedbackFixture } from './feedback-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59985', dist = path.resolve('dist'), output = path.resolve(process.env.NOTIFICATION_CHANNEL_OUTPUT || 'dist/notification-channels')
fs.mkdirSync(output, { recursive: true })
const serverCopy = JSON.parse(fs.readFileSync('docs/restaurant-discovery-notification-copy.json', 'utf8'))
const copy = {
  az: { support: ['QA yeni ECafe müraciəti', 'QA dəstək mərkəzində yeni müraciət var.'] },
  en: { support: ['QA new ECafe request', 'There is a new QA support request.'] },
  ru: { support: ['QA новое обращение ECafe', 'В QA поддержке появилось новое обращение.'] },
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
let checks = 0, screenshots = 0, active
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
async function fixture({ kind = 'discovery', role = kind === 'support' ? 1 : 5, language = 'az', width = 1440, theme = 'light', supportPermission = true } = {}) {
  const base = feedbackFixture(role, language), errors = [], calls = [], external = []
  const [title, message] = kind === 'discovery'
    ? [serverCopy['notification.restaurantDiscovery.title'][language], serverCopy['notification.restaurantDiscovery.message'][language].replace('{{restaurant}}', 'Fixture restaurant 12')]
    : copy[language][kind]
  const item = { id: '1040', title, message, channelId: 1, statusId: 1, isRead: false, createdAt: '2026-12-21T12:00:00Z',
    ...(kind === 'discovery' ? { typeId: 41, typeName: 'RestaurantDiscovered', restaurantId: 12, relatedEntityType: 'RestaurantDiscovery', relatedEntityId: 12, payloadJson: JSON.stringify({ restaurantId: 12 }) }
      : { typeId: 40, typeName: 'FeedbackUpdated', relatedEntityType: 'FeedbackThread', relatedEntityId: 2, payloadJson: JSON.stringify({ feedbackTarget: 'support', threadId: 2, restaurantId: null }) }) }
  const state = { item, calls, readStatus: 204, hold: null }
  const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, hasTouch: width < 600, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme, role }) => {
    localStorage.setItem('ecafe.language', language); localStorage.setItem('ecafe.theme', theme)
    if (![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', `1:${role}`)
  }, { language, theme, role })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin === 'https://fonts.googleapis.com' && req.resourceType() === 'stylesheet') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.origin !== origin) { external.push(url.origin); return route.abort() }
    const request = { url: url.href, path: p, method: req.method(), headers: req.headers(), body: req.postData() || '' }; calls.push(request)
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
    if (p.endsWith('/negotiate')) return json({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] })
    if (p === '/api/v1/user/refresh' && !supportPermission) {
      const token = base.jwt().split('.'), payload = JSON.parse(Buffer.from(token[1], 'base64url')); payload.permissions = []
      token[1] = Buffer.from(JSON.stringify(payload)).toString('base64url'); return json({ accessToken: token.join('.') })
    }
    if (p === '/api/v1/notifications/paged') return json({ items: [item], pageIndex: Number(url.searchParams.get('pageNumber') || 1), totalCount: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false })
    if (p === '/api/v1/notifications/unread-count') return json({ count: item.isRead ? 0 : 1 })
    if (p === '/api/v1/notifications/1040/read' && req.method() === 'POST') {
      if (state.hold) { state.hold.started.resolve(); await state.hold.release.promise }
      if (state.readStatus !== 204) return route.fulfill({ status: state.readStatus, contentType: 'application/json', body: JSON.stringify({ code: 'AccessDenied' }) })
      item.isRead = true; return route.fulfill({ status: 204 })
    }
    if (p === '/api/v1/public/restaurants/12/campaigns') return json({ items: [], hasMore: false, nextBeforeId: null })
    if (p === '/api/v1/public/restaurants/12/tables') return json([])
    const response = await base.respond(request)
    if (response) return route.fulfill(response)
    const photo = p === '/fixture-restaurant.jpg', file = path.resolve(dist, photo ? 'ecafe-icon.png' : path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: photo ? 'image/png' : { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message))
  const row = () => page.locator('.notification-page-list > button').filter({ hasText: title })
  const open = async () => { await page.goto(origin + '/notifications'); await row().waitFor() }
  const readCalls = () => calls.filter(c => c.method === 'POST' && c.path === '/api/v1/notifications/1040/read')
  const f = { page, context, state, title, message, row, open, readCalls,
    hold() { const h = { started: defer(), release: defer() }; state.hold = h; return h },
    async capture(name) { check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Existing notification surface fits viewport'); await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true }); screenshots++ },
    async close() { state.hold?.release.resolve(); check(errors, [], 'No uncaught browser errors'); check(external, [], 'All HTTP stays in the isolated fixture origin'); await context.close() },
  }
  active = f; return f
}
try {
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
    const f = await fixture({ language, width, theme }); await f.open()
    check(await f.row().innerText().then(text => text.includes(f.title) && text.includes(f.message)), true, 'Server-localized discovery copy rendered')
    check(await f.row().innerText().then(text => text.includes('Private fixture')), false, 'No feedback body in notification surface')
    await f.capture(`discovery-${language}-${width}-${theme}`)
    await f.row().click(); await f.page.waitForURL('**/restaurants/12'); await f.page.getByRole('heading', { name: 'Fixture restaurant 12', exact: true }).waitFor()
    check(f.readCalls().length, 1, 'Discovery acknowledges through existing endpoint exactly once')
    check(f.state.calls.some(c => c.path.includes('/select-profile')), false, 'Public discovery link does not select a staff profile')
    await f.close()
  }
  {
    const f = await fixture(); await f.open(); const h = f.hold()
    await f.row().evaluate(button => { button.click(); button.click() }); await h.started.promise
    check(f.readCalls().length, 1, 'Double click sends one read acknowledgment')
    check(new URL(f.page.url()).pathname, '/notifications', 'No navigation before acknowledgment')
    check(await f.row().isDisabled(), true)
    h.release.resolve(); await f.page.waitForURL('**/restaurants/12'); check(f.readCalls().length, 1); await f.close()
  }
  {
    const f = await fixture(); await f.open(); f.state.readStatus = 403; await f.row().click()
    await f.page.locator('.notification-page-feedback [role=alert]').waitFor()
    check(new URL(f.page.url()).pathname, '/notifications', 'Denied acknowledgment cannot navigate')
    check(f.state.calls.some(c => c.path === '/api/v1/public/restaurants/12'), false)
    await f.close()
  }
  {
    const f = await fixture(); f.state.item.isRead = true; f.state.item.payloadJson = JSON.stringify({ restaurantId: '12', url: 'https://outside.invalid' })
    await f.open(); await f.row().click(); await f.page.waitForTimeout(100)
    check(new URL(f.page.url()).pathname, '/notifications', 'Malformed discovery has no destination or arbitrary redirect')
    check(f.readCalls().length, 0); await f.close()
  }
  {
    const f = await fixture(); await f.open(); await f.page.locator('.notification-trigger').waitFor()
    await f.page.locator('.notification-trigger').click(); const button = f.page.locator('.notification-list button').filter({ hasText: f.title }); await button.waitFor()
    await button.click(); await f.page.waitForURL('**/restaurants/12'); check(f.readCalls().length, 1, 'Bell uses the same discovery mapping'); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 1440]) {
    const f = await fixture({ kind: 'support', language, width, theme: width === 320 ? 'dark' : 'light' }); await f.open(); await f.capture(`support-${language}-${width}`)
    check(await f.page.locator('main').innerText().then(text => text.includes('Private fixture request')), false, 'Support notification is generic before entering authorized history')
    await f.row().click(); await f.page.waitForURL('**/admin/support-requests?threadId=2'); await f.page.locator('.feedback-history').waitFor()
    check(f.state.calls.some(c => c.path === '/api/v1/admin/feedback/support/2'), true, 'Existing support route and permission-gated API reused')
    check(f.state.calls.some(c => c.path.includes('/select-profile')), false)
    check(f.state.calls.some(c => c.path.includes('/admin/feedback/oversight')), false)
    await f.close()
  }
  for (const settings of [{ role: 1, supportPermission: false }, { role: 2 }, { role: 3 }, { role: 5 }]) {
    const f = await fixture({ kind: 'support', ...settings }); await f.open(); await f.row().click(); await f.page.waitForTimeout(100)
    check(new URL(f.page.url()).pathname, '/notifications', 'Wrong role or revoked permission has no support destination')
    check(f.state.calls.some(c => c.path.includes('/admin/feedback/')), false, 'No private support/oversight request for disallowed role')
    await f.close()
  }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ checks, screenshots, passed: true, actualChrome: true, mockApi: true, liveProviderCalls: 0, realCombinedBackendE2E: false }, null, 2))
  console.log(`PASS ${checks} notification-channel built-app browser checks; ${screenshots} screenshots; mock HTTP/WebSocket only`)
} catch (error) {
  if (active) { await active.page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {}); console.error(await active.page.locator('body').innerText().catch(() => '')) }
  throw error
} finally { await browser.close() }
