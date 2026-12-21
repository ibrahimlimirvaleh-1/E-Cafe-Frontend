import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { createRequire } from 'node:module'
import { reviewFixtureState, reviewFixtureResponse } from './restaurant-reviews-fixtures.mjs'
import { feedbackFixture } from './feedback-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const dist = path.resolve(process.env.PROFILE_POLISH_DIST || 'dist'), origin = 'http://127.0.0.1:59982'
const out = path.resolve(process.env.PROFILE_POLISH_OUTPUT || 'dist/profile-polish')
fs.mkdirSync(out, { recursive: true })
// Native new-tab navigation needs a real loopback document; application APIs remain mocked.
const staticServer = http.createServer((req, res) => {
  const p = new URL(req.url, origin).pathname
  const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
  if (req.method !== 'GET' || p.startsWith('/api/') || !file.startsWith(dist + path.sep) || !fs.existsSync(file)) { res.writeHead(503); res.end(); return }
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
await new Promise((resolve, reject) => { staticServer.once('error', reject); staticServer.listen(59982, '127.0.0.1', resolve) })
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
let checks = 0, screenshots = 0, active
const check = (actual, expected, why) => { assert.deepEqual(actual, expected, why); checks++ }
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
async function fixture({ width = 1440, language = 'az', theme = 'light', role = 5, route: initialRoute = '/restaurants/1', multi = false, prepare = () => {} } = {}) {
  const state = reviewFixtureState(role), feedback = feedbackFixture(role, language), calls = [], errors = [], external = [], holds = []
  prepare(state)
  const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: width < 600 })
  await context.addInitScript(({ language, theme }) => {
    localStorage.setItem('ecafe.language', language); localStorage.setItem('ecafe.theme', theme)
    window.__documentIdentity = crypto.randomUUID(); window.__submits = 0
    document.addEventListener('submit', () => window.__submits++)
  }, { language, theme })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  const controls = { failProfileChunk: false, hideAfterWrite: false }
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname
    if (url.origin === 'https://fonts.googleapis.com' && request.resourceType() === 'stylesheet') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.origin !== origin) { external.push(url.origin); return route.abort() }
    calls.push({ path: p, query: url.search, method: request.method(), kind: request.resourceType() })
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      const hold = holds.find(h => !h.used && h.match(p, request)); if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      if (p.includes('/feedback')) {
        const result = await feedback.respond({ url: url.href, path: p, method: request.method(), headers: request.headers(), body: request.postData() || '' })
        return route.fulfill(result)
      }
      let result = reviewFixtureResponse(state, url, request.method(), request.postData() ? request.postDataJSON() : null, request.headers())
      if (p === '/api/v1/user/sessions') result = { status: 200, data: [] }
      if (multi && p === '/api/v1/user/refresh') {
        const parts = result.data.accessToken.split('.'), claims = JSON.parse(Buffer.from(parts[1], 'base64url'))
        claims.profiles = [1, 2].map(id => ({ restaurantId: id, restaurantName: `QA Restaurant ${id}`, roleId: 3, isActive: true }))
        parts[1] = Buffer.from(JSON.stringify(claims)).toString('base64url'); result.data.accessToken = parts.join('.')
      }
      if (multi && p === '/api/v1/profile') result.data.profiles = [1, 2].map(id => ({ restaurantId: id, restaurantName: `QA Restaurant ${id}`, roleId: 3, isActive: true }))
      if (controls.hideAfterWrite && p.endsWith('/like') && result.status === 200) state.reviews.find(row => row.id === result.data.reviewId).restricted = true
      if (result.drop) return route.abort()
      return route.fulfill({ status: result.status, contentType: 'application/json', body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic fixture error' } : result.data) }).catch(() => {})
    }
    if (controls.failProfileChunk && /\/ProfilePage-[^/]+\.js$/.test(p)) return route.fulfill({ status: 404 })
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message))
  let documents = 0; page.on('request', request => { if (request.resourceType() === 'document') documents++ })
  await page.goto(origin + initialRoute)
  if (initialRoute.startsWith('/restaurants/')) await page.locator('#restaurant-profile-title').waitFor()
  if (multi) await page.locator('.profile-selection-backdrop button').filter({ hasText: 'QA Restaurant 1' }).click()
  const menu = page.locator('.user-profile-menu'), trigger = page.locator('.user-profile-switcher > summary')
  const f = { page, context, state, calls, controls, menu, trigger, documents: () => documents,
    identity: () => page.evaluate(() => window.__documentIdentity), writes: () => state.reviewCalls.filter(call => call.method !== 'GET'),
    async openMenu() { if (!await menu.isVisible()) await trigger.click(); await menu.waitFor() },
    hold(match) { const h = { match, started: defer(), release: defer(), used: false }; holds.push(h); return h },
    async shot(name) { check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No viewport overflow'); await page.screenshot({ path: path.join(out, name + '.png'), fullPage: false }); screenshots++ },
    async close() { holds.forEach(h => h.release.resolve()); check(errors, [], 'No uncaught browser errors'); check(external, [], 'No live/external HTTP'); await context.close() },
  }; active = f; return f
}
const pending = page => page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.reviewIntent')).map(key => JSON.parse(sessionStorage.getItem(key))).filter(value => value.kind === 'like'))
const reactionReads = f => f.calls.filter(call => call.path.endsWith('/reviews/reactions'))
async function ready(f) {
  const tab = f.page.locator('.restaurant-profile-navigation button').nth(2); await tab.waitFor()
  if (await tab.getAttribute('aria-pressed') !== 'true') await tab.click()
  await f.page.locator('.reviews-public-list .review-like').first().waitFor()
}
async function waitIdle(f) { await f.page.waitForFunction(() => !Object.keys(sessionStorage).some(key => key.startsWith('ecafe.reviewIntent'))); await f.page.locator('.review-like[aria-disabled=false]').first().waitFor() }
try {
  if (process.argv.includes('--baseline')) {
    const f = await fixture(); await ready(f); await f.openMenu()
    const geometry = await f.menu.boundingBox(); await f.trigger.click()
    await f.page.locator('.review-like').first().evaluate(button => { window.__heart = button })
    const h = f.hold((p, req) => p === '/api/v1/public/restaurants/1/reviews' && req.method() === 'GET')
    await f.page.locator('.review-like').first().click(); await h.started.promise
    const observed = { menuWidth: geometry.width, heartDisconnectedDuringRefresh: await f.page.evaluate(() => !window.__heart.isConnected), documentRequests: f.documents(), publicFeedReRead: true }
    check(observed.heartDisconnectedDuringRefresh, true, 'Baseline proves surface replacement, not a document reload')
    fs.writeFileSync(path.join(out, 'baseline.json'), JSON.stringify(observed, null, 2)); h.release.resolve(); await f.close()
  } else {
    if (!process.argv.includes('--p2-only')) {
    if (!process.argv.includes('--navigation-only')) {
    for (const language of ['az', 'en', 'ru']) for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      const f = await fixture({ language, width, theme }); await f.openMenu()
      const measurement = await f.page.evaluate(() => {
        const panel = document.querySelector('.user-profile-menu').getBoundingClientRect(), trigger = document.querySelector('.user-profile-switcher > summary').getBoundingClientRect()
        return { width: panel.width, rightDifference: Math.abs(panel.right - trigger.right), gap: panel.top - trigger.bottom, rows: [...document.querySelectorAll('.user-profile-account-link')].map(row => row.getBoundingClientRect().height) }
      })
      check(measurement.width, width < 768 ? 242 : 252); check(measurement.rightDifference < 1, true); check(measurement.gap, 9); check(measurement.rows, [48, 48])
      check(await f.page.locator('.logout-action').isVisible(), true)
      await f.shot(`menu-${language}-${width}-${theme}`)
      await f.page.keyboard.press('Escape'); check(await f.trigger.evaluate(node => node === document.activeElement), true)
      await f.trigger.press('ArrowDown'); check(await f.menu.locator('a').first().evaluate(node => node === document.activeElement), true)
      await f.page.keyboard.press('ArrowDown'); check(await f.menu.locator('a').last().evaluate(node => node === document.activeElement), true)
      await f.page.keyboard.press('Home'); check(await f.menu.locator('a').first().evaluate(node => node === document.activeElement), true)
      await f.page.keyboard.press('End'); await f.page.keyboard.press('Tab'); await f.menu.waitFor({ state: 'hidden' })
      await f.openMenu(); await f.page.locator('.brand').click(); await f.menu.waitFor({ state: 'hidden' }); await f.close()
    }
    {
      const f = await fixture({ width: 320, language: 'ru', theme: 'dark' }); await f.openMenu()
      await f.menu.locator('.user-profile-account-link span').first().evaluate(node => { node.textContent = 'Очень длинная локализованная строка профиля посетителя ресторана' })
      check(await f.menu.locator('a').first().evaluate(node => node.scrollHeight <= node.clientHeight), true)
      await f.shot('menu-long-label-320-dark'); await f.close()
    }
    {
      const f = await fixture({ role: 3, multi: true, width: 390 }); await f.openMenu()
      check(await f.menu.locator('.user-profile-option').count(), 2, 'Real multi-profile controls remain')
      check(await f.menu.locator('a[href="/requests"]').count(), 0, 'Customer requests link not granted to a staff profile')
      await f.shot('menu-manager-multiple-profiles'); await f.menu.locator('.user-profile-option').last().click()
      await f.page.waitForFunction(() => localStorage.getItem('ecafe.activeProfile.42') === '2:3'); await f.openMenu()
      check(await f.menu.locator('.user-profile-option.active').innerText().then(text => text.includes('QA Restaurant 2')), true)
      await f.close()
    }
    }
    {
      const f = await fixture(); await ready(f); const id = await f.identity()
      await f.openMenu(); const link = f.menu.locator('a[href="/account"]'); await link.hover(); await f.page.waitForTimeout(100)
      check(f.calls.some(call => /\/(ProfilePage|CustomerRequestsPage|MyOrdersPage|RestaurantCatalogPage|AuthPage)-/.test(call.path)), false, 'No target page code before navigation, including hover')
      await link.click(); await f.page.locator('.profile-account-form').waitFor(); check(await f.identity(), id); check(f.documents(), 1)
      await f.page.evaluate(() => { window.__routeLoaders = 0; new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => { if (node.nodeType === 1 && (node.matches?.('.route-load-state') || node.querySelector?.('.route-load-state'))) window.__routeLoaders++ }))).observe(document.getElementById('root'), { childList: true, subtree: true }) })
      await f.page.goBack(); await ready(f); check(await f.page.evaluate(() => window.__routeLoaders), 0, 'Already visited route does not flash a new lazy boundary')
      await f.openMenu(); await f.menu.locator('a[href="/requests"]').hover(); await f.page.waitForTimeout(100)
      check(f.calls.some(call => /CustomerRequestsPage-/.test(call.path)), false); check(f.calls.some(call => call.path === '/api/v1/feedback'), false, 'No requests page data ahead of navigation')
      await f.menu.locator('a[href="/requests"]').click(); await f.page.locator('.feedback-inbox').waitFor(); check(await f.identity(), id); check(f.documents(), 1)
      await f.page.goBack(); await ready(f); await f.page.goForward(); await f.page.locator('.feedback-inbox').waitFor(); check(await f.identity(), id)
      await f.openMenu(); const popupPromise = f.context.waitForEvent('page'); await f.menu.locator('a[href="/account"]').click({ modifiers: ['Control'] }); const popup = await popupPromise
      await popup.waitForURL('**/account'); check(new URL(f.page.url()).pathname, '/requests', 'Ctrl-click keeps the current document'); await popup.close()
      await f.page.bringToFront(); await f.openMenu(); const middlePromise = f.context.waitForEvent('page'); await f.menu.locator('a[href="/account"]').click({ button: 'middle' }); const middle = await middlePromise
      await middle.waitForURL('**/account'); await middle.close(); check(await f.identity(), id)
      await f.page.reload(); await f.page.locator('.feedback-inbox').waitFor(); check(new URL(f.page.url()).pathname, '/requests', 'Explicit deep-link reload stays at the same route'); check(f.documents(), 2)
      await f.close()
    }
    if (!process.argv.includes('--navigation-only')) {
    for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
      const f = await fixture({ width, theme }); await ready(f)
      await f.page.locator('.reviews-more button').click(); await f.page.waitForFunction(() => document.querySelectorAll('.reviews-public-list .review-entry').length === 40)
      const heart = f.page.locator('.reviews-public-list .review-like').last(); await heart.scrollIntoViewIfNeeded(); await heart.focus()
      const identity = await f.identity(), url = f.page.url(), fullReads = f.calls.filter(call => /\/reviews(?:\/me)?$/.test(call.path)).length
      const target = Number(f.state.reviews.filter(row => row.owner !== '42').at(-1).id), h = f.hold((p, req) => p.endsWith('/reviews/reactions') && new URL(req.url()).searchParams.getAll('reviewIds').join(',') === String(target))
      const before = await heart.evaluate(node => { window.__heart = node; window.__card = node.closest('.review-entry'); const s = getComputedStyle(node); return { border: s.borderColor, background: s.backgroundColor, color: s.color, stroke: getComputedStyle(node.querySelector('svg')).stroke, top: node.getBoundingClientRect().top } })
      if (width < 600) { await heart.tap(); await heart.evaluate(node => node.click()) }
      else await heart.evaluate(node => { node.click(); node.click() })
      await h.started.promise
      check(f.writes().length, 1, 'Rapid click has one canonical write'); check(await f.page.evaluate(() => window.__heart.isConnected), true); check(await heart.getAttribute('aria-pressed'), 'false', 'No optimistic success before authoritative reaction read')
      check(await heart.isDisabled(), true); check(await heart.evaluate(node => node === document.activeElement), true)
      h.release.resolve(); await waitIdle(f); check(await heart.getAttribute('aria-pressed'), 'true'); check(await heart.locator('span').innerText(), '3')
      check(await f.page.locator('.reviews-public-list .review-entry').count(), 40, 'Loaded pagination remains in place')
      check(f.calls.filter(call => /\/reviews(?:\/me)?$/.test(call.path)).length, fullReads, 'Like does not reload public feed or customer visits')
      check(await f.page.evaluate(() => window.__heart.isConnected && window.__card.isConnected && window.__heart === document.activeElement), true)
      const after = await heart.evaluate(node => { const s = getComputedStyle(node), svg = getComputedStyle(node.querySelector('svg')); return { border: s.borderColor, background: s.backgroundColor, color: s.color, stroke: svg.stroke, fill: svg.fill, top: node.getBoundingClientRect().top } })
      check(after.border, before.border); check(after.background, before.background); check(after.color, before.color); check(after.stroke, before.stroke); check(after.fill !== after.stroke, true, 'Only the heart fill changes color')
      check(Math.abs(after.top - before.top) < 2, true, 'The focused heart stays at the same viewport position')
      check(await f.identity(), identity); check(f.page.url(), url); check(f.documents(), 1); check(await f.page.evaluate(() => window.__submits), 0)
      await f.shot(`heart-liked-${width}-${theme}`)
      await heart.click(); await waitIdle(f); check(await heart.getAttribute('aria-pressed'), 'false'); check(await heart.locator('span').innerText(), '2'); check(f.writes().length, 2)
      await f.close()
    }
    {
      const f = await fixture(); await ready(f); const heart = f.page.locator('.review-like').first()
      f.state.failNext = 400; await heart.click(); await f.page.locator('.reviews-operation-status').waitFor(); check(await heart.getAttribute('aria-pressed'), 'false'); check(f.state.receipts.size, 0)
      f.state.dropNext = true; await heart.click(); await f.page.locator('.reviews-operation-status button').first().waitFor()
      const [intent] = await pending(f.page); check(Boolean(intent?.requestId), true); check(await heart.getAttribute('aria-pressed'), 'false')
      await f.page.locator('.reviews-operation-status button').first().click(); await waitIdle(f); check(await heart.getAttribute('aria-pressed'), 'true'); check(f.writes().length, 2, 'Receipt recovery does not send another write')
      check(f.state.reviewCalls.some(call => call.path.endsWith('/reactions/operations/' + intent.requestId)), true); await f.close()
    }
    {
      const f = await fixture(); await ready(f); f.controls.hideAfterWrite = true
      await f.page.locator('.review-like').first().click(); await waitIdle(f)
      check(await f.page.getByText('Yeməklər və xidmət xoşuma gəldi. <script>plain text</script>', { exact: true }).count(), 0, 'An unavailable target is removed and the global summary revalidated')
      check(await f.page.locator('.reviews-public-list .review-entry').count(), 20); check((await pending(f.page)).length, 0)
      check(await f.page.locator('.reviews-summary').innerText().then(text => text.includes('39')), true)
      f.state.reviews[0].restricted = false; f.controls.hideAfterWrite = false
      await f.page.evaluate(() => dispatchEvent(new Event('focus')))
      await f.page.getByText('Yeməklər və xidmət xoşuma gəldi. <script>plain text</script>', { exact: true }).waitFor()
      check(f.writes().length, 1); await f.close()
    }
    {
      const f = await fixture(); f.state.reviews.push({ ...f.state.reviews[0], rid: 2, id: 50, visitId: 1050, comment: 'Foreign scope review' }); await ready(f)
      const h = f.hold((p, req) => p.endsWith('/reviews/reactions') && new URL(req.url()).searchParams.getAll('reviewIds').join(',') === '40')
      await f.page.locator('.review-like').first().click(); await h.started.promise; const [intent] = await pending(f.page)
      await f.page.evaluate(() => { history.pushState({ ...history.state, key: crypto.randomUUID() }, '', '/restaurants/2#restaurant-reviews'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
      await f.page.getByText('Foreign scope review', { exact: true }).waitFor(); h.release.resolve()
      await f.page.waitForTimeout(80)
      check((await pending(f.page))[0]?.requestId, intent.requestId, 'Old aborted reaction refresh cannot clear the previous scope intent')
      check(await f.page.locator('.review-like').first().getAttribute('aria-pressed'), 'false', 'Old scope result cannot change the other restaurant heart')
      await f.page.goBack(); await ready(f); await f.page.locator('.reviews-operation-status button').first().waitFor()
      await f.page.locator('.reviews-operation-status button').first().click(); await waitIdle(f)
      check(f.writes().length, 1, 'Scope ABA recovers the original UUID without another write'); await f.close()
    }
    {
      const f = await fixture(); await ready(f); const heart = f.page.locator('.review-like').first()
      await heart.focus(); await heart.press('Space'); await waitIdle(f)
      check(await heart.getAttribute('aria-pressed'), 'true', 'Native Space activates the same button without form submission')
      check(await heart.evaluate(node => node === document.activeElement), true)
      check(await heart.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'), true, 'Keyboard focus remains visible')
      await heart.press('Space'); await waitIdle(f); check(await heart.getAttribute('aria-pressed'), 'false'); check(f.writes().length, 2); check(await f.page.evaluate(() => window.__submits), 0)
      await f.close()
    }
    }
    }
    if (!process.argv.includes('--navigation-only')) for (const variant of ['customer', 'reaction', 'customer-refresh-denied']) {
      const rid = variant === 'reaction' ? 2 : 1
      const f = await fixture({ role: variant === 'reaction' ? 4 : 5, route: `/restaurants/${rid}#restaurant-reviews`, prepare: state => {
        if (rid === 2) state.reviews.push(...state.reviews.map(row => ({ ...row, id: row.id + 100, rid: 2, visitId: row.visitId + 2000, owner: 'other' })))
      } })
      await ready(f); await f.page.locator('.reviews-more button').click()
      await f.page.waitForFunction(() => document.querySelectorAll('.reviews-public-list .review-entry').length === 40)
      f.state.dropNext = true; await f.page.locator('.review-like').last().click()
      await f.page.locator('.reviews-operation-status button').first().waitFor()
      const [original] = await pending(f.page)
      check(original.targetId, rid === 1 ? 1 : 101, 'The uncertain like belongs to the second page')
      check(f.state.receipts.has(original.requestId), true, 'The server applied the original request before losing its response')
      await f.page.reload(); await ready(f)
      check(await f.page.locator('.reviews-public-list .review-entry').count(), 20)
      check(await f.page.locator('.reviews-more button').isDisabled(), true)
      check((await pending(f.page))[0], original, 'Reload retains the exact original UUID/body')
      const before = f.calls.length
      if (variant === 'customer-refresh-denied') {
        f.state.customerReadStatus = 403
        await f.page.locator('.reviews-operation-status button').first().click()
        const copy = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/az.json', 'utf8'))
        await f.page.locator('.reviews-operation-status').getByText(copy['ui.restaurantReviews.denied'], { exact: true }).waitFor()
        check((await pending(f.page))[0], original, 'A failed full refresh cannot release the original operation')
        check(await f.page.locator('.reviews-more button').isDisabled(), true)
        check(f.writes().length, 1, 'A failed authoritative read must not replay the write')
        f.state.customerReadStatus = 0
      }
      await f.page.locator('.reviews-operation-status button').first().click(); await waitIdle(f)
      check((await pending(f.page)).length, 0, 'Authoritative same-scope refresh completes second-page recovery')
      check(await f.page.locator('.reviews-more button').isDisabled(), false)
      check(f.calls.slice(before).filter(call => call.method === 'GET' && (call.path === `/api/v1/public/restaurants/${rid}/reviews` || call.path === `/api/v1/restaurants/${rid}/reviews/me`)).length >= (rid === 1 ? 2 : 1), true, 'Recovery uses the existing full feed/context fallback')
      const lookups = f.state.reviewCalls.filter(call => call.path.endsWith('/reactions/operations/' + original.requestId))
      check(lookups.length, variant === 'customer-refresh-denied' ? 2 : 1)
      check(f.writes().length, 1, 'Recovery sends no new POST/PUT or replacement UUID')
      check(f.writes()[0].body.requestId, original.requestId)
      await f.page.locator('.reviews-more button').click()
      await f.page.waitForFunction(() => document.querySelectorAll('.reviews-public-list .review-entry').length === 40)
      const heart = f.page.locator('.review-like').last()
      await f.page.waitForFunction(() => document.querySelector('.reviews-public-list .review-entry:last-child .review-like')?.getAttribute('aria-pressed') === 'true')
      check(await heart.locator('span').innerText(), '3', 'Loading the recovered target shows the real stored reaction')
      await f.close()
    }
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, screenshots, mockApi: true, actualChrome: true, liveWrites: 0, passed: true }, null, 2))
  }
  console.log(`PASS ${checks} profile menu/navigation/heart browser checks; ${screenshots} screenshots; mock-only HTTP/WebSocket`)
} catch (error) {
  if (active) { await active.page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {}); fs.writeFileSync(path.join(out, 'failure.json'), JSON.stringify({ pages: active.context.pages().map(page => page.url()), calls: active.calls.slice(-50) }, null, 2)); console.error(await active.page.locator('body').innerText().catch(() => '')) }
  throw error
} finally { await browser.close(); await new Promise(resolve => staticServer.close(resolve)) }
