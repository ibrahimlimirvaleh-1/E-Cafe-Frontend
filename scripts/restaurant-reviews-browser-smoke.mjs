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
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', hasTouch: true })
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
async function chooseRating(page, value) {
  const slider = page.getByRole('slider'); await slider.focus(); await slider.press('Home')
  for (let tenth = 10; tenth < Math.round(value * 10); tenth++) await slider.press('ArrowRight')
}
async function ownAction(f, key) {
  const menu = f.page.locator('.reviews-own-menu')
  if (!(await menu.getAttribute('open'))) { if (!(await menu.evaluate(el => el.open))) await menu.locator('summary').click() }
  await menu.getByRole('button', { name: f.tr(key), exact: true }).click()
}
try {
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-report-entry').click()
    await p.locator('.manager-report-form textarea').fill('Keep this private report draft while rechecking access')
    const hold = f.hold((path, request) => path.endsWith('/reviews/management') && request.method() === 'GET')
    await p.evaluate(() => dispatchEvent(new Event('focus'))); await hold.started.promise
    check(await p.locator('.manager-report-form textarea').isDisabled(), true, 'A report draft stays read-only during fresh metadata reconciliation')
    check(await p.locator('.manager-report-form button[type=submit]').isDisabled(), true)
    await p.locator('.manager-report-form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    check(writeCalls(f).length, 0, 'Even a synthetic submit cannot bypass a pending private read')
    hold.release.resolve()
    await p.waitForFunction(() => !document.querySelector('.manager-report-form textarea').disabled)
    check(await p.locator('.manager-report-form textarea').inputValue(), 'Keep this private report draft while rechecking access')
    await f.close()
  }
  for (const action of ['reply', 'report']) {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-reply-entry').waitFor()
    const hold = f.hold((path, request) => path.endsWith('/reviews/management') && request.method() === 'GET')
    await card.locator(action === 'reply' ? '.manager-reply-entry' : '.manager-report-entry').click()
    await hold.started.promise
    const settled = new Promise(resolve => {
      // Kohne ciblənmis sorğunun response və ya abort tamamlanmasini gozleyirik.
      const done = request => { if (new URL(request.url()).search === '?beforeId=40' && request.url().includes('/reviews/management')) { p.off('requestfinished', done); p.off('requestfailed', done); resolve() } }
      p.on('requestfinished', done); p.on('requestfailed', done)
    })
    f.state.reviews.find(row => row.id === 39).canReply = false
    await p.evaluate(() => dispatchEvent(new Event('focus')))
    await card.getByText(f.tr('otherManagerReply'), { exact: true }).waitFor()
    if (action === 'report') await p.locator('.manager-report-form textarea').fill('Report remains independent of reply ownership')
    hold.release.resolve(); await settled
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    check(await card.locator('.manager-reply-entry').count(), 0, 'A late old inspection cannot undo a newer canReply=false result')
    check(await card.locator('.manager-inline-reply').count(), 0)
    check(await card.getByText(f.tr('otherManagerReply'), { exact: true }).count(), 1)
    if (action === 'report') {
      check(await p.locator('.manager-report-form textarea').inputValue(), 'Report remains independent of reply ownership')
      check(await p.locator('.manager-report-form button[type=submit]').isDisabled(), false)
    } else check(await card.locator('.manager-report-entry').isDisabled(), false)
    check(writeCalls(f).length, 0, 'Read reconciliation never submits a mutation')
    await f.close()
  }
  {
    const f = await fixture({ prepare: state => { state.visits.find(visit => visit.visitId === 299).visitId = 301 } }), p = f.page
    const write = p.getByRole('button', { name: f.tr('write'), exact: true })
    await write.waitFor()
    const picker = p.locator('.reviews-visit-panel select')
    check(await picker.inputValue(), '300', 'The newest open account is skipped; the completed visit on the same day is selected')
    check(await picker.locator('option').evaluateAll(options => options.map(option => option.value)), ['300', '298', '297'])
    await write.click()
    check(await p.locator('.review-dialog select option[value="301"]').count(), 0, 'The composer also excludes open accounts')
    check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture({ prepare: state => { state.visits = state.visits.filter(visit => visit.visitId === 299) } }), p = f.page
    const write = p.getByRole('button', { name: f.tr('write'), exact: true })
    await p.getByText(f.tr('eligibility.AccountOpen'), { exact: true }).waitFor()
    check(await p.locator('.reviews-visit-panel select').count(), 0, 'A customer with only an open account has no picker')
    check(await write.count(), 0)
    Object.assign(f.state.visits[0], { closedAt: reviewTime, eligibilityCode: 'Eligible', canCreate: true })
    await p.evaluate(() => dispatchEvent(new Event('focus')))
    await write.waitFor()
    check(await p.locator('.reviews-visit-panel select').inputValue(), '299', 'The visit becomes selectable after the account closes and the data refreshes')
    check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture({ prepare: state => {
      const openVisit = state.visits.find(visit => visit.visitId === 299)
      state.visits = [...Array.from({ length: 20 }, (_, index) => ({ ...openVisit, visitId: 301 + index })), state.visits[0]]
    } }), p = f.page
    await p.getByText(f.tr('eligibility.AccountOpen'), { exact: true }).waitFor()
    check(await p.locator('.reviews-visit-panel select').count(), 0)
    await p.getByRole('button', { name: f.tr('moreVisits'), exact: true }).click()
    await p.getByRole('button', { name: f.tr('write'), exact: true }).waitFor()
    check(await p.locator('.reviews-visit-panel select').inputValue(), '300', 'A completed visit can still be found on the next page')
    check(f.state.reviewCalls.some(request => request.query === '?beforeVisitId=301'), true)
    check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture({ prepare: state => {
      const openVisit = state.visits.find(visit => visit.visitId === 299)
      state.visits = [...Array.from({ length: 20 }, (_, index) => ({ ...openVisit, visitId: 301 + index })), state.visits[0]]
    } }), p = f.page
    try {
      const picker = p.locator('.reviews-visit-panel select')
      const more = p.getByRole('button', { name: f.tr('moreVisits'), exact: true })
      const write = p.getByRole('button', { name: f.tr('write'), exact: true })
      const openAccount = p.getByText(f.tr('eligibility.AccountOpen'), { exact: true })
      const pagedVisitResponse = response => {
        const url = new URL(response.url())
        return url.pathname === '/api/v1/restaurants/1/reviews/me' && url.searchParams.get('beforeVisitId') === '301' && response.ok()
      }
      await openAccount.waitFor()
      await more.click()
      await write.waitFor()
      check(await picker.inputValue(), '300')

      const offPageRead = p.waitForResponse(pagedVisitResponse)
      await p.evaluate(() => dispatchEvent(new Event('focus')))
      await offPageRead
      await p.waitForFunction(() => Boolean(document.querySelector('.reviews-visit-panel [data-review-entry="text"]:enabled')))
      check(await picker.inputValue(), '300', 'The refreshed page keeps the eligible selection outside the first page')

      const visit = f.state.visits.find(row => row.visitId === 300)
      Object.assign(visit, { closedAt: null, eligibilityCode: 'AccountOpen', canCreate: false })
      const newPage = p.waitForResponse(pagedVisitResponse)
      await more.click()
      const result = await (await newPage).json()
      check(result.visits.items.find(row => row.visitId === 300).eligibilityCode, 'AccountOpen')
      await more.waitFor({ state: 'hidden' })
      check(await picker.count(), 0, 'The new page overrides the cached eligible visit and removes the picker')
      check(await write.count(), 0, 'An open account cannot leave the old write action active')
      await openAccount.waitFor()
      check(writeCalls(f).length, 0)

      Object.assign(visit, { closedAt: reviewTime, eligibilityCode: 'Eligible', canCreate: true })
      await p.evaluate(() => dispatchEvent(new Event('focus')))
      await more.click()
      await write.waitFor()
      check(await picker.inputValue(), '300', 'The same visit can be selected once the server confirms it closed')
      check(writeCalls(f).length, 0)
    } finally {
      await f.close()
    }
  }
  for (const target of ['298', '297']) {
    const f = await fixture(), p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click()
    await chooseRating(p, 3.4); await p.locator('.review-composer textarea').fill('Draft belongs to the previous visit')
    await p.locator('.review-dialog select').selectOption(target)
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    check(await p.locator('.review-composer').count(), 0, 'Visit switching closes the previous composer context')
    check(await p.locator('.reviews-visit-panel select').inputValue(), target)
    check(await p.locator('.reviews-visit-panel select').evaluate(el => el === document.activeElement), true, 'Focus returns to the newly selected visit')
    check(writeCalls(f).length, 0, 'Switching visits cannot send the previous draft')
    if (target === '297') {
      await ownAction(f, 'edit')
      check(await p.getByRole('slider').inputValue(), '4', 'An existing review requires an explicit edit action with its own rating')
      check(await p.locator('.review-composer textarea').inputValue(), f.state.visits.find(v => v.visitId === 297).review.comment)
    } else {
      check(await p.getByText(f.tr('eligibility.ServiceNotReceived'), { exact: true }).count(), 1)
      check(await p.getByRole('button', { name: f.tr('write'), exact: true }).count(), 0, 'Ineligible visits have no create action')
    }
    await f.close()
  }
  {
    const f = await fixture({ role: 0 }); await f.page.locator('.reviews-public-list .review-entry').first().waitFor()
    check(await f.page.locator('.reviews-public-list .review-entry').count(), 20)
    check((await f.page.locator('.reviews-summary').innerText()).includes('40'), true, 'Global summary is not the current page length')
    check(f.state.reviewCalls.some(r => /\/(me|reactions|management)/.test(r.path)), false, 'Guest does not fetch private review data')
    check(await f.page.locator('.review-entry script').count(), 0, 'Customer content is plain text')
    await f.page.locator('.reviews-more button').click(); await f.page.waitForFunction(() => document.querySelectorAll('.reviews-public-list .review-entry').length === 40)
    check(f.state.reviewCalls.some(r => r.query === '?beforeId=21'), true)
    check(await f.page.locator('.review-like').count(), 0, 'Guests only see the count, not a like action'); check(await f.page.locator('.review-like-count').count(), 40); check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.locator('.reviews-visit-panel select').waitFor(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click()
    check(await p.locator('.review-composer button[type=submit]').isDisabled(), true); check(writeCalls(f).length, 0, 'Missing stars cannot reach HTTP')
    check(await p.getByRole('spinbutton').count(), 0, 'Rating is selected from stars, not a numeric input')
    await chooseRating(p, 3.4); await p.locator('.review-composer textarea').fill('Saved review draft')
    const hold = f.hold((p, r) => p.endsWith('/reviews') && r.method() === 'POST')
    await p.locator('.review-composer button[type=submit]').evaluate(button => { button.click(); button.click() }); await hold.started.promise
    check(writeCalls(f).length, 1, 'Double click is synchronously locked'); check(writeCalls(f)[0].body.rating, 3.4); check(typeof writeCalls(f)[0].body.rating, 'number'); check(await p.locator('.review-composer textarea').isDisabled(), true)
    await p.keyboard.press('Escape'); check(await p.getByRole('dialog').count(), 1, 'A pending write cannot be dismissed')
    await p.keyboard.press('Tab'); check(await p.getByRole('dialog').evaluate(el => el === document.activeElement), true, 'Pending controls cannot send focus into the inert page')
    hold.release.resolve(); await recorded(f); await p.getByText('Saved review draft', { exact: true }).first().waitFor()
    check((await p.locator('.reviews-summary').innerText()).includes('41'), true)
    const created = f.state.reviews.at(-1); created.likeCount = 7; created.reply = { body: 'Manager retained reply', updatedAt: reviewTime, isEdited: false }
    await ownAction(f, 'edit'); check(await p.getByRole('slider').getAttribute('aria-valuenow'), '3.4'); await chooseRating(p, 3.7); await p.locator('.review-composer textarea').fill('Edited customer text')
    await p.locator('.review-composer button[type=submit]').click(); await p.getByText('Edited customer text', { exact: true }).first().waitFor()
    check(created.likeCount, 7); check(created.reply.body, 'Manager retained reply'); check(created.rating, 3.7); check(writeCalls(f)[1].path.endsWith('/' + created.id), true, 'Decimal edit keeps the same review identity')
    await ownAction(f, 'delete'); await p.locator('.reviews-confirm button').first().click()
    await p.getByRole('button', { name: f.tr('write'), exact: true }).waitFor(); check(created.deleted, true)
    check(await p.locator('.reviews-visit-panel select option[value="299"]').count(), 0, 'Open visits remain hidden after a review mutation refresh')
    check(await p.locator('.review-composer').count(), 0)
    await p.locator('.reviews-visit-panel select').selectOption('298'); await p.getByText(f.tr('eligibility.ServiceNotReceived'), { exact: true }).waitFor()
    await p.locator('.reviews-visit-panel select').selectOption('297'); check(await p.getByRole('button', { name: f.tr('write'), exact: true }).count(), 0)
    await ownAction(f, 'edit'); check(await p.getByRole('slider').getAttribute('aria-valuenow'), '4', 'Existing whole-number rating is preserved'); check((await p.locator('.review-rating-value').innerText()).replace(',', '.').includes('4.0'), true)
    await f.close()
  }
  for (const applied of [true, false]) {
    const f = await fixture(); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await chooseRating(p, 3.7)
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
    const f = await fixture(); const p = f.page, rate = p.getByRole('button', { name: f.tr('rate'), exact: true })
    await rate.click(); check(await p.getByRole('dialog').count(), 1)
    check(await p.locator('.review-composer textarea').count(), 0, 'Rating-only mode does not require text')
    const slider = p.getByRole('slider'), submit = p.locator('.review-composer button[type=submit]')
    check(await slider.evaluate(el => el === document.activeElement), true, 'Opening focuses the native range')
    check(await submit.isDisabled(), true)
    const box = await slider.boundingBox(), before = await p.locator('.review-rating-icons').innerHTML(), label = await p.locator('.review-rating-value').innerText()
    await p.mouse.move(box.x + box.width * .74, box.y + 24)
    check(await p.locator('.review-rating-icons').innerHTML(), before, 'Hover does not render another star or fill')
    check(await p.locator('.review-rating-value').innerText(), label); check(await submit.isDisabled(), true)
    check(await p.locator('.review-rating-icons > svg').count(), 5)
    await p.mouse.click(box.x + box.width * 3.4 / 5, box.y + 24)
    check(await slider.inputValue(), '3.4'); check(writeCalls(f).length, 0, 'A star gesture only edits the draft')
    await p.mouse.move(box.x + box.width * 3.4 / 5, box.y + 24); await p.mouse.down(); await p.mouse.move(box.x + box.width * 3.7 / 5, box.y + 24); await p.mouse.up()
    check(await slider.inputValue(), '3.7', 'Active drag changes the same star row in exact tenths'); await chooseRating(p, 3.4)
    await p.getByRole('button', { name: f.tr('addText'), exact: true }).click()
    check(await slider.inputValue(), '3.4'); await p.locator('.review-composer textarea').fill('Retained modal draft')
    await p.keyboard.press('Escape'); check(await p.getByRole('dialog').count(), 0); check(await rate.evaluate(el => el === document.activeElement), true, 'Escape restores the entry action focus')
    check(await p.evaluate(() => document.body.style.overflow), '', 'Closing restores page scrolling')
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click()
    check(await slider.inputValue(), '3.4'); check(await p.locator('.review-composer textarea').inputValue(), 'Retained modal draft')
    const close = p.locator('.review-dialog-close'); await close.focus(); await p.keyboard.press('Shift+Tab')
    check(await p.locator('.review-composer button[type=submit]').evaluate(el => el === document.activeElement), true, 'Native dialog traps backward focus')
    await p.keyboard.press('Tab'); check(await close.evaluate(el => el === document.activeElement), true)
    f.state.failNext = 400; await submit.click(); await p.getByText(f.tr('invalid'), { exact: true }).waitFor()
    check(await p.getByRole('dialog').count(), 1); check(await slider.inputValue(), '3.4'); check(await p.locator('.review-composer textarea').inputValue(), 'Retained modal draft')
    check(writeCalls(f).length, 1, 'A rejected request is never automatically posted again')
    await capture(f, 'modal-rejected-draft-kept')
    await p.keyboard.press('Escape'); await rate.click(); check(await slider.inputValue(), '3.4'); check(await p.locator('.review-composer textarea').inputValue(), 'Retained modal draft')
    await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.getByRole('button', { name: f.tr('rate'), exact: true }).click()
    await p.setViewportSize({ width: 390, height: 844 }); const slider = p.getByRole('slider'), b = await slider.boundingBox()
    await p.touchscreen.tap(b.x + b.width * 3.7 / 5, b.y + 24); check(await slider.inputValue(), '3.7')
    check(await p.locator('.review-rating-icons .review-star-gold').nth(3).getAttribute('offset'), '70%')
    await capture(f, 'stars-only-touch-390')
    f.state.dropNext = true; await p.locator('.review-composer button[type=submit]').click(); await p.getByText(f.tr('unknown'), { exact: true }).waitFor()
    const original = structuredClone(writeCalls(f)[0].body); check(original.comment, null, 'Stars-only payload has no invented required comment')
    await p.keyboard.press('Escape'); await p.getByText(f.tr('unknown'), { exact: true }).waitFor(); check(await p.getByRole('dialog').count(), 0)
    await p.getByRole('button', { name: f.tr('rate'), exact: true }).click(); check(await slider.inputValue(), '3.7'); check(await slider.isDisabled(), true)
    check(writeCalls(f).length, 1, 'Closing/reopening an unknown operation cannot create another one')
    await capture(f, 'unknown-modal-same-operation')
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click(); await recorded(f)
    check(await p.getByRole('dialog').count(), 0); check(writeCalls(f).length, 1); check(f.state.reviews.at(-1).rating, 3.7)
    check(writeCalls(f)[0].body, original); check(await p.locator('.reviews-own-menu summary').evaluate(el => el === document.activeElement), true, 'Applied result returns focus to the own-review action')
    await f.close()
  }
  {
    const f = await fixture(); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await chooseRating(p, 3.4); await p.locator('.review-composer textarea').fill('My preserved draft')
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
    await p.locator('.reviews-more button').click(); await p.waitForFunction(() => document.querySelectorAll('.review-like').length === 39)
    const ownCard = p.locator('.review-entry').filter({ hasText: 'Synthetic review 20' })
    check(await ownCard.locator('.review-like').count(), 0, 'The author cannot react to their own review')
    check(await ownCard.locator('.review-like-count').count(), 1)
    await f.close()
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language }); const p = f.page
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await chooseRating(p, 3.4); await p.locator('.review-composer textarea').fill('Long plain text '.repeat(30))
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await p.setViewportSize({ width, height: 1000 }); await p.evaluate(t => document.documentElement.dataset.theme = t, theme); await p.locator('.reviews-heading').scrollIntoViewIfNeeded(); await capture(f, `customer-${language}-${width}-${theme}`)
    }
    await p.setViewportSize({ width: 1440, height: 1000 }); await p.evaluate(() => document.documentElement.style.zoom = '2'); await capture(f, `customer-${language}-csszoom200`)
    await f.close()
  }
  {
    const f = await fixture({ prepare: s => { s.visits[0].awaitingAdminReview = true } }); const p = f.page
    await p.getByText(f.tr('awaiting'), { exact: true }).waitFor(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await chooseRating(p, 5); await p.locator('.review-composer textarea').fill('QA private hidden text'); await p.locator('.review-composer button[type=submit]').click(); await recorded(f)
    check(await p.locator('.reviews-public-list').innerText().then(t => t.includes('QA private hidden text')), false)
    check(f.state.reviews.at(-1).restricted, true); check((await p.locator('.reviews-summary').innerText()).includes('40'), true)
    await ownAction(f, 'delete'); await p.locator('.reviews-confirm button').first().click(); await p.getByRole('button', { name: f.tr('write'), exact: true }).click(); await chooseRating(p, 4); await p.locator('.review-composer button[type=submit]').click(); await p.locator('.reviews-own-menu summary').waitFor()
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
    f.state.reviews[0].canReply = false; await p.reload(); await p.getByText(f.tr('otherManagerReply'), { exact: true }).waitFor(); check(await p.getByRole('button', { name: f.tr('editReply'), exact: true }).count(), 0)
    await p.locator('[data-manager-review="40"] .manager-report-entry').click(); await p.locator('.manager-report-form textarea').fill('Reason for platform review')
    await p.locator('.manager-report-form button[type=submit]').click(); await p.getByText(f.tr('reportSaved'), { exact: true }).waitFor(); check(f.state.reviews[0].restricted, false, 'Report does not hide the review')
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
    const f = await fixture({ role }); await f.page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/reviews/reactions?')))
    check(await f.page.locator('.review-like').count(), 0, 'An active affiliation prevents liking reviews of that restaurant')
    check(f.state.reviewCalls.some(r => r.path.endsWith('/me')), false); await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/admin/restaurants/2/reviews' }); await f.page.getByText(f.tr('denied'), { exact: true }).waitFor(); check(f.state.reviewCalls.length, 0, 'Manager cannot use another restaurant route'); await f.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const role of [3, 1]) {
    const f = await fixture({ language, role, route: role === 3 ? '/admin/restaurants/1/reviews?reviewId=40' : '/admin/restaurant-reviews?restaurantId=1&visitId=1040' })
    await f.page.locator(role === 3 ? '[data-manager-review="40"] .review-entry' : '.reviews-editor .review-entry').waitFor()
    await f.page.getByRole('button', { name: f.tr(role === 3 ? 'editReply' : 'hide'), exact: true }).click()
    await f.page.locator('.reviews-staff-form textarea').fill('A long plain-text draft '.repeat(20))
    for (const width of role === 3 ? [320, 390, 1440] : [320, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme); await f.page.locator(role === 3 ? '.manager-inline-reply' : '.reviews-editor h2').scrollIntoViewIfNeeded(); await capture(f, `${role === 3 ? 'manager' : 'admin'}-${language}-${width}-${theme}`)
    }
    if (role === 3) {
      await f.page.locator('.manager-inline-reply').getByRole('button', { name: f.tr('cancel'), exact: true }).click()
      await f.page.locator('[data-manager-review="40"] .manager-report-entry').click(); const reason = f.page.locator('.manager-report-form textarea')
      await reason.waitFor(); await f.page.waitForFunction(() => document.querySelector('.manager-report-form textarea') === document.activeElement)
      await reason.fill('Private report draft '.repeat(30))
      for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
        await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme); await capture(f, `report-${language}-${width}-${theme}`)
        check(await f.page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'Long translated report modal does not overflow')
      }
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
    check(await p.locator('[data-manager-review="40"]').count(), 0, 'A newly hidden review is not retained as current management content')
    await p.getByRole('button', { name: f.tr('confirm'), exact: true }).click(); await p.waitForFunction(() => !document.querySelector('.manager-report-entry')?.disabled); check(await p.locator('.manager-report-entry').first().isDisabled(), false, 'Explicit acknowledgement can exit a no-longer-visible conflict')
    await f.close()
  }
  for (const role of [0, 5, 2, 1, 4, 6]) {
    const f = await fixture({ role }); await f.page.locator('.review-entry').first().waitFor()
    check(await f.page.locator('.manager-review-actions,.manager-report-form').count(), 0, 'Non-manager roles do not mount staff controls')
    check(f.state.reviewCalls.some(r => r.path.includes('/management')), false, 'No private management read for non-manager profiles')
    await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/restaurants/2#restaurant-reviews' }); await f.page.getByText(f.tr('empty'), { exact: true }).waitFor()
    check(f.state.reviewCalls.some(r => r.path.includes('/management')), false); check(await f.page.locator('.manager-review-actions').count(), 0)
    await f.close()
  }
  {
    const f = await fixture({ role: 3, prepare: s => { s.managerReadStatus = 403 } }), p = f.page
    await p.getByRole('alert').filter({ hasText: f.tr('managementReadFailed') }).waitFor()
    check(await p.locator('.reviews-public-list .review-entry').count(), 20, 'Private denial does not hide the public review list')
    check(await p.locator('.manager-review-actions').count(), 0); check(writeCalls(f).length, 0)
    f.state.managerReadStatus = 0; await p.getByRole('alert').getByRole('button', { name: f.tr('retry'), exact: true }).click(); await p.locator('.manager-report-entry').first().waitFor()
    check(await p.locator('.reviews-public-list .review-entry').count(), 20); check(await p.locator('.manager-report-entry').count(), 20)
    await f.close()
  }
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-reply-entry').click(); const form = card.locator('.manager-inline-reply')
    await form.locator('textarea').waitFor(); check(await form.locator('textarea').evaluate(el => el === document.activeElement), true, 'Opening an inline response focuses the text field')
    await form.locator('textarea').fill('   '); check(await form.locator('button[type=submit]').isDisabled(), true)
    await form.locator('textarea').fill('Own restaurant response')
    check(await card.locator('.review-entry').count(), 1, 'The editor never duplicates the public review card')
    check(await p.locator('.reviews-management-layout').count(), 0)
    await form.scrollIntoViewIfNeeded(); await capture(f, 'inline-manager-response')
    const hold = f.hold((path, r) => path.endsWith('/management/39/reply') && r.method() === 'PUT')
    await form.locator('button[type=submit]').evaluate(button => { button.click(); button.click(); document.querySelector('[data-manager-review="38"] .manager-report-entry').click() }); await hold.started.promise
    check(writeCalls(f).length, 1); check(await p.getByRole('dialog').count(), 0, 'Synchronous submit lock prevents switching to another report')
    check(writeCalls(f)[0].body.expectedVersion, 0); hold.release.resolve(); await recorded(f)
    check(f.state.reviews[1].reply.body, 'Own restaurant response'); check(f.state.reviews[1].rating, 3.7); check(f.state.reviews[1].likeCount, 2)
    await card.locator('.manager-reply-entry').click(); await form.locator('textarea').fill('Edited response'); check(await card.locator('.reviews-operation-status').count(), 0, 'Opening another draft does not show a previous operation as its success'); await form.locator('button[type=submit]').click(); await card.locator('.review-restaurant-reply').getByText('Edited response', { exact: true }).waitFor(); await form.waitFor({ state: 'hidden' })
    check(f.state.reviews[1].replyVersion, 2)
    await card.locator('.reviews-own-menu summary').click(); await card.getByRole('button', { name: f.tr('deleteReply'), exact: true }).click()
    await form.getByRole('button', { name: f.tr('deleteYes'), exact: true }).click(); await card.locator('.manager-reply-entry').filter({ hasText: f.tr('reply') }).waitFor()
    check(f.state.reviews[1].reply, null); check(f.state.reviews[1].likeCount, 2); check(f.state.reviews[1].deleted, false)
    check((await p.locator('.reviews-summary').innerText()).includes('40'), true)
    await f.close()
  }
  for (const applied of [true, false]) {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-report-entry').click(); const dialog = p.getByRole('dialog'), form = dialog.locator('form')
    await form.locator('textarea').waitFor(); check(await form.locator('button[type=submit]').isDisabled(), true)
    const reason = 'PRIVATE PLATFORM REASON ' + String(applied)
    await form.locator('textarea').fill(reason); check(await dialog.locator('.review-entry').count(), 0, 'Report context does not duplicate a full review')
    await p.keyboard.press('Escape'); check(await p.locator('textarea').count(), 0); await card.getByRole('button', { name: f.tr('resumeReport'), exact: true }).click()
    check(await form.locator('textarea').inputValue(), reason)
    f.state[applied ? 'dropNext' : 'dropBeforeSave'] = true
    await form.locator('button[type=submit]').click(); await p.getByText(f.tr('unknown'), { exact: true }).waitFor(); const original = structuredClone(writeCalls(f)[0].body)
    await p.keyboard.press('Escape'); check(await card.getByText(f.tr('unknown'), { exact: true }).isVisible(), true); check((await card.innerText()).includes(reason), false)
    if (applied) await p.reload()
    await card.getByRole('button', { name: f.tr('resumeReport'), exact: true }).click(); check(await form.locator('textarea').inputValue(), reason); check(await form.locator('textarea').isDisabled(), true); check(await form.locator('button[type=submit]').isDisabled(), true, 'Unknown report offers reconciliation, not another submission')
    await p.setViewportSize({ width: 390, height: 844 }); await capture(f, 'report-unknown-' + applied)
    await form.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    if (!applied) { await p.getByText(f.tr('notRecorded'), { exact: true }).waitFor(); check(writeCalls(f).length, 1); await form.getByRole('button', { name: f.tr('retrySame'), exact: true }).click() }
    await p.getByText(f.tr('reportSaved'), { exact: true }).waitFor()
    check(writeCalls(f).length, applied ? 1 : 2); if (!applied) check(writeCalls(f)[1].body, original)
    check(f.state.reports.length, 1); check(f.state.reviews[1].restricted, false); check(await p.getByRole('dialog').count(), 0)
    check((await p.locator('main').innerText()).includes(reason), false, 'Private reason is not shown in the public card/readback')
    await f.close()
  }
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="40"]')
    await card.locator('.manager-reply-entry').click(); const form = card.locator('.manager-inline-reply'); await form.locator('textarea').fill('Conflict draft remains')
    f.state.failNext = 409; await form.locator('button[type=submit]').click(); await card.getByText(f.tr('changed'), { exact: true }).waitFor()
    f.state.reviews[0].replyVersion = 2; f.state.reviews[0].reply.body = 'Latest saved response'
    await card.getByRole('button', { name: f.tr('viewLatest'), exact: true }).click(); await card.getByText('Latest saved response', { exact: true }).waitFor()
    check(await form.locator('textarea').inputValue(), 'Conflict draft remains'); check(writeCalls(f).length, 1)
    await card.getByRole('button', { name: f.tr('useLatestVersion'), exact: true }).click(); check(writeCalls(f).length, 1, 'Accepting a version is not a write')
    await form.locator('button[type=submit]').click(); await recorded(f); check(writeCalls(f)[1].body.expectedVersion, 2); check(f.state.reviews[0].reply.body, 'Conflict draft remains')
    await f.close()
  }
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-report-entry').click(); await p.getByRole('dialog').locator('textarea').fill('Private abandoned reason')
    await p.keyboard.press('Escape'); const hold = f.hold((path, r) => path.endsWith('/reviews/management') && r.method() === 'GET')
    await p.evaluate(() => dispatchEvent(new Event('focus'))); await hold.started.promise
    await navigate(p, '/restaurants/2#restaurant-reviews'); await p.getByText(f.tr('empty'), { exact: true }).waitFor(); hold.release.resolve(); await p.waitForTimeout(80)
    check(await p.locator('.manager-review-actions,.manager-report-form').count(), 0); check((await p.locator('main').innerText()).includes('Private abandoned reason'), false); check(writeCalls(f).length, 0)
    await f.close()
  }
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-reply-entry').waitFor(); f.state.reviews[1].canReply = false
    await card.locator('.manager-reply-entry').click(); await card.getByText(f.tr('otherManagerReply'), { exact: true }).waitFor()
    check(await card.locator('.manager-inline-reply').count(), 0, 'Fresh canReply=false cannot keep a stale reply editor open')
    check(writeCalls(f).length, 0)
    await card.locator('.manager-report-entry').click(); const form = p.locator('.manager-report-form'); await form.locator('textarea').fill('Independent report permission')
    await form.locator('button[type=submit]').click(); await p.getByText(f.tr('reportSaved'), { exact: true }).waitFor()
    check(writeCalls(f).length, 1); check(writeCalls(f)[0].path.endsWith('/report'), true); check(f.state.reviews[1].restricted, false)
    await f.close()
  }
  {
    const f = await fixture({ role: 3 }), p = f.page, card = p.locator('[data-manager-review="39"]')
    await card.locator('.manager-report-entry').click(); await p.locator('.manager-report-form textarea').fill('PRIVATE HIDDEN TARGET REASON')
    f.state.dropNext = true; await p.locator('.manager-report-form button[type=submit]').click(); await p.getByText(f.tr('unknown'), { exact: true }).waitFor()
    await p.keyboard.press('Escape'); f.state.reviews[1].restricted = true; await p.evaluate(() => dispatchEvent(new Event('focus')))
    await p.getByText(f.tr('noLongerVisible'), { exact: true }).waitFor()
    check(await card.count(), 0); check(await p.getByRole('dialog').count(), 0); check((await p.locator('main').innerText()).includes('PRIVATE HIDDEN TARGET REASON'), false)
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click(); await recorded(f)
    check(writeCalls(f).length, 1, 'Hidden-target recovery only reads the known operation')
    await f.close()
  }
  const foreignReview = s => { s.reviews.push({ ...s.reviews[0], rid: 2, id: 50, visitId: 1050, comment: 'Review at another restaurant' }) }
  for (const role of [1, 2, 3, 4, 6]) {
    const f = await fixture({ role, route: '/restaurants/2#restaurant-reviews', prepare: foreignReview }), p = f.page
    const like = p.locator('.review-like'); await like.click(); await recorded(f)
    check(await like.getAttribute('aria-pressed'), 'true', 'Authenticated role can like another restaurant')
    check(writeCalls(f).map(r => [r.method, r.path, r.body.expectedVersion, r.body.liked]), [['PUT', '/api/v1/restaurants/2/reviews/50/like', 0, true]])
    check(f.state.reviewCalls.some(r => /\/(me|management)$/.test(r.path)), false, 'No customer or management reads needed for reactions')
    await like.click(); await p.locator('.review-like[aria-pressed=false]').waitFor()
    check(writeCalls(f)[1].body.expectedVersion, 1); check(writeCalls(f)[1].body.liked, false)
    check(f.state.reviews.at(-1).likeCount, 2)
    await f.close()
  }
  for (const prepare of [
    s => { s.affiliatedRestaurantIds = [1, 2] },
    s => { s.legacyReactionResponse = true },
    s => { s.reviews[0].owner = s.userId; s.reviews.at(-1).owner = s.userId },
  ]) {
    const f = await fixture({ role: 4, route: '/restaurants/2#restaurant-reviews', prepare: s => { foreignReview(s); prepare(s) } }), p = f.page
    await p.locator('.review-like-count').waitFor()
    await p.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/reviews/reactions?')))
    check(await p.locator('.review-like').count(), 0, 'Own affiliation, own review and missing canLike all fail closed')
    check(writeCalls(f).length, 0); await f.close()
  }
  for (const [role, outcome] of [[5, 'applied'], [4, 'not-recorded'], [6, 'affiliation-added']]) {
    const f = await fixture({ role, route: '/restaurants/2#restaurant-reviews', prepare: foreignReview }), p = f.page
    f.state[outcome === 'applied' ? 'dropNext' : 'dropBeforeSave'] = true
    await p.locator('.review-like').click(); await p.getByText(f.tr('unknown'), { exact: true }).waitFor()
    const original = writeCalls(f)[0].body
    await p.reload(); await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    if (outcome !== 'applied') {
      await p.getByText(f.tr('notRecorded'), { exact: true }).waitFor()
      if (outcome === 'affiliation-added') f.state.affiliatedRestaurantIds = [1, 2]
      await p.getByRole('button', { name: f.tr('retrySame'), exact: true }).click()
    }
    if (outcome === 'affiliation-added') {
      await p.getByText(f.tr('denied'), { exact: true }).waitFor()
      await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
      await p.waitForFunction(() => !Object.keys(sessionStorage).some(key => key.startsWith('ecafe.reviewIntent')))
      check(await p.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.reviewIntent')).length), 0, 'Fresh missing receipt and explicit revoked capability release only the rejected like')
      check(writeCalls(f).length, 1, 'Same-intent retry obtains fresh canLike before sending any mutation')
      check(f.state.reviews.at(-1).likeCount, 2)
    } else {
      await recorded(f); check(writeCalls(f).length, outcome === 'applied' ? 1 : 2)
      if (outcome === 'not-recorded') check(writeCalls(f)[1].body, original)
      check(await p.locator('.review-like').getAttribute('aria-pressed'), 'true')
    }
    check(f.state.reviewCalls.some(r => r.path.endsWith('/reactions/operations/' + original.requestId)), true, 'Tracked likes use the reaction-only lookup, including customers')
    await f.close()
  }
  {
    const f = await fixture({ role: 4, route: '/restaurants/2#restaurant-reviews', prepare: s => { foreignReview(s); s.reactionReadStatus = 403 } }), p = f.page
    await p.getByRole('alert').filter({ hasText: f.tr('reactionsFailed') }).waitFor()
    check(await p.locator('.review-like').count(), 0); check(await p.locator('.review-like-count').innerText(), '2')
    f.state.reactionReadStatus = 0
    await p.getByRole('alert').getByRole('button', { name: f.tr('retry'), exact: true }).click(); await p.locator('.review-like').waitFor()
    const hold = f.hold(path => path.endsWith('/2/reviews/reactions'))
    await p.evaluate(() => dispatchEvent(new Event('focus'))); await hold.started.promise
    check(await p.locator('.review-like').count(), 0, 'Old capability cannot stay active during revalidation')
    f.state.affiliatedRestaurantIds = [1, 2]
    await navigate(p, '/restaurants/1#restaurant-reviews'); await p.locator('.review-like-count').first().waitFor()
    await navigate(p, '/restaurants/2#restaurant-reviews'); await p.locator('.review-entry').filter({ hasText: 'Review at another restaurant' }).locator('.review-like-count').waitFor()
    await p.waitForFunction(() => performance.getEntriesByType('resource').filter(entry => entry.name.includes('/2/reviews/reactions?')).length >= 3)
    hold.release.resolve()
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    check(await p.locator('.review-like').count(), 0, 'A late pre-affiliation result cannot re-enable the heart after ABA navigation')
    check(writeCalls(f).length, 0); await f.close()
  }
  const storedLikes = p => p.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith('ecafe.reviewIntent')).map(([key, raw]) => ({ key, intent: JSON.parse(raw) })))
  for (const reload of [false, true]) {
    const f = await fixture(), p = f.page
    await p.locator('.review-like').first().waitFor()
    f.state.affiliatedRestaurantIds = [1]
    await p.locator('.review-like').first().click(); await p.getByText(f.tr('denied'), { exact: true }).waitFor()
    const [original] = await storedLikes(p)
    check(original.intent.requestId, writeCalls(f)[0].body.requestId)
    check(await p.getByRole('button', { name: f.tr('write'), exact: true }).isDisabled(), true, 'Denial alone does not discard an uncertain operation')
    if (reload) await p.reload()
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    await p.waitForFunction(() => !Object.keys(sessionStorage).some(key => key.startsWith('ecafe.reviewIntent')))
    await p.getByRole('button', { name: f.tr('write'), exact: true }).click()
    await chooseRating(p, 4.2); await p.locator('.review-composer textarea').fill('Permitted review after a rejected like')
    check(await p.getByRole('dialog').getByText(f.tr('denied'), { exact: true }).count(), 0, 'A resolved reaction denial is not carried into the permitted review form')
    check(await p.locator('.review-composer button[type=submit]').isDisabled(), false)
    check(writeCalls(f).length, 1, 'Result reconciliation never writes or generates a replacement operation')
    check(f.state.receipts.size, 0); check(f.state.reactions.size, 0)
    if (!reload) { await capture(f, 'p2-rejected-like-review-enabled'); await p.locator('.review-composer button[type=submit]').click(); await recorded(f); check(writeCalls(f).at(-1).body.rating, 4.2) }
    await f.close()
  }
  for (const failure of ['legacy', 'lookup403', 'capability403', 'refresh403', 'refresh401', 'applied-refresh403', 'applied-unknown-refresh403']) {
    const f = await fixture(), p = f.page
    await p.locator('.review-like').first().waitFor()
    if (failure === 'applied-unknown-refresh403') f.state.dropNext = true
    else if (failure === 'applied-refresh403') f.state.reactionReadStatus = 403
    else f.state.affiliatedRestaurantIds = [1]
    await p.locator('.review-like').first().click(); await p.getByText(f.tr(failure === 'applied-unknown-refresh403' ? 'unknown' : 'denied'), { exact: true }).waitFor()
    const original = await storedLikes(p)
    if (failure === 'legacy') f.state.legacyReactionResponse = true
    if (failure === 'lookup403') f.state.receiptReadStatus = 403
    if (failure === 'capability403') f.state.reactionReadStatus = 403
    if (failure === 'applied-unknown-refresh403') f.state.reactionReadStatus = 403
    if (failure.startsWith('refresh')) f.state.customerReadStatus = failure === 'refresh401' ? 401 : 403
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).waitFor({ state: 'visible' })
    check(await storedLikes(p), original, failure + ' cannot erase the exact pending UUID/body')
    check(await p.getByRole('button', { name: f.tr('write'), exact: true }).evaluateAll(buttons => buttons.some(button => !button.disabled)), false, 'Failed proof cannot enable the customer composer')
    check(writeCalls(f).length, 1, 'No automatic retry write after failed proof')
    check(f.state.receipts.size, failure.startsWith('applied') ? 1 : 0)
    Object.assign(f.state, { legacyReactionResponse: false, receiptReadStatus: 0, reactionReadStatus: 0, customerReadStatus: 0 })
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click()
    await p.waitForFunction(() => !Object.keys(sessionStorage).some(key => key.startsWith('ecafe.reviewIntent')))
    if (failure.startsWith('applied')) await recorded(f)
    check(writeCalls(f).length, 1, 'The original operation is reconciled, not recreated')
    await f.close()
  }
  for (const change of ['new-intent', 'restaurant-ABA', 'account-ABA', 'profile-ABA']) {
    const f = await fixture({ prepare: foreignReview }), p = f.page
    await p.locator('.review-like').first().waitFor(); f.state.affiliatedRestaurantIds = [1]
    await p.locator('.review-like').first().click(); await p.getByText(f.tr('denied'), { exact: true }).waitFor()
    const [original] = await storedLikes(p), hold = f.hold(path => path.includes('/reactions/operations/'))
    await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).click(); await hold.started.promise
    let expected = original.intent
    if (change === 'new-intent') {
      expected = { ...expected, requestId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }
      await p.evaluate(({ key, intent }) => sessionStorage.setItem(key, JSON.stringify(intent)), { key: original.key, intent: expected })
    } else {
      await navigate(p, '/restaurants/2#restaurant-reviews'); await p.locator('.review-like').first().waitFor()
      if (change === 'account-ABA') { f.state.userId = '99'; await p.evaluate(() => localStorage.removeItem('ecafe.browserSession')); await p.reload(); await p.locator('.review-like').first().waitFor(); f.state.userId = '42'; await p.evaluate(() => localStorage.removeItem('ecafe.browserSession')) }
      if (change === 'profile-ABA') { f.state.role = 4; await p.reload(); await p.locator('.review-like').first().waitFor(); f.state.role = 5 }
      await navigate(p, '/restaurants/1#restaurant-reviews')
      if (change !== 'restaurant-ABA') await p.reload()
      await p.getByRole('button', { name: f.tr('checkResult'), exact: true }).waitFor()
    }
    hold.release.resolve()
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    check((await storedLikes(p)).find(row => row.key === original.key)?.intent, expected, 'Late proof cannot clear another intent or remounted scope: ' + change)
    check(writeCalls(f).length, 1)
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
