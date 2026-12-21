import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { feedbackFixture } from './feedback-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59984', dist = path.resolve('dist'), output = path.resolve(process.env.FEEDBACK_OUTPUT || 'dist/feedback-browser')
fs.mkdirSync(output, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(lang => [lang, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`, 'utf8'))]))
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let checks = 0, shots = 0, active
function check(value, message) { assert.ok(value, message); checks++ }
async function setup({ role = 5, language = 'en', width = 1440, theme = 'light' } = {}) {
  const fixture = feedbackFixture(role, language), errors = [], sockets = []
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: width < 600 })
  await context.addInitScript(({ language, role, theme }) => {
    localStorage.setItem('ecafe.language', language); localStorage.setItem('ecafe.theme', theme)
    if (![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', `1:${role}`)
    window.__errors = []; addEventListener('unhandledrejection', event => window.__errors.push(String(event.reason)))
    window.__headerRemounts = 0; let header = null
    new MutationObserver(() => { const current = document.querySelector('.site-topbar'); if (current) { if (header && header !== current) window.__headerRemounts++; header = current } }).observe(document, { subtree: true, childList: true })
  }, { language, role, theme })
  const page = await context.newPage()
  const holds = []
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket('**/hubs/user-events*', socket => { const item = { socket, ready: false }; sockets.push(item); socket.onMessage(message => { if (String(message).includes('"protocol"')) { item.ready = true; socket.send('{}\x1e') } }); socket.onClose(() => { item.ready = false }) })
  const ping = setInterval(() => { for (const item of sockets) if (item.ready) try { item.socket.send('{"type":6}\x1e') } catch {} }, 5000)
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'feedback-fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    const response = await fixture.respond({ url: url.href, method: req.method(), headers: req.headers(), body: req.postData() || '' })
    const hold = holds.find(item => !item.used && item.match({ path: url.pathname, method: req.method(), body: req.postData() || '' }))
    if (hold) { hold.used = true; hold.startedResolve(); await hold.release; }
    if (response?.abort) return route.abort()
    if (response) return route.fulfill(response)
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' })
  })
  const c = { ...fixture, page, context, t: key => catalogs[language][`ui.feedback.${key}`], async open(route = '/requests') { await page.goto(origin + route); await page.locator('.user-pill').waitFor() },
    hold(match) { let startedResolve, releaseResolve; const item = { match, used: false, started: new Promise(resolve => { startedResolve = resolve }), release: new Promise(resolve => { releaseResolve = resolve }), startedResolve: () => startedResolve(), releaseResolve: () => releaseResolve() }; holds.push(item); return item },
    async go(route) { await page.evaluate(route => { history.pushState({ key: String(Math.random()) }, '', route); dispatchEvent(new PopStateEvent('popstate')) }, route) },
    async shot(name) { await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true }); shots++ },
    async close() { clearInterval(ping); assert.deepEqual(errors, []); assert.deepEqual(await page.evaluate(() => window.__errors), []); await context.close() },
  }
  active = c; return c
}
const writes = c => c.state.requests.filter(row => row.method === 'POST' && row.path.includes('/feedback') && !row.path.endsWith('/read'))
const composer = c => c.page.locator('.feedback-conversation-form')
async function ready(c) { await c.page.locator('.feedback-history').waitFor() }
async function help(c, target = 'support') { await c.page.getByRole('button', { name: c.t('helpCenter'), exact: true }).click(); await c.page.getByRole('button', { name: c.t(target === 'support' ? 'contactAdmin' : 'contactRestaurant'), exact: false }).click(); await c.page.getByLabel(c.t('requestText'), { exact: true }).waitFor() }
async function settled(c) { await c.page.waitForFunction(() => ['.feedback-inbox', '.feedback-conversation'].every(selector => document.querySelector(selector)?.getAttribute('aria-busy') === 'false')) }
async function notify(c, count = 1) { await c.page.evaluate(count => { for (let i = 0; i < count; i++) dispatchEvent(new Event('ecafe:notifications-refresh')) }, count) }
try {
  {
    const c = await setup({ role: 3 })
    c.state.threads[0].entries[0].image = true
    const detailPath = '/api/v1/restaurants/1/feedback/1', listPath = '/api/v1/restaurants/1/feedback'
    const info = c.hold(row => row.path === detailPath), entries = c.hold(row => row.path === detailPath + '/entries')
    const opened = c.open('/admin/customer-requests?restaurantId=1&threadId=1')
    await Promise.race([Promise.all([info.started, entries.started]), new Promise((_, reject) => setTimeout(() => reject(Error('Thread reads did not start independently')), 5000))])
    check(true, 'Thread metadata and entries both start before either response is released')
    info.releaseResolve(); entries.releaseResolve(); await opened; await ready(c); await settled(c)
    await c.page.locator('.feedback-entry-image img').waitFor()
    await composer(c).getByRole('textbox').fill('Unsent draft survives quiet refresh')
    await c.page.evaluate(() => { window.__history = document.querySelector('.feedback-history'); window.__list = document.querySelector('.feedback-thread-list') })
    const before = c.state.requests.length
    const list = c.hold(row => row.path === listPath), nextInfo = c.hold(row => row.path === detailPath), nextEntries = c.hold(row => row.path === detailPath + '/entries')
    await notify(c); await Promise.all([list.started, nextInfo.started, nextEntries.started])
    check(await c.page.evaluate(() => document.querySelector('.feedback-history') === window.__history && document.querySelector('.feedback-thread-list') === window.__list), 'Same-scope refresh retains list and history DOM')
    check(await composer(c).getByRole('textbox').isDisabled(), 'Stale thread is read-only until both fresh responses succeed')
    check(await c.page.locator('.feedback-history').innerText().then(text => text.includes('Private fixture request 1')), 'No private-body blanking during pending same-scope refresh')
    check(await c.page.locator('.feedback-entry-image img').getAttribute('src').then(src => src.startsWith('blob:')), 'Previously authorized image remains in the same read-only history')
    for (let i = 0; i < 5; i++) { await notify(c, 4); await c.page.waitForTimeout(40) }
    check(c.state.requests.slice(before).filter(row => row.path === detailPath || row.path === listPath || row.path === detailPath + '/entries').length === 3, 'Notification burst does not abort or restart in-flight reads')
    await c.shot('manager-pending-quiet-refresh')
    list.releaseResolve(); nextInfo.releaseResolve(); nextEntries.releaseResolve(); await settled(c)
    await c.page.waitForTimeout(350); await settled(c)
    check(c.state.requests.slice(before).filter(row => row.path === detailPath).length === 2 && c.state.requests.slice(before).filter(row => row.path === listPath).length === 2, 'One queued refresh catches updates during the in-flight batch')
    check(await composer(c).getByRole('textbox').isEnabled() && await composer(c).getByRole('textbox').inputValue() === 'Unsent draft survives quiet refresh', 'Fresh batch re-enables writes without losing draft')
    check(c.state.requests.filter(row => row.path === `${detailPath}/entries/${c.state.threads[0].entries[0].id}/image`).length === 1, 'Unchanged private image is not downloaded again on each refresh')
    check(writes(c).length === 0, 'Refresh and notifications make no business write')
    await c.shot('manager-refreshed'); await c.close()
  }
  for (const status of [401, 403, 404, 500]) {
    const c = await setup(); await c.open('/requests?threadId=1'); await ready(c); await settled(c)
    await composer(c).getByRole('textbox').fill('Preserved draft after entries failure')
    const held = c.hold(row => row.path === '/api/v1/feedback/1')
    c.state.failEntries = status; await c.page.locator('.feedback-conversation-header button').click(); await held.started
    await c.page.locator('.feedback-conversation [role=alert]').waitFor()
    check(await c.page.locator('.feedback-history').count() === 0 && await composer(c).count() === 0, `${status} entries failure erases stale history and staff/customer controls`)
    held.releaseResolve(); await c.page.waitForTimeout(50)
    check(await c.page.locator('.feedback-history').count() === 0, 'Late successful sibling cannot restore a failed batch')
    c.state.failEntries = false; await c.page.locator('.feedback-conversation').getByRole('button', { name: c.t('retry'), exact: true }).click(); await ready(c); await settled(c)
    check(await composer(c).getByRole('textbox').inputValue() === 'Preserved draft after entries failure', 'Retry needs new successful reads and retains unsent draft')
    check(writes(c).length === 0, 'Read error does not retry a write or allocate a new UUID')
    await c.close()
  }
  {
    const c = await setup(); await c.open('/requests?threadId=1'); await ready(c); await settled(c)
    c.state.failList = true; await notify(c); await c.page.locator('.feedback-inbox [role=alert]').waitFor()
    check(await c.page.locator('.feedback-thread-list, .feedback-history, .feedback-conversation-form').count() === 0, 'List authorization denial also hides previously readable conversation')
    c.state.failList = false; await c.page.locator('.feedback-inbox').getByRole('button', { name: c.t('retry'), exact: true }).click(); await ready(c); await settled(c)
    check(await c.page.locator('.feedback-thread-list li').count() === 2, 'Fresh authorized list then thread restores access')
    await c.close()
  }
  {
    const c = await setup(); await c.open('/requests?threadId=1'); await ready(c); await settled(c)
    const held = c.hold(row => row.path === '/api/v1/feedback')
    await c.page.locator('.feedback-inbox .feedback-icon').click(); await held.started
    await c.page.locator('.feedback-filters select').selectOption('resolved')
    await c.page.locator('.feedback-inbox .feedback-empty').waitFor()
    held.releaseResolve(); await c.page.waitForTimeout(50)
    check(await c.page.locator('.feedback-thread-list li').count() === 0, 'Old filter response cannot restore stale list')
    const info = c.hold(row => row.path === '/api/v1/feedback/1')
    await c.page.locator('.feedback-conversation-header button').click(); await info.started
    await c.page.locator('.language-switcher-trigger').click(); await c.page.getByRole('button', { name: 'Azərbaycanca', exact: true }).click()
    await c.page.locator('.feedback-history').waitFor(); await settled(c)
    info.releaseResolve(); await c.page.waitForTimeout(50)
    check(await c.page.locator('.feedback-conversation').getAttribute('aria-label') === catalogs.az['ui.feedback.history'], 'Late previous-language metadata cannot restore previous-language UI')
    await c.close()
  }
  for (const role of [5, 3]) {
    const c = await setup({ role }), root = role === 3 ? '/api/v1/restaurants/1/feedback' : '/api/v1/feedback'
    const detail = root + '/1'
    await c.open(role === 3 ? '/admin/customer-requests?restaurantId=1&threadId=1' : '/requests?threadId=1'); await ready(c); await settled(c)
    const draft = 'Keep denied-refresh draft for role ' + role
    await composer(c).getByRole('textbox').fill(draft)
    c.state.failList = true; await notify(c)
    await c.page.locator('.feedback-inbox [role=alert]').waitFor()
    await c.page.waitForFunction(() => document.querySelector('.feedback-inbox')?.getAttribute('aria-busy') === 'false')
    await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    check(await c.page.locator('.feedback-conversation').getAttribute('aria-busy') === 'false', 'Denied gate is not an in-flight thread request')
    check(await c.page.locator('.feedback-conversation-header button').isDisabled(), 'Blocked thread refresh remains disabled despite network idle')
    check(await c.page.locator('.feedback-thread-list, .feedback-history, .feedback-conversation-form').count() === 0, 'List denial still clears private DOM and write controls')
    const denied = c.hold(row => row.method === 'GET' && row.path === root)
    await notify(c, 20); await denied.started
    check(await c.page.locator('.feedback-history, .feedback-conversation-form').count() === 0, 'Queued denied refresh does not reveal old conversation')
    denied.releaseResolve(); await settled(c)
    check(await c.page.locator('.feedback-inbox [role=alert]').count() === 1, 'Repeated server denial remains fail-closed')
    c.state.failList = false
    const list = c.hold(row => row.method === 'GET' && row.path === root), info = c.hold(row => row.method === 'GET' && row.path === detail), entries = c.hold(row => row.method === 'GET' && row.path === detail + '/entries')
    await notify(c, 20); await list.started
    check(await c.page.locator('.feedback-history, .feedback-conversation-form').count() === 0, 'Restored server access is not assumed before a fresh list response')
    list.releaseResolve(); await Promise.all([info.started, entries.started])
    check(await c.page.locator('.feedback-conversation-form').count() === 0, 'Fresh list alone does not enable writes before thread responses')
    info.releaseResolve(); await c.page.waitForTimeout(50)
    check(await c.page.locator('.feedback-history, .feedback-conversation-form').count() === 0, 'Metadata alone does not restore private history or writes')
    entries.releaseResolve(); await ready(c); await settled(c)
    check(await c.page.locator('.feedback-thread-list li').count() === (role === 3 ? 1 : 2), 'Notification automatically recovers a fresh authorized inbox')
    check(await composer(c).getByRole('textbox').isEnabled() && await composer(c).getByRole('textbox').inputValue() === draft, 'Both successful reads restore the retained draft')
    check(c.state.requests.filter(row => row.method === 'POST' && row.path.includes('/feedback')).length === 0, 'Denial recovery creates no write, acknowledgement or new intent')
    await c.shot('denial-auto-recovered-role-' + role); await c.close()
  }
  {
    const c = await setup({ role: 3 }), root = '/api/v1/restaurants/1/feedback'
    await c.open('/admin/customer-requests?restaurantId=1&threadId=1'); await ready(c); await settled(c)
    await composer(c).getByRole('textbox').fill('Conflict draft remains explicit')
    c.state.threads[0].version++
    await composer(c).getByRole('button', { name: c.t('send'), exact: true }).click()
    const latest = c.page.locator('.feedback-conversation').getByRole('button', { name: c.t('viewLatest'), exact: true })
    await latest.waitFor(); check(await latest.isEnabled(), 'Conflict review is initially available')
    c.state.failList = true; await notify(c); await c.page.locator('.feedback-inbox [role=alert]').waitFor()
    await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    check(await latest.isDisabled(), 'List denial keeps explicit conflict-review action blocked')
    check(await c.page.locator('.feedback-history, .feedback-conversation-form').count() === 0, 'Conflict draft is not private DOM while list access is denied')
    const recovered = c.hold(row => row.method === 'GET' && row.path === root)
    c.state.failList = false; await notify(c); await recovered.started; recovered.releaseResolve(); await ready(c); await settled(c)
    check(await latest.isVisible() && await composer(c).getByRole('textbox').isDisabled(), 'Automatic fresh reads do not silently accept a conflict')
    await latest.click(); await c.page.waitForFunction(() => document.querySelector('.feedback-conversation-form textarea')?.disabled === false)
    check(await composer(c).getByRole('textbox').inputValue() === 'Conflict draft remains explicit', 'Explicit fresh conflict review retains draft and re-enables editing')
    check(writes(c).length === 1, 'Conflict/denial recovery does not replay the rejected write')
    await c.close()
  }
  for (const role of [1, 2, 3, 4, 5, 6]) {
    const c = await setup({ role }); await c.open(role === 5 ? '/requests' : role === 3 ? '/admin/customer-requests?restaurantId=1' : '/notifications')
    if (role === 5) await c.page.locator('.feedback-launcher').waitFor()
    check(await c.page.locator('.feedback-launcher').count() === (role === 5 ? 1 : 0), `launcher role ${role}`)
    check(await c.page.locator('header .feedback-launcher').count() === 0, 'No header duplicate')
    if (![1, 3, 5].includes(role)) check(!c.state.requests.some(row => row.path.includes('/feedback')), 'No private feedback fetch for other roles')
    await c.close()
  }
  {
    const c = await setup(); await c.open('/requests?threadId=1'); await ready(c)
    check(await c.page.evaluate(() => window.__headerRemounts === 0), 'Feedback activation preserves existing shell DOM')
    check(await c.page.locator('dialog').count() === 0, 'Help does not auto-open')
    check(await c.page.locator('.feedback-history').innerText().then(text => text.includes('Private fixture request 1')), 'Customer own history')
    check(!c.state.requests.some(row => row.path.endsWith('/read')), 'GET does not mark read')
    await c.page.locator('.user-profile-switcher summary').click(); check(await c.page.getByRole('link', { name: c.t('myRequests'), exact: true }).count() === 1, 'Profile menu entry'); await c.page.keyboard.press('Escape')
    await c.page.getByRole('button', { name: c.t('helpCenter'), exact: true }).click()
    check(await c.page.locator('dialog .feedback-choices > button').count() === 2, 'Exactly two targets')
    check(await c.page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)), 'Dialog takes focus')
    await c.page.keyboard.press('Shift+Tab'); check(await c.page.evaluate(() => document.querySelector('dialog').contains(document.activeElement)), 'Dialog traps focus')
    await c.page.keyboard.press('Escape'); check(await c.page.locator('.feedback-launcher').evaluate(element => element === document.activeElement), 'Launcher focus returns')
    await help(c); await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('First private support request')
    await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click()
    await c.page.waitForURL(/threadId=12/); await ready(c)
    check(writes(c).length === 1 && c.state.receipts.size === 1, 'Create once')
    check(c.state.threads.find(row => row.id === 12).destination === 'support', 'Single support target')
    check(!c.state.requests.some(row => row.path.includes('/orders/') || row.path.includes('/reservations/')), 'No order mutation')
    await composer(c).getByRole('textbox').fill('Customer follow-up'); await composer(c).getByRole('button', { name: c.t('send'), exact: true }).click()
    await c.page.locator('.feedback-message p').filter({ hasText: 'Customer follow-up' }).waitFor()
    check(c.state.threads.find(row => row.id === 12).status === 'new', 'Customer follow-up does not fake staff reply')
    await c.shot('customer-support-history'); await c.close()
  }
  for (const drop of ['before', 'after']) {
    const c = await setup(); await c.open(); await help(c); c.state.drop = drop
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill(`Unknown ${drop}`); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click()
    await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    const original = JSON.parse(writes(c)[0].body)
    await c.page.keyboard.press('Escape'); await c.page.locator('.feedback-launcher').click()
    check(await c.page.getByLabel(c.t('requestText'), { exact: true }).inputValue() === `Unknown ${drop}`, 'Close/reopen retains pending body')
    await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).click()
    if (drop === 'before') { await c.page.locator('dialog').getByRole('button', { name: c.t('retrySame'), exact: true }).click(); await c.page.waitForURL(/threadId=12/); check(writes(c).length === 2, 'Explicit same-request retry only'); check(JSON.stringify(JSON.parse(writes(c)[1].body)) === JSON.stringify(original), 'Same UUID/body retry') }
    else { await c.page.waitForURL(/threadId=12/); check(writes(c).length === 1, 'Applied unknown only read back') }
    check(c.state.receipts.size === 1, 'No duplicate saved operation')
    await c.close()
  }
  {
    const c = await setup({ role: 3 }); await c.open('/admin/customer-requests?restaurantId=1&threadId=1'); await ready(c)
    check(await c.page.getByRole('button', { name: c.t('markRead'), exact: true }).count() === 1, 'Manager actor-specific unread control')
    await c.page.getByRole('button', { name: c.t('markRead'), exact: true }).click(); await c.page.waitForFunction(() => !document.querySelector('.feedback-conversation')?.getAttribute('aria-busy')?.includes('true'))
    c.state.fail = { code: 'FeedbackChanged', status: 409 }
    await composer(c).getByRole('textbox').fill('Preserved manager reply'); await composer(c).getByRole('button', { name: c.t('send'), exact: true }).click()
    await c.page.getByRole('button', { name: c.t('viewLatest'), exact: true }).click(); await composer(c).getByRole('textbox').waitFor({ state: 'visible' })
    await c.page.waitForFunction(() => !document.querySelector('.feedback-conversation-form textarea')?.disabled)
    check(await composer(c).getByRole('textbox').inputValue() === 'Preserved manager reply', 'Conflict keeps draft')
    await composer(c).getByRole('button', { name: c.t('send'), exact: true }).click(); await c.page.locator('.feedback-message p').filter({ hasText: 'Preserved manager reply' }).waitFor()
    check(c.state.threads[0].status === 'active', 'Staff reply starts active state')
    await composer(c).getByRole('button', { name: c.t('resolve'), exact: true }).click(); await composer(c).getByRole('textbox').fill('Resolution explanation'); await composer(c).getByRole('button', { name: c.t('resolveAndClose'), exact: true }).click()
    await c.page.locator('.feedback-message.is-resolution').waitFor()
    check(c.state.threads[0].status === 'resolved', 'Explicit explanation resolves')
    check(await composer(c).count() === 0, 'Manager cannot ordinary reply/reopen after resolved')
    await c.shot('manager-resolved'); await c.close()
  }
  {
    const c = await setup(); c.state.threads[0].status = 'resolved'; await c.open('/requests?threadId=1'); await ready(c)
    await composer(c).getByRole('textbox').fill('Still unresolved'); await composer(c).getByRole('button', { name: c.t('sendReason'), exact: true }).click(); await c.page.locator('.feedback-message.is-reopen').waitFor()
    check(c.state.threads[0].status === 'active', 'Customer reasoned reopen')
    check(writes(c).every(row => !row.path.endsWith('/resolve')), 'No customer close capability')
    await c.close()
  }
  {
    const c = await setup(); await c.open('/restaurants/2'); await c.page.getByRole('heading', { name: 'Fixture restaurant 2', exact: true }).waitFor()
    await help(c, 'restaurant'); check(await c.page.getByLabel(c.t('selectRestaurant'), { exact: true }).inputValue() === '2', 'Actual restaurant profile context prefilled')
    await c.page.keyboard.press('Escape'); await c.go('/requests'); await c.page.getByRole('heading', { name: c.t('myRequests'), exact: true }).waitFor()
    await c.close()
  }
  {
    const c = await setup({ width: 390 }); await c.open(); await help(c)
    await c.page.setViewportSize({ width: 390, height: 500 }); await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Short viewport draft')
    await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).scrollIntoViewIfNeeded()
    check(await c.page.locator('dialog').evaluate(element => element.getBoundingClientRect().height <= innerHeight - 20 && element.scrollWidth <= element.clientWidth), 'Short visual viewport remains scrollable and bounded')
    await c.shot('short-viewport-form'); await c.close()
  }
  {
    const c = await setup(); await c.open(); await help(c)
    await c.page.evaluate(() => document.documentElement.style.zoom = '2')
    check(await c.page.locator('dialog').evaluate(element => element.scrollWidth <= element.clientWidth), '200% CSS zoom form reflows without horizontal overflow')
    await c.shot('zoom-200-form'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/restaurant-requests?restaurantId=1&threadId=1'); await ready(c)
    check(await composer(c).count() === 0, 'Oversight has no composer')
    check(await c.page.getByRole('button', { name: c.t('markRead'), exact: true }).count() === 0, 'Oversight no read-ack control')
    check(!c.state.requests.some(row => row.method !== 'GET' && row.path.includes('/feedback')), 'Oversight no mutations')
    await c.shot('admin-readonly-oversight'); await c.go('/admin/support-requests?threadId=2'); await c.page.locator('.feedback-history p').filter({ hasText: 'Private fixture request 2' }).waitFor()
    check(await composer(c).count() === 1, 'Separate admin support composer')
    check(await c.page.locator('.feedback-message').innerText().then(text => !text.includes('Private fixture request 1')), 'Separate support data')
    await c.close()
  }
  {
    const c = await setup(); await c.open(); await help(c)
    const text = c.page.getByLabel(c.t('requestText'), { exact: true }); await text.fill('Image failure preserves this draft')
    c.state.imageFailure = true
    await c.page.locator('dialog input[type=file]').setInputFiles({ name: 'fixture.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync('public/holiday-themes/national.jpg') })
    await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog').getByRole('alert').filter({ hasText: c.t('imageFailed') }).waitFor()
    check(await text.inputValue() === 'Image failure preserves this draft' && writes(c).length === 0, 'Upload failure preserves text and sends no feedback write')
    c.state.imageFailure = false
    const pending = c.hold(request => request.method === 'POST' && request.path === '/api/v1/feedback')
    await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).dblclick(); await pending.started
    check(writes(c).length === 1, 'Pending double-click does not duplicate')
    pending.releaseResolve(); await c.page.waitForURL(/threadId=12/); await c.page.locator('.feedback-entry-image img').waitFor()
    check(JSON.parse(writes(c)[0].body).imageFileId === 91, 'Only confirmed upload id attached')
    check(await c.page.locator('.feedback-entry-image img').getAttribute('src').then(src => src.startsWith('blob:')), 'Private image uses authenticated blob')
    check(c.state.requests.filter(row => /\/entries\/\d+\/image$/.test(row.path)).every(row => row.headers.authorization?.startsWith('Bearer ')), 'Private image requests have actual auth headers')
    await c.shot('customer-private-image'); await c.close()
  }
  {
    const c = await setup(); await c.open(); await help(c); c.state.drop = 'after'
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Recover after reload'); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    const original = JSON.parse(writes(c)[0].body)
    await c.page.reload(); await c.page.locator('.feedback-launcher').click(); await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await c.page.waitForURL(/threadId=12/)
    check(writes(c).length === 1 && c.state.receipts.has(original.requestId), 'Reload recovers original UUID without new POST')
    check(await c.page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.feedback.')).length === 0), 'Confirmed pending storage cleared')
    await c.close()
  }
  {
    const c = await setup(); await c.open(); await help(c); c.state.drop = 'after'
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Receipt does not grant current access'); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    c.state.failDetail = true
    await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await c.page.locator('dialog [role=alert]').filter({ hasText: c.t('accessLost') }).waitFor()
    check(await c.page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith('ecafe.feedback.'))), 'Receipt then denied refresh retains pending operation')
    check(writes(c).length === 1, 'Denied refresh never repeats write')
    c.state.failDetail = false; await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await c.page.waitForURL(/threadId=12/)
    check(writes(c).length === 1, 'Recovered refresh still has no duplicate write'); await c.close()
  }
  {
    const c = await setup(); await c.open(); await help(c); c.state.drop = 'after'
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Older response cannot clear newer intent'); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    const held = c.hold(row => row.path.includes('/feedback/operations/'))
    await c.page.locator('dialog').getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await held.started
    await c.page.evaluate(() => { const key = Object.keys(sessionStorage).find(key => key.startsWith('ecafe.feedback.')), intent = JSON.parse(sessionStorage.getItem(key)); intent.requestId = intent.body.requestId = '22222222-2222-4222-8222-222222222222'; sessionStorage.setItem(key, JSON.stringify(intent)) })
    held.releaseResolve(); await c.page.locator('dialog [role=alert]').filter({ hasText: c.t('storageUnavailable') }).waitFor()
    check(await c.page.evaluate(() => JSON.parse(sessionStorage.getItem(Object.keys(sessionStorage).find(key => key.startsWith('ecafe.feedback.')))).requestId === '22222222-2222-4222-8222-222222222222'), 'Newer canonical intent is not cleared')
    check(writes(c).length === 1, 'No extra POST after ownership mismatch'); await c.close()
  }
  {
    const c = await setup(); c.state.requestBytes = 200; await c.open(); await help(c); await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('ə'.repeat(200)); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog [role=alert]').filter({ hasText: c.t('requestTooLarge') }).waitFor()
    check(writes(c).length === 0, 'UTF-8 serialized payload limit checked before POST'); await c.close()
  }
  {
    const c = await setup(); c.state.threads[0].entries = Array.from({ length: 25 }, (_, index) => ({ id: 100 + index, sequence: index + 1, kind: 'message', authorKind: 'customer', body: `History entry ${index + 1}`, image: false, createdAtUtc: '2026-12-20T12:00:00Z' }))
    for (let id = 3; id <= 25; id++) c.state.threads.push({ ...structuredClone(c.state.threads[0]), id })
    await c.open('/requests?threadId=1'); await ready(c)
    check(await c.page.locator('.feedback-thread-list li').count() === 20 && await c.page.locator('.feedback-message').count() === 20, 'Server pages are not flattened into invented totals')
    await c.page.locator('.feedback-inbox').getByRole('button', { name: c.t('more'), exact: true }).click(); await c.page.waitForFunction(() => document.querySelectorAll('.feedback-thread-list li').length === 25)
    await c.page.locator('.feedback-conversation').getByRole('button', { name: c.t('more'), exact: true }).click(); await c.page.waitForFunction(() => document.querySelectorAll('.feedback-message').length === 25)
    check(c.state.requests.some(row => row.url.includes('cursor=fixture%3A20')) && c.state.requests.some(row => row.url.includes('afterSequence=20')), 'Opaque cursor and entry sequence passed through')
    check(await c.page.locator('.feedback-message p').allTextContents().then(rows => new Set(rows).size === 25), 'Paging has no duplicate entries'); await c.close()
  }
  {
    const c = await setup(); await c.open('/requests?threadId=1'); await ready(c)
    await composer(c).getByRole('textbox').fill('Keep this draft across access failure')
    c.state.denied = true; await c.page.locator('.feedback-conversation-header button').click(); await c.page.locator('.feedback-conversation [role=alert]').waitFor()
    check(await c.page.locator('.feedback-history').count() === 0, 'Access failure hides old private body')
    c.state.denied = false; await c.page.locator('.feedback-conversation').getByRole('button', { name: c.t('retry'), exact: true }).click(); await ready(c)
    check(await composer(c).getByRole('textbox').inputValue() === 'Keep this draft across access failure', 'Read failure preserves unsent draft')
    await c.close()
  }
  {
    const c = await setup(); await c.page.addInitScript(() => { const original = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key.startsWith('ecafe.feedback.')) throw new DOMException('Fixture denied', 'SecurityError'); return original.call(this, key, value) } })
    await c.open(); await help(c); await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Storage must be available')
    await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.locator('dialog').getByRole('alert').filter({ hasText: c.t('storageUnavailable') }).waitFor()
    check(writes(c).length === 0, 'Storage failure sends no business POST')
    await c.close()
  }
  {
    const c = await setup(); c.state.imageEnabled = false; await c.open(); await help(c)
    check(await c.page.getByRole('button', { name: c.t('addImage'), exact: true }).isDisabled(), 'Missing image policy fails closed only for upload')
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Text-only request'); await c.page.getByRole('button', { name: c.t('sendRequest'), exact: true }).click(); await c.page.waitForURL(/threadId=12/)
    check(writes(c).length === 1 && JSON.parse(writes(c)[0].body).imageFileId === null, 'Text-only is first-class')
    await c.close()
  }
  {
    const c = await setup({ role: 3 }); await c.open('/admin/customer-requests?restaurantId=1&threadId=1'); await ready(c)
    c.state.threads.push({ ...structuredClone(c.state.threads[0]), id: 3, restaurantId: 2, restaurantName: 'Fixture restaurant 2', entries: [{ id: 301, sequence: 1, kind: 'message', authorKind: 'customer', body: 'Other restaurant current thread', image: false, createdAtUtc: '2026-12-20T12:00:00Z' }] })
    const held = c.hold(row => row.method === 'GET' && row.path === '/api/v1/restaurants/1/feedback/1')
    await c.page.locator('.feedback-conversation-header button').click(); await held.started
    await c.page.locator('.user-profile-switcher summary').click(); await c.page.locator('.user-profile-option').filter({ hasText: 'Fixture restaurant 2' }).click(); await c.go('/admin/customer-requests?restaurantId=2&threadId=3'); await c.page.locator('.feedback-history p').filter({ hasText: 'Other restaurant current thread' }).waitFor()
    check(await c.page.locator('.feedback-history').innerText().then(text => text.includes('Other restaurant current thread') && !text.includes('Private fixture request 1')), 'Late previous restaurant response does not replace current thread')
    check(writes(c).length === 0, 'Scope switch makes no business write')
    c.state.threads[0].version = 2; c.state.threads[0].entries[0].body = 'Fresh restaurant 1 after ABA'
    await c.page.locator('.user-profile-switcher summary').click(); await c.page.locator('.user-profile-option').filter({ hasText: 'Fixture restaurant 1' }).click(); await c.go('/admin/customer-requests?restaurantId=1&threadId=1'); await c.page.locator('.feedback-history p').filter({ hasText: 'Fresh restaurant 1 after ABA' }).waitFor()
    held.releaseResolve(); await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await composer(c).getByRole('textbox').fill('Current-scope reply after ABA'); await composer(c).getByRole('button', { name: c.t('send'), exact: true }).click(); await c.page.locator('.feedback-history p').filter({ hasText: 'Current-scope reply after ABA' }).waitFor()
    check(JSON.parse(writes(c)[0].body).expectedVersion === 2, 'ABA late result cannot replace newer thread version')
    await c.close()
  }
  {
    const c = await setup(); c.state.restaurantCount = 45; await c.open()
    await help(c, 'restaurant')
    const picker = c.page.getByLabel(c.t('selectRestaurant'), { exact: true })
    await picker.locator('option[value="20"]').waitFor({ state: 'attached' })
    check(await c.page.locator('dialog .feedback-search').count() === 0 && await c.page.locator('dialog').getByRole('button', { name: c.t('search'), exact: true }).count() === 0, 'No separate restaurant search surface')
    check(await picker.inputValue() === '' && await picker.locator('option').count() === 21, 'No default; first 20 eligible options')
    await picker.selectOption('2')
    const held = c.hold(row => row.path === '/api/v1/feedback/restaurants')
    await c.page.locator('dialog').getByRole('button', { name: c.t('more'), exact: true }).click(); await held.started
    check(await picker.inputValue() === '2', 'Selection stays while next restaurant page loads')
    held.releaseResolve(); await picker.locator('option[value="40"]').waitFor({ state: 'attached' })
    await c.page.locator('dialog').getByRole('button', { name: c.t('more'), exact: true }).click(); await picker.locator('option[value="45"]').waitFor({ state: 'attached' })
    check(await picker.locator('option').count() === 46, 'All 45 eligible restaurants reachable with paging')
    check(await picker.inputValue() === '2' && new Set(await picker.locator('option').evaluateAll(rows => rows.map(row => row.value))).size === 46, 'Paging preserves selected id and no duplicate options')
    check(c.state.requests.filter(row => row.path === '/api/v1/feedback/restaurants').map(row => new URL(row.url).searchParams.get('afterId')).join(',') === ',20,40', 'Uses authoritative restaurant cursors, not first-page-only')
    await c.shot('simplified-restaurant-picker')
    await c.page.getByLabel(c.t('selectRestaurant'), { exact: true }).selectOption('2')
    check(!c.state.requests.some(row => row.path === '/api/v1/feedback/records'), 'Optional records load only when requested')
    await c.page.locator('.feedback-records summary').click(); await c.page.waitForFunction(() => document.querySelectorAll('.feedback-records select:last-child option').length > 1 || document.querySelectorAll('.feedback-records select')[1]?.options.length > 1)
    check(c.state.requests.some(row => row.url.includes('/feedback/records?') && row.url.includes('restaurantId=2')), 'Own records request uses selected restaurant scope')
    await c.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 1440]) {
    const c = await setup({ language, width, theme: width === 320 ? 'dark' : 'light' })
    c.state.threads[0].restaurantName = null
    await c.open('/requests?threadId=1'); await ready(c)
    const label = c.t('restaurant') + ' #1'
    await c.page.locator('.feedback-thread-list li').nth(1).waitFor()
    check(await c.page.locator('.feedback-thread-list strong').allTextContents().then(rows => rows.includes(label) && rows.includes(c.t('support'))), 'Mixed historical restaurant/support page stays readable')
    check(await c.page.locator('.feedback-conversation-header h2').innerText() === label, 'Unavailable restaurant retains its destination and ID')
    check(await c.page.locator('.feedback-history').innerText().then(text => text.includes('Private fixture request 1')), 'Historical restaurant entries remain available')
    await c.page.locator('.feedback-thread-list li').filter({ hasText: c.t('support') }).getByRole('button').click()
    await c.page.locator('.feedback-history p').filter({ hasText: 'Private fixture request 2' }).waitFor()
    check(await c.page.locator('.feedback-conversation-header h2').innerText() === c.t('support'), 'Support thread keeps the support label')
    await c.page.locator('.feedback-thread-list li').filter({ hasText: label }).getByRole('button').click()
    await c.page.locator('.feedback-history p').filter({ hasText: 'Private fixture request 1' }).waitFor()
    await c.page.reload(); await ready(c)
    check(await c.page.locator('.feedback-conversation-header h2').innerText() === label, 'Reload reopens the same historical restaurant thread')
    check(await c.page.locator('.feedback-inbox [role=alert], .feedback-conversation [role=alert]').count() === 0, 'Null historical name is not a response-contract error')
    check(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Historical fallback fits mobile and desktop')
    check(c.state.requests.filter(row => row.method === 'POST' && row.path.includes('/feedback')).length === 0, 'History navigation and reload never write or acknowledge')
    await c.shot('historical-restaurant-' + width + '-' + language)
    await c.close()
  }
  for (const width of [320, 390, 1440]) for (const language of ['az', 'en', 'ru']) for (const theme of ['light', 'dark']) {
    const c = await setup({ width, language, theme }); await c.open('/requests?threadId=1'); await ready(c)
    const rect = await c.page.locator('.feedback-launcher').boundingBox(), size = c.page.viewportSize()
    check(rect.width === 56 && rect.height === 56 && Math.abs(size.width - rect.x - rect.width - (width <= 600 ? 16 : 24)) < 1, `${width}/${language}/${theme} launcher dimensions`)
    await c.page.evaluate(() => { const panel = document.createElement('aside'); panel.className = 'announcement-panel'; panel.textContent = 'Fixture bottom surface'; panel.style.height = '100px'; document.body.append(panel) })
    await c.page.waitForFunction(() => { const icon = document.querySelector('.feedback-launcher').getBoundingClientRect(), panel = document.querySelector('.announcement-panel').getBoundingClientRect(); return icon.bottom <= panel.top - 8 })
    check(true, 'Real measured obstacle clearance')
    await c.page.evaluate(() => document.querySelector('.announcement-panel').remove())
    await c.page.locator('.feedback-launcher').click(); await c.page.locator('dialog').waitFor()
    check(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth), 'No horizontal overflow')
    await c.shot(`chooser-${width}-${language}-${theme}`)
    await c.page.getByRole('button', { name: c.t('contactRestaurant'), exact: false }).click(); await c.page.getByLabel(c.t('requestText'), { exact: true }).waitFor()
    check(await c.page.getByLabel(c.t('selectRestaurant'), { exact: true }).inputValue() === '', 'Global has no invented restaurant')
    await c.page.getByLabel(c.t('selectRestaurant'), { exact: true }).selectOption('1')
    await c.page.getByLabel(c.t('requestText'), { exact: true }).fill('Long private request '.repeat(15))
    await c.shot(`restaurant-form-${width}-${language}-${theme}`)
    check(await c.page.locator('dialog').evaluate(element => element.scrollWidth <= element.clientWidth), 'Long form text fits')
    await c.close()
  }
  console.log(`${checks} built-app mocked browser checks passed; ${shots} screenshots; no real API/provider E2E`)
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ checks, screenshots: shots, passed: true, mockApi: true, actualChrome: true, combinedBackendE2E: false, completedAt: new Date().toISOString() }, null, 2))
} catch (error) {
  if (active) { console.error(active.state.requests.filter(row => row.path.includes('/feedback')).map(row => `${row.method} ${row.path}`)); console.error(await active.page.locator('body').innerText().catch(() => '')); await active.page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {}) }
  throw error
} finally { await browser.close() }
