import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { visitFixtureState, visitFixtureResponse } from './visit-feedback-fixtures.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59988', dist = path.resolve(process.env.VISIT_DIST || 'dist')
const output = path.resolve(process.env.VISIT_BROWSER_SHOTS || 'dist/visit-feedback-browser')
const az = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/az.json', 'utf8'))
const t = key => az['ui.' + key]
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' }
fs.mkdirSync(output, { recursive: true })
let checks = 0
const check = (actual, expected, reason) => { assert.deepEqual(actual, expected, reason); checks++ }
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
async function fixture(role, url, width = 1440, prepare = () => {}) {
  const state = visitFixtureState(role), errors = []
  prepare(state)
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 600, reducedMotion: 'reduce' })
  await context.addInitScript(() => localStorage.setItem('ecafe.language', 'az'))
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), pathname = url.pathname
    if (url.origin !== origin) return route.abort()
    if (pathname.endsWith('/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'qa', connectionToken: 'qa', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    if (pathname.startsWith('/api/')) {
      const result = visitFixtureResponse(state, url, req.method(), req.postData() ? req.postDataJSON() : null, req.headers())
      if (result.drop) return route.abort().catch(() => {})
      return route.fulfill({ status: result.status, contentType: 'application/json',
        body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code } : result.data) }).catch(() => {})
    }
    const file = path.resolve(dist, pathname === '/fixture-restaurant.png' ? 'ecafe-icon.png' : path.extname(pathname) ? pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: mime[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + url)
  return { state, page, close: async () => { await context.close(); check(errors, [], 'No uncaught browser errors') } }
}
function action(surface, key) { return surface.getByRole('button', { name: t(key), exact: true }) }
async function shot(page, name) {
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  await page.screenshot({ path: path.join(output, name + '.png') })
}
const modal = p => p.locator('.review-dialog[open]')
const workspaceHeading = p => p.locator('.visit-review-workspace h1')
async function checkFocus(target, reason) {
  await target.and(target.page().locator(':focus')).waitFor({ timeout: 2000 }).catch(() => {})
  const focus = await target.evaluate(element => ({ matches: element === document.activeElement, tag: document.activeElement?.tagName }))
  assert.equal(focus.matches, true, `${reason}; focus was ${focus.tag}`)
  checks++
}
const visitPanel = p => p.locator('.visit-review-panel')
const panelCard = (p, name) => visitPanel(p).locator('.visit-review-target').filter({ has: p.getByRole('heading', { name }) })
async function compose(p, card, key, stars, text = null) {
  await card.getByRole('button', { name: new RegExp(t(key)) }).click()
  await modal(p).locator('.visit-review-star-options label').nth(stars - 1).click()
  if (text !== null) await modal(p).locator('textarea').fill(text)
}
const submit = p => modal(p).locator('button[type=submit]').click()

try {
  {
    const f = await fixture(5, '/orders?sessionId=300', 390), p = f.page
    const food = panelCard(p, 'Nar souslu toyuq'), service = panelCard(p, t('visitReviews.serviceTarget'))
    await service.waitFor()
    check(await visitPanel(p).getByText('Təqdim edilməyən yemək').count(), 0)
    check(await visitPanel(p).locator('.visit-review-target--food').count(), 2)
    await compose(p, food, 'visitReviews.rateFood', 5, 'Keep this food draft')
    await modal(p).getByText(t('visitReviews.yourRating'), { exact: true }).waitFor()
    check(await modal(p).getByText(t('restaurantReviews.yourRating'), { exact: true }).count(), 0)
    await shot(p, 'customer-food-390')
    f.state.rejectNext = true
    await submit(p)
    await modal(p).getByText(t('restaurantReviews.invalid'), { exact: true }).waitFor()
    check(await modal(p).locator('textarea').inputValue(), 'Keep this food draft')
    f.state.dropNext = true
    await submit(p)
    await action(modal(p), 'restaurantReviews.checkResult').waitFor()
    const sent = f.state.writes.at(-1)
    check({ path: sent.path, item: sent.body.itemId, rating: sent.body.rating },
      { path: '/api/v1/restaurants/1/visits/300/visit-reviews', item: 11, rating: 5 })
    await action(modal(p), 'restaurantReviews.checkResult').click()
    await modal(p).waitFor({ state: 'hidden' })
    check(f.state.writes.length, 2, 'The lost success does not dispatch an extra POST')
    check(f.state.reads.some(row => row.path.endsWith('/operations/' + sent.body.requestId)), true)
    await food.getByText('Keep this food draft').waitFor()
    await compose(p, food, 'restaurantReviews.edit', 4, 'Edited food review')
    await submit(p); await food.getByText('Edited food review').waitFor()
    check(f.state.writes.at(-1).method, 'PUT')
    await compose(p, service, 'visitReviews.rateService', 4)
    f.state.dropUnapplied = true
    await submit(p)
    await action(modal(p), 'restaurantReviews.checkResult').waitFor()
    const unapplied = f.state.writes.at(-1)
    await action(modal(p), 'restaurantReviews.checkResult').click()
    await action(modal(p), 'restaurantReviews.retrySame').click()
    await modal(p).waitFor({ state: 'hidden' })
    check(f.state.writes.at(-1), unapplied, 'A confirmed missing operation reuses its exact UUID and body')
    check(f.state.rows.filter(row => row.visitId === 300 && row.itemId === null).length, 1)
    check(f.state.writes.at(-1).body.itemId, null)
    check(f.state.writes.at(-1).body.comment, null)
    const item = f.state.rows.find(r => r.visitId === 300 && r.itemId === 11)
    f.state.restrictedTargets.add(11); item.restricted = true
    await p.reload()
    await food.getByText(t('visitReviews.awaitingModeration')).waitFor()
    await food.getByRole('button', { name: new RegExp(t('restaurantReviews.delete')) }).click()
    await modal(p).getByRole('button', { name: t('restaurantReviews.delete'), exact: true }).click()
    await modal(p).waitFor({ state: 'hidden' })
    await compose(p, food, 'visitReviews.rateFood', 3, 'Still awaiting review')
    await submit(p); await food.getByText('Still awaiting review').waitFor()
    check(await food.getByText(t('visitReviews.awaitingModeration')).count(), 1)
    await f.close()
  }
  {
    const f = await fixture(5, '/restaurants/1', 320), p = f.page
    await action(p, 'visitReviews.service').click()
    await p.getByText('Service only').waitFor()
    check(await p.getByText('Chicken only').count(), 0)
    check(f.state.reads.some(row => row.path.includes('/items/')), false, 'Opening service reviews does not fetch food reviews')
    await shot(p, 'public-service-320')
    await p.locator('.restaurant-profile-navigation button').nth(1).click()
    await p.getByRole('button', { name: t('visitReviews.itemReviews').replace('{{item}}', 'Nar souslu toyuq') }).click()
    await modal(p).getByText('Chicken only').waitFor()
    check(await modal(p).getByText('Risotto only').count(), 0)
    await shot(p, 'public-food-320')
    const heart = modal(p).locator('.review-like')
    await heart.click()
    await heart.and(p.locator('[aria-pressed=true]')).waitFor()
    await heart.click()
    await heart.and(p.locator('[aria-pressed=false]')).waitFor()
    check(f.state.writes.filter(r => r.path.endsWith('/32/like')).length, 2)
    check(f.state.writes.map(r => r.body.liked), [true, false])
    await f.close()
  }
  {
    const f = await fixture(3, '/admin/restaurants/1/visit-reviews'), p = f.page
    await p.getByText('Service only').waitFor()
    await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.replyTitle').click()
    await modal(p).locator('textarea').fill('Restaurant reply')
    await submit(p)
    await p.locator('.review-restaurant-reply').getByText('Restaurant reply', { exact: true }).waitFor()
    await modal(p).waitFor({ state: 'hidden' })
    check(await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.replyTitle').count(), 0)
    const report = action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.reportAction')
    await report.press('Enter')
    await modal(p).waitFor()
    await p.keyboard.press('Escape')
    await modal(p).waitFor({ state: 'hidden' })
    await checkFocus(report, 'Cancelling a report returns focus to its original trigger')
    check(f.state.writes.length, 1, 'Escape does not submit a report')
    await report.press('Enter')
    await modal(p).locator('textarea').fill('Private report reason')
    f.state.dropNext = true
    await submit(p)
    await action(modal(p), 'restaurantReviews.checkResult').press('Enter')
    await modal(p).waitFor({ state: 'hidden' })
    await checkFocus(workspaceHeading(p), 'A recovered report restores focus after the review card is replaced')
    await p.keyboard.press('Tab')
    await checkFocus(action(p.locator('.visit-review-workspace'), 'visitReviews.service'), 'Tab continues inside the review workspace')
    check(await p.getByText('Service only').count(), 1, 'A report does not hide the review')
    check(f.state.writes.map(r => r.path.split('/').at(-1)), ['reply', 'report'])
    check(await p.locator('.visit-review-history').count(), 0, 'Managers cannot read platform history')
    await shot(p, 'manager-service-desktop')
    await f.close()
  }
  {
    const f = await fixture(3, '/admin/restaurants/1/visit-reviews', 1440, state => {
      const row = state.rows.find(row => row.id === 31)
      state.rows.push(...Array.from({ length: 20 }, (_, index) => ({ ...row, id: 150 + index, targetId: 5150 + index, comment: `Newer review ${index}` })))
    }), p = f.page
    const feed = p.locator('.visit-review-staff-feed')
    await action(feed, 'restaurantReviews.more').press('Enter')
    const original = feed.locator('.review-entry').filter({ hasText: 'Service only' })
    await action(original, 'restaurantReviews.reportAction').press('Enter')
    await modal(p).locator('textarea').fill('Report from the next page')
    await submit(p)
    await modal(p).waitFor({ state: 'hidden' })
    check(await original.count(), 0, 'The original trigger is no longer on the refreshed first page')
    await checkFocus(workspaceHeading(p), 'Reporting from the next page restores focus without needing the original card')
    check(f.state.writes.map(row => row.path.split('/').at(-2)), ['31'])
    await f.close()
  }
  {
    const f = await fixture(1, '/admin/visit-reviews', 1440, state => {
      state.reports.push({ id: 1, targetId: 5031, reviewId: 31, reportedByUserId: 5, reason: 'Private admin information', createdAt: '2026-12-17T10:00:00Z' })
    }), p = f.page
    await p.getByText('Service only').waitFor()
    await p.locator('.visit-review-reports:not(.visit-review-history) summary').click()
    await p.getByText('Private admin information').waitFor()
    await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.hide').click()
    await modal(p).locator('textarea').fill('Policy reason')
    await submit(p)
    await modal(p).waitFor({ state: 'hidden' })
    await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.restore').waitFor()
    await checkFocus(workspaceHeading(p), 'Hiding a review restores focus after refreshing the moderation list')
    check(f.state.writes.at(-1).body.restricted, true)
    await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.restore').click()
    await modal(p).locator('textarea').fill('Reviewed by platform')
    await submit(p)
    await modal(p).waitFor({ state: 'hidden' })
    await action(p.locator('.visit-review-staff-feed'), 'restaurantReviews.hide').waitFor()
    await checkFocus(workspaceHeading(p), 'Restoring a review also keeps keyboard focus in moderation')
    check(f.state.writes.at(-1).body.restricted, false)
    check(f.state.reads.some(row => row.path.endsWith('/history')), false)
    await p.locator('.visit-review-history summary').click()
    await p.locator('.visit-review-history').getByText('Policy reason', { exact: true }).waitFor()
    await p.locator('.visit-review-history').getByText('Reviewed by platform', { exact: true }).waitFor()
    check(f.state.reads.some(row => row.path.endsWith('/1/5031/history')), true)
    await shot(p, 'admin-history-desktop')
    await f.close()
  }
  {
    const f = await fixture(0, '/restaurants/1', 390, state => {
      state.rows.find(row => row.id === 32).restricted = true
    }), p = f.page
    await action(p, 'visitReviews.service').click()
    await p.getByText('Service only').waitFor()
    check(await p.locator('.visit-review-feed .review-like').count(), 0)
    await p.locator('.restaurant-profile-navigation button').nth(1).click()
    await p.getByRole('button', { name: t('visitReviews.itemReviews').replace('{{item}}', 'Nar souslu toyuq') }).click()
    await modal(p).getByText(t('restaurantReviews.noRatings'), { exact: true }).waitFor()
    check(await modal(p).getByText('Chicken only').count(), 0)
    check(f.state.reads.every(row => row.path.startsWith('/api/v1/public/')), true)
    check(f.state.writes, [])
    await f.close()
  }
  {
    const f = await fixture(5, '/orders?sessionId=300', 390, state => { state.lockedVisit = true }), p = f.page
    await p.locator('.customer-order-workspace-heading').waitFor()
    check(await visitPanel(p).count(), 0, 'An open account does not show review actions')
    check(f.state.reads, [])
    await p.goto(origin + '/admin/visit-reviews')
    await p.getByText(t('restaurantReviews.denied'), { exact: true }).waitFor()
    check(f.state.reads, [], 'Customer cannot fetch moderation data')
    await f.close()
  }
  console.log(`PASS ${checks} built-app visit review checks; synthetic HTTP/WS only`)
} finally { await browser.close() }
