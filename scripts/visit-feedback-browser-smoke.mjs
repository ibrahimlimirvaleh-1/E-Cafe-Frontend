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
    if (state.legacyPublishDictionary && pathname === '/api/v1/localization/dictionaries/az') {
      return route.fulfill({ json: { language: 'az', version: 'legacy-visit-review', fallbackLanguage: 'az',
        messages: { 'ui.visitReviews.publish': 'Rəyi yayımla' } } })
    }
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
  const dialog = modal(p)
  if (stars !== null) await dialog.locator('.visit-review-star-options label').nth(stars - 1).click()
  if (text !== null) {
    const comment = dialog.locator('textarea')
    if (!await comment.isVisible()) await dialog.locator('.visit-review-comment-trigger').click()
    await comment.fill(text)
  }
}
async function composerLayout(p, width, height) {
  await p.setViewportSize({ width, height })
  const dialog = modal(p)
  await dialog.getByRole('button', { name: t('common.close'), exact: true }).waitFor()
  check(await dialog.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    const submit = element.querySelector('button[type=submit]').getBoundingClientRect()
    const close = element.querySelector('.review-dialog-close').getBoundingClientRect()
    const mobile = innerWidth <= 670
    if (bounds.left < 0 || bounds.top < 0 || bounds.right > innerWidth + 1 || bounds.bottom > innerHeight + 1 ||
      close.width < 44 || close.height < 44 || submit.height < 44 || submit.bottom > bounds.bottom) return false
    return mobile ? Math.abs(bounds.width - innerWidth) <= 1 && Math.abs(bounds.bottom - innerHeight) <= 1
      : Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2) <= 1
  }), true, 'Composer and touch targets fit the mobile bottom sheet or centered desktop dialog')
}
const submit = p => modal(p).locator('button[type=submit]').click()

function buttonPaint(button) {
  return button.evaluate(async element => {
    getComputedStyle(element).backgroundColor
    await Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => {})))
    const { backgroundColor, color, boxShadow } = getComputedStyle(element)
    return { backgroundColor, color, boxShadow }
  })
}

function contrast(first, second) {
  const luminance = css => css.match(/[\d.]+/g).slice(0, 3).map(channel => Number(channel) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
  const channels = [luminance(first), luminance(second)]
  return (Math.max(...channels) + 0.05) / (Math.min(...channels) + 0.05)
}

try {
  for (const width of [320, 390]) {
    const f = await fixture(5, '/orders?sessionId=300', width, state => { state.legacyPublishDictionary = true }), p = f.page
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('ecafe.dictionary.az') || '{}').version === 'legacy-visit-review')
    for (const theme of ['light', 'dark']) for (const [kind, name, key] of [
      ['food', 'Nar souslu toyuq', 'visitReviews.rateFood'],
      ['service', t('visitReviews.serviceTarget'), 'visitReviews.rateService'],
    ]) {
      await p.evaluate(value => { document.documentElement.dataset.theme = value }, theme)
      const trigger = panelCard(p, name).getByRole('button', { name: new RegExp(t(key)) })
      await trigger.press('Enter')
      const dialog = modal(p)
      const publish = dialog.locator('button[type=submit]')
      const firstStar = dialog.getByRole('radio').first()
      await composerLayout(p, width, width === 320 ? 760 : 844)
      await checkFocus(firstStar, 'A new review still starts at the first star')
      check(await publish.isDisabled(), true)
      check(await publish.textContent(), 'Rəyi göndər', 'The old runtime publish key cannot override the new label')
      const idle = await buttonPaint(publish)
      check(idle.boxShadow, 'none', `${kind} ${theme} ${width}: the unrated action has no primary elevation`)
      check(contrast(idle.backgroundColor, idle.color) >= 4.5, true, 'The passive button label remains readable')
      if (theme === 'light') await shot(p, `unrated-${kind}-${width}`)
      await firstStar.press('Space')
      await p.mouse.move(0, 0)
      check(await publish.isEnabled(), true)
      check(await publish.textContent(), 'Rəyi göndər', 'The active action retains the new label')
      const active = await buttonPaint(publish)
      check(idle.backgroundColor !== active.backgroundColor && idle.color !== active.color, true, 'Choosing a star restores the primary action style')
      if (theme === 'light') await shot(p, `selected-${kind}-${width}`)
      await p.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      await checkFocus(trigger, 'Escape returns focus without submitting a review')
    }
    check(f.state.writes, [], 'Passive and active appearance checks never submit a review')
    await f.close()
  }
  for (const failLaterPage of [false, true]) {
    const f = await fixture(5, '/orders?sessionId=300', 390, state => {
      state.extraServedFoods = Array.from({ length: 19 }, (_, index) => ({ id: 40 + index, name: 'Təqdim olunan yemək ' + index }))
    }), p = f.page
    const food = panelCard(p, 'Nar souslu toyuq')
    const reads = () => f.state.reads.filter(row => row.path.endsWith('/visits/300/visit-reviews')).map(row => row.query)
    await action(visitPanel(p), 'restaurantReviews.more').waitFor()
    check(await food.count(), 0, 'The chosen product starts on page two')
    check(reads(), [''], 'Only the first page is read on entry')
    await action(visitPanel(p), 'restaurantReviews.more').click()
    await compose(p, food, 'visitReviews.rateFood', 4, 'İkinci səhifədəki rəy')
    const before = reads().length
    if (failLaterPage) f.state.failFoodCursorOnce = 12
    await submit(p)
    if (failLaterPage) {
      await action(modal(p), 'restaurantReviews.checkResult').waitFor()
      check(await modal(p).locator('textarea').inputValue(), 'İkinci səhifədəki rəy')
      await action(modal(p), 'restaurantReviews.checkResult').click()
    }
    await modal(p).waitFor({ state: 'hidden' })
    check(await food.count(), 1, 'The food card remains on the refreshed second page')
    check(await food.getByText('İkinci səhifədəki rəy', { exact: true }).count(), 1)
    await checkFocus(food.getByRole('button', { name: new RegExp(t('restaurantReviews.edit')) }), 'Successful submission restores focus to the second-page card')
    check(reads().slice(before), failLaterPage ? ['', '?beforeItemId=12', '', '?beforeItemId=12'] : ['', '?beforeItemId=12'])
    check(f.state.writes.length, 1, 'Receipt lookup and reloading pages never repeat the write')
    await f.close()
  }
  {
    const f = await fixture(5, '/orders?sessionId=300', 390), p = f.page
    const food = panelCard(p, 'Nar souslu toyuq'), service = panelCard(p, t('visitReviews.serviceTarget'))
    await service.waitFor()
    check(await visitPanel(p).getByText('Təqdim edilməyən yemək').count(), 0)
    check(await visitPanel(p).locator('.visit-review-target--food').count(), 2)
    const foodDraft = 'Yemək isti və dadlı idi.'
    const foodTrigger = food.getByRole('button', { name: new RegExp(t('visitReviews.rateFood')) })
    const foodEdit = food.getByRole('button', { name: new RegExp(t('restaurantReviews.edit')) })
    await p.setViewportSize({ width: 320, height: 760 })
    await foodTrigger.press('Enter')
    await checkFocus(modal(p).getByRole('radio').first(), 'A new food review starts at the first star')
    check(await modal(p).locator('button[type=submit]').isDisabled(), true, 'A new review without a score cannot be submitted')
    await p.keyboard.press('Escape')
    await modal(p).waitFor({ state: 'hidden' })
    await checkFocus(foodTrigger, 'Escape restores focus to the initiating food card')
    await compose(p, food, 'visitReviews.rateFood', 5)
    const editor = modal(p)
    check(await editor.getByRole('heading', { name: 'Nar souslu toyuq', exact: true }).count(), 1, 'The form identifies the selected product')
    check(await editor.locator('.visit-review-composer-kind').textContent(), t('visitReviews.foodKind'))
    check(await editor.getByText('Sahil Mətbəxi', { exact: true }).count(), 1)
    check(await editor.locator('textarea').isVisible(), false, 'The new review starts with the rating and an optional comment control')
    await composerLayout(p, 320, 760)
    await shot(p, 'new-food-320')
    await composerLayout(p, 390, 844)
    await shot(p, 'new-food-390')
    await editor.locator('.visit-review-comment-trigger').click()
    await editor.locator('textarea').fill(foodDraft)
    await modal(p).getByText(t('visitReviews.yourRating'), { exact: true }).waitFor()
    check(await modal(p).getByText(t('restaurantReviews.yourRating'), { exact: true }).count(), 0)
    await shot(p, 'customer-food-390')
    f.state.rejectNext = true
    await submit(p)
    await modal(p).getByText(t('restaurantReviews.invalid'), { exact: true }).waitFor()
    check(await modal(p).locator('textarea').inputValue(), foodDraft)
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
    await food.getByText(foodDraft).waitFor()
    await checkFocus(foodEdit, 'An applied review restores focus to the replacement action on the same card')
    await compose(p, food, 'restaurantReviews.edit', null)
    check(await modal(p).locator('button[type=submit]').textContent(), t('restaurantReviews.save'), 'An existing review keeps its edit action label')
    await checkFocus(modal(p).getByRole('radio').nth(4), 'Opening an edit focuses the stored whole-star rating')
    check(await modal(p).locator('.reviews-operation-status').count(), 0, 'A new edit does not show the previous operation receipt')
    check(await modal(p).locator('textarea').isVisible(), true, 'Editing a saved comment opens it immediately')
    check(await modal(p).locator('textarea').inputValue(), foodDraft)
    await modal(p).locator('.visit-review-star-options label').nth(3).click()
    await shot(p, 'edit-food-390')
    await composerLayout(p, 320, 760)
    await shot(p, 'edit-food-320')
    await modal(p).locator('textarea').fill('Edited food review')
    await submit(p); await food.getByText('Edited food review').waitFor()
    check(f.state.writes.at(-1).method, 'PUT')
    const serviceTrigger = service.getByRole('button', { name: new RegExp(t('visitReviews.rateService')) })
    await serviceTrigger.press('Enter')
    await action(modal(p), 'common.close').press('Enter')
    await modal(p).waitFor({ state: 'hidden' })
    await checkFocus(serviceTrigger, 'The service close button restores focus to the service card')
    await compose(p, service, 'visitReviews.rateService', 4)
    check(await modal(p).getByRole('heading', { name: t('visitReviews.serviceTarget'), exact: true }).count(), 1)
    check(await modal(p).locator('.visit-review-composer-kind').textContent(), t('visitReviews.serviceKind'))
    await composerLayout(p, 320, 760)
    await shot(p, 'new-service-320')
    await composerLayout(p, 390, 844)
    await p.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
    await shot(p, 'new-service-390-dark')
    await p.evaluate(() => { document.documentElement.dataset.theme = 'light' })
    await composerLayout(p, 1440, 900)
    await shot(p, 'new-service-desktop')
    await composerLayout(p, 390, 844)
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
    const serviceEdit = service.getByRole('button', { name: new RegExp(t('restaurantReviews.edit')) })
    await checkFocus(serviceEdit, 'The recovered service review focuses its refreshed card')
    f.state.rows.find(row => row.visitId === 300 && row.itemId === null).rating = 4.27
    await p.reload()
    await compose(p, service, 'restaurantReviews.edit', null)
    check(await modal(p).getByRole('radio', { checked: true }).count(), 0)
    const localizedRating = await p.evaluate(() => new Intl.NumberFormat('az-AZ').format(4.27))
    check(await modal(p).locator('output').textContent(), localizedRating + ' / 5')
    await composerLayout(p, 390, 844)
    await composerLayout(p, 320, 760)
    await submit(p)
    await modal(p).waitFor({ state: 'hidden' })
    check(f.state.writes.at(-1).body.rating, 4.27, 'Editing without a new selection sends the exact historical decimal')
    const item = f.state.rows.find(r => r.visitId === 300 && r.itemId === 11)
    f.state.restrictedTargets.add(11); item.restricted = true
    await p.reload()
    await food.getByText(t('visitReviews.awaitingModeration')).waitFor()
    await food.getByRole('button', { name: new RegExp(t('restaurantReviews.delete')) }).click()
    check(await modal(p).locator('.visit-review-composer-identity').count(), 0, 'Deletion keeps the existing dialog')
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
