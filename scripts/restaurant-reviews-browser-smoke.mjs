import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { reviewFixtureState, reviewFixtureResponse, reviewTime } from './restaurant-reviews-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59987', dist = path.resolve('dist'), output = path.resolve(process.env.REVIEWS_OUTPUT || 'dist/review-browser')
fs.mkdirSync(output, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(lang => [lang, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`))]))
let checks = 0, screenshots = 0, lastFixture
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
async function fixture({ role = 5, language = 'az', route = '/restaurants/1#restaurant-reviews', prepare = () => {} } = {}) {
  const state = reviewFixtureState(role), errors = [], requests = [], holds = []; prepare(state)
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(lang => localStorage.setItem('ecafe.language', lang), language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname
    requests.push({ path: p, method: request.method(), query: url.search })
    if (url.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'qa', connectionToken: 'qa', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      const result = reviewFixtureResponse(state, url, request.method(), request.postData() ? request.postDataJSON() : null, request.headers())
      const hold = holds.find(h => !h.used && h.match(p, request)); if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      if (result.drop) return route.abort().catch(() => {})
      return route.fulfill({ status: result.status, contentType: 'application/json', body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic local error' } : result.data) }).catch(() => {})
    }
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(14000); page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + route)
  return lastFixture = { state, context, page, requests, tr: key => catalogs[language]['ui.restaurantReviews.' + key], hold(match) { const h = { match, started: deferred(), release: deferred(), used: false }; holds.push(h); return h }, async close() { holds.forEach(h => h.release.resolve()); await context.close(); check(errors, [], 'No uncaught browser errors') } }
}
async function navigate(page, to) { await page.evaluate(to => { history.pushState({ ...history.state, key: crypto.randomUUID() }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) }, to) }
async function capture(f, name) {
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  check((await f.page.locator('main').innerText()).includes('ui.restaurantReviews.'), false, 'Feature copy is translated')
  await f.page.screenshot({ path: path.join(output, name + '.png') }); screenshots++
}
async function recorded(f) { await f.page.getByText(f.tr('recorded'), { exact: true }).waitFor() }
const writeCalls = f => f.state.reviewCalls.filter(r => r.method !== 'GET')
try {
  {
    const f = await fixture({ role: 0 }); await f.page.locator('.reviews-public-list .review-entry').first().waitFor()
    check(await f.page.locator('.reviews-public-list .review-entry').count(), 20)
    check((await f.page.locator('.reviews-summary').innerText()).includes('40'), true, 'Global summary is not the current page length')
    check(f.state.reviewCalls.some(r => /\/(me|reactions|management)/.test(r.path)), false, 'Guest does not fetch private review data')
    check(await f.page.locator('.review-entry script').count(), 0, 'Customer content is plain text')
    await f.page.locator('.reviews-more button').click(); await f.page.waitForFunction(() => document.querySelectorAll('.reviews-public-list .review-entry').length === 40)
    check(f.state.reviewCalls.some(r => r.query === '?beforeId=21'), true)
    await f.page.locator('.review-like').first().click(); await f.page.waitForURL('**/login'); check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.locator('.reviews-visit-panel select').waitFor(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click()
    await p.locator('.review-composer button[type=submit]').click(); check(writeCalls(f).length, 0, 'Missing stars cannot reach HTTP')
    for (const value of ['3.45', '3,45', '0', '5.1']) { await p.getByRole('spinbutton').fill(value); await p.locator('.review-composer button[type=submit]').click(); check(writeCalls(f).length, 0, 'Invalid precision/range cannot send HTTP'); check(await p.getByRole('spinbutton').inputValue(), value, 'Invalid input is never clamped or rounded') }
    await p.getByRole('spinbutton').fill('3,4'); await p.locator('.review-composer textarea').fill('Saved review draft')
    const hold = f.hold((p, r) => p.endsWith('/reviews') && r.method() === 'POST')
    await p.locator('.review-composer button[type=submit]').evaluate(button => { button.click(); button.click() }); await hold.started.promise
    check(writeCalls(f).length, 1, 'Double click is synchronously locked'); check(writeCalls(f)[0].body.rating, 3.4); check(typeof writeCalls(f)[0].body.rating, 'number'); check(await p.locator('.review-composer textarea').isDisabled(), true)
    hold.release.resolve(); await recorded(f); await p.getByText('Saved review draft', { exact: true }).first().waitFor()
    check((await p.locator('.reviews-summary').innerText()).includes('41'), true)
    const created = f.state.reviews.at(-1); created.likeCount = 7; created.reply = { body: 'Manager retained reply', updatedAt: reviewTime, isEdited: false }
    await p.getByRole('button', { name: f.tr('edit'), exact: true }).click(); check(Number((await p.getByRole('spinbutton').inputValue()).replace(',', '.')), 3.4); await p.getByRole('spinbutton').fill('3.7'); await p.locator('.review-composer textarea').fill('Edited customer text')
    await p.locator('.review-composer button[type=submit]').click(); await p.getByText('Edited customer text', { exact: true }).first().waitFor()
    check(created.likeCount, 7); check(created.reply.body, 'Manager retained reply'); check(created.rating, 3.7); check(writeCalls(f)[1].path.endsWith('/' + created.id), true, 'Decimal edit keeps the same review identity')
    await p.getByRole('button', { name: f.tr('delete'), exact: true }).first().click(); await p.locator('.reviews-confirm button').first().click()
    await p.getByRole('button', { name: f.tr('write'), exact: true }).waitFor(); check(created.deleted, true)
    await p.locator('.reviews-visit-panel select').selectOption('299'); await p.getByText(f.tr('eligibility.AccountOpen'), { exact: true }).waitFor()
    check(await p.locator('.review-composer').count(), 0)
    await p.locator('.reviews-visit-panel select').selectOption('298'); await p.getByText(f.tr('eligibility.ServiceNotReceived'), { exact: true }).waitFor()
    await p.locator('.reviews-visit-panel select').selectOption('297'); check(await p.getByRole('button', { name: f.tr('write'), exact: true }).count(), 0)
    await p.getByRole('button', { name: f.tr('edit'), exact: true }).click(); check(Number((await p.getByRole('spinbutton').inputValue()).replace(',', '.')), 4, 'Existing whole-number rating is preserved'); check((await p.getByRole('spinbutton').inputValue()).endsWith('0'), true, 'Existing integer is presented with one decimal place')
    await f.close()
  }
  for (const applied of [true, false]) {
    const f = await fixture(); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await p.getByRole('spinbutton').fill('3.7')
    f.state[applied ? 'dropNext' : 'dropBeforeSave'] = true
    await p.locator('.review-composer button[type=submit]').click(); await p.getByText(f.tr('unknown'), { exact: true }).waitFor()
    check(writeCalls(f).length, 1); const original = structuredClone(writeCalls(f)[0].body)
    await p.reload(); await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    if (!applied) { await p.getByText(f.tr('notRecorded'), { exact: true }).waitFor(); check(writeCalls(f).length, 1); await p.getByRole('button', { name: f.tr('retrySame'), exact: true }).click() }
    await recorded(f); check(writeCalls(f).length, applied ? 1 : 2)
    if (!applied) check(writeCalls(f)[1].body, original, 'Explicit retry uses the exact same UUID and body')
    check(f.state.reviews.filter(r => r.visitId === 300 && !r.deleted).length, 1)
    await capture(f, applied ? 'unknown-applied-restored' : 'unknown-not-recorded-same-intent'); await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await p.getByRole('spinbutton').fill('3.4'); await p.locator('.review-composer textarea').fill('My preserved draft')
    f.state.failNext = 409; await p.locator('.review-composer button[type=submit]').click(); await p.getByText(f.tr('changed'), { exact: true }).waitFor()
    check(await p.locator('.review-composer textarea').inputValue(), 'My preserved draft'); check(await p.locator('.review-composer button[type=submit]').isDisabled(), true)
    await p.locator('.reviews-draft-comparison').getByRole('button', { name: f.tr('viewLatest'), exact: true }).click()
    await p.getByRole('button', { name: f.tr('useLatestVersion'), exact: true }).click(); check(await p.locator('.review-composer textarea').inputValue(), 'My preserved draft')
    f.state.failNext = 401; const refreshes = f.requests.filter(r => r.path.endsWith('/user/refresh')).length
    await p.locator('.review-composer button[type=submit]').click(); await p.getByText(f.tr('denied'), { exact: true }).waitFor()
    check(f.requests.filter(r => r.path.endsWith('/user/refresh')).length, refreshes, 'Denied mutation is not silently refreshed/replayed')
    await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    const like = p.locator('.review-like').first(); await like.waitFor(); await p.waitForFunction(() => !document.querySelector('.review-like').disabled)
    const hold = f.hold((p, r) => p.endsWith('/like') && r.method() === 'PUT')
    await like.evaluate(button => { button.click(); button.click() }); await hold.started.promise; check(writeCalls(f).length, 1)
    check(writeCalls(f)[0].body.liked, true); hold.release.resolve(); await recorded(f); check(await p.locator('.review-like').first().getAttribute('aria-pressed'), 'true')
    await p.locator('.review-like').first().click(); await p.waitForFunction(() => document.querySelector('.review-like')?.getAttribute('aria-pressed') === 'false')
    check(writeCalls(f)[1].body, { requestId: writeCalls(f)[1].body.requestId, expectedVersion: 1, liked: false })
    await p.locator('.reviews-more button').click(); await p.getByRole('button', { name: new RegExp(f.tr('ownLike').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).waitFor()
    check(await p.locator('.review-like[title]').isDisabled(), true, 'The author cannot react to their own review')
    await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await p.getByRole('spinbutton').fill('3.4'); await p.locator('.review-composer textarea').fill('Long plain text '.repeat(30))
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await p.setViewportSize({ width, height: 1000 }); await p.evaluate(t => document.documentElement.dataset.theme = t, theme); await p.locator('.reviews-heading').scrollIntoViewIfNeeded(); await capture(f, `customer-${language}-${width}-${theme}`)
    }
    await p.setViewportSize({ width: 1440, height: 1000 }); await p.evaluate(() => document.documentElement.style.zoom = '2'); await capture(f, `customer-${language}-csszoom200`)
    await f.close()
  }
  {
    const f = await fixture({ prepare: s => { s.visits[0].awaitingAdminReview = true } }); const p = f.page
    await p.getByText(f.tr('awaiting'), { exact: true }).waitFor(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await p.getByRole('spinbutton').fill('5.0'); await p.locator('.review-composer textarea').fill('QA private hidden text'); await p.locator('.review-composer button[type=submit]').click(); await recorded(f)
    check(await p.locator('.reviews-public-list').innerText().then(t => t.includes('QA private hidden text')), false)
    check(f.state.reviews.at(-1).restricted, true); check((await p.locator('.reviews-summary').innerText()).includes('40'), true)
    await p.getByRole('button', { name: f.tr('delete'), exact: true }).first().click(); await p.locator('.reviews-confirm button').first().click(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await p.getByRole('spinbutton').fill('4.0'); await p.locator('.review-composer button[type=submit]').click(); await p.getByRole('button', { name: f.tr('edit'), exact: true }).waitFor()
    check(f.state.reviews.at(-1).restricted, true, 'Deleting/recreating does not clear a visit restriction'); check(f.state.reviews.at(-1).likeCount, 0); check(f.state.reviews.at(-1).reply, null)
    await p.locator('.reviews-heading').scrollIntoViewIfNeeded(); await capture(f, 'awaiting-admin'); await f.close()
  }
  for (const role of [2, 4, 6]) {
    const f = await fixture({ role, route: '/admin/restaurant-reviews' }); await f.page.getByText(f.tr('denied'), { exact: true }).waitFor(); check(f.state.reviewCalls.length, 0, 'No moderation fetch for unauthorized roles'); await f.close()
  }
  {
    const f = await fixture({ role: 1, route: '/admin/restaurant-reviews', prepare: s => { s.adminPermission = false } }); await f.page.getByText(f.tr('denied'), { exact: true }).waitFor(); check(f.state.reviewCalls.length, 0, 'Platform role without permission33 cannot enter'); await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/admin/restaurants/1/reviews?reviewId=40' }); const p = f.page
    await p.getByRole('button', { name: f.tr('editReply'), exact: true }).click(); await p.locator('.reviews-staff-form textarea').fill('Updated manager reply')
    await p.locator('.reviews-staff-form button[type=submit]').click(); await recorded(f); check(f.state.reviews[0].reply.body, 'Updated manager reply')
    f.state.reviews[0].canReply = false; await p.reload(); await p.getByRole('button', { name: f.tr('editReply'), exact: true }).waitFor(); check(await p.getByRole('button', { name: f.tr('editReply'), exact: true }).isDisabled(), true)
    await p.getByRole('button', { name: f.tr('report'), exact: true }).click(); await p.locator('.reviews-staff-form textarea').fill('Reason for platform review')
    await p.locator('.reviews-staff-form button[type=submit]').click(); await recorded(f); check(f.state.reviews[0].restricted, false, 'Report does not hide the review')
    await p.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'manager-mobile'); await f.close()
  }
  {
    const f = await fixture({ role: 1, route: '/admin/restaurant-reviews?restaurantId=1&visitId=1040', prepare: s => { s.history = Array.from({ length: 25 }, (_, i) => ({ id: String(9007199254740993n + BigInt(i)), visitId: 1040, isRestricted: false, reason: 'Earlier decision', at: reviewTime, actorUserId: 42 })) } }); const p = f.page
    await p.getByRole('button', { name: f.tr('hide'), exact: true }).click(); await p.locator('.reviews-staff-form textarea').fill('Personal data disclosed')
    await p.locator('.reviews-staff-form button[type=submit]').click(); await recorded(f); check(f.state.reviews[0].restricted, true)
    await p.locator('.reviews-audit').last().locator('summary').click(); await p.locator('.reviews-audit').last().getByRole('button', { name: f.tr('more'), exact: true }).click()
    await p.waitForFunction(() => document.querySelectorAll('.reviews-audit ol li').length > 20)
    check(f.state.reviewCalls.some(r => r.query === '?beforeId=9007199254740999'), true, 'Audit cursor keeps its exact digits beyond JS safe integer range')
    await p.setViewportSize({ width: 390, height: 1000 }); await capture(f, 'admin-moderation-mobile')
    await p.getByRole('button', { name: f.tr('restore'), exact: true }).click(); await p.locator('.reviews-staff-form textarea').fill('Restriction reviewed and resolved'); await p.locator('.reviews-staff-form button[type=submit]').click(); await p.getByRole('button', { name: f.tr('hide'), exact: true }).waitFor(); check(f.state.reviews[0].restricted, false)
    await f.close()
  }
  {
    const f = await fixture({ route: '/restaurants/2#restaurant-reviews' }); await f.page.getByText(f.tr('empty'), { exact: true }).waitFor(); check(await f.page.locator('.reviews-summary-score').count(), 0); await capture(f, 'empty-no-fake-rating'); await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.locator('.reviews-public-list .review-entry').first().waitFor()
    const hold = f.hold((p, r) => p === '/api/v1/public/restaurants/1/reviews' && r.method() === 'GET')
    await p.evaluate(() => dispatchEvent(new Event('focus'))); await hold.started.promise
    await navigate(p, '/restaurants/2#restaurant-reviews'); await p.getByText(f.tr('empty'), { exact: true }).waitFor()
    hold.release.resolve(); await p.waitForTimeout(80)
    check(await p.locator('.review-entry').count(), 0, 'Late previous-restaurant response cannot replace current data')
    check(await p.locator('.reviews-own-saved').count(), 0, 'Own visit data is scoped to the current restaurant')
    await navigate(p, '/restaurants/1#restaurant-reviews'); await p.locator('.review-entry').first().waitFor()
    check((await p.locator('.reviews-summary').innerText()).includes('40'), true, 'ABA navigation reads current restaurant again')
    await f.close()
  }
  for (const role of [2, 3]) {
    const f = await fixture({ role }); await f.page.locator('.review-entry').first().waitFor(); check(await f.page.locator('.review-like').count(), 0, 'Staff/owner have no customer reaction action'); check(f.state.reviewCalls.some(r => /\/(me|reactions)$/.test(r.path)), false); await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/admin/restaurants/2/reviews' }); await f.page.getByText(f.tr('denied'), { exact: true }).waitFor(); check(f.state.reviewCalls.length, 0, 'Manager cannot use another restaurant route'); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const role of [3, 1]) {
    const f = await fixture({ language, role, route: role === 3 ? '/admin/restaurants/1/reviews?reviewId=40' : '/admin/restaurant-reviews?restaurantId=1&visitId=1040' })
    await f.page.locator('.reviews-editor .review-entry').waitFor()
    await f.page.getByRole('button', { name: f.tr(role === 3 ? 'editReply' : 'hide'), exact: true }).click()
    await f.page.locator('.reviews-staff-form textarea').fill('A long plain-text draft '.repeat(20))
    for (const width of [320, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme); await f.page.locator('.reviews-editor h2').scrollIntoViewIfNeeded(); await capture(f, `${role === 3 ? 'manager' : 'admin'}-${language}-${width}-${theme}`)
    }
    await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/admin/restaurants/1/reviews?reviewId=40' }), p = f.page
    await p.getByRole('button', { name: f.tr('editReply'), exact: true }).click(); await p.locator('.reviews-staff-form textarea').fill('Retained manager draft')
    f.state.failNext = 409; await p.locator('.reviews-staff-form button[type=submit]').click(); await p.getByText(f.tr('changed'), { exact: true }).waitFor()
    check(await p.locator('.reviews-staff-form textarea').inputValue(), 'Retained manager draft')
    f.state.reviews[0].restricted = true
    await p.getByRole('button', { name: f.tr('viewLatest'), exact: true }).click(); await p.getByText(f.tr('noLongerVisible'), { exact: true }).waitFor()
    check(await p.locator('.reviews-editor .review-entry').count(), 0, 'A newly hidden review is not retained as current management content')
    await p.getByRole('button', { name: f.tr('confirm'), exact: true }).click(); await p.waitForFunction(() => !document.querySelector('.reviews-selection-list button')?.disabled); check(await p.locator('.reviews-selection-list button').first().isDisabled(), false, 'Explicit acknowledgement can exit a no-longer-visible conflict')
    await f.close()
  }
  console.log(`PASS ${checks} built-app mock HTTP review checks; ${screenshots} screenshots; no real API/DB E2E claim`)
} catch (error) {
  if (lastFixture && !lastFixture.page.isClosed()) {
    const diagnostic = await lastFixture.page.evaluate(() => ({ text: document.body.innerText, intents: Object.fromEntries(Object.entries(sessionStorage).filter(([key]) => key.startsWith('ecafe.reviewIntent'))) }))
    fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ checks, ...diagnostic, calls: lastFixture.state.reviewCalls }, null, 2))
    await lastFixture.page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true })
  }
  throw error
} finally { await browser.close() }
