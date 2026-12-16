import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { discoveryFixtureState, discoveryResponse } from './campaign-discovery-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59989', dist = path.resolve('dist'), output = path.resolve(process.env.CAMPAIGN_DISCOVERY_OUTPUT || 'dist/campaign-discovery')
fs.mkdirSync(output, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(lang => [lang, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`))]))
let checks = 0, screenshots = 0
const check = (a, b, message) => { assert.deepEqual(a, b, message); checks++ }
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
async function fixture({ route = '/', role = 5, language = 'az' } = {}) {
  const state = discoveryFixtureState(); state.role = role
  const errors = [], requests = [], holds = []
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(lang => localStorage.setItem('ecafe.language', lang), language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname
    requests.push({ url: request.url(), method: request.method() })
    if (url.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      const result = discoveryResponse(state, url, request.method(), request.postData() ? request.postDataJSON() : null, request.headers())
      const hold = holds.find(h => !h.used && h.match(p, request))
      if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      if (state.dropPreference && p.endsWith('/campaign-email-preference') && request.method() === 'PUT') { state.dropPreference = false; return route.abort() }
      return route.fulfill(result.image ? { contentType: 'image/png', body: fs.readFileSync(path.join(dist, 'ecafe-icon.png')) } : { status: result.status, contentType: 'application/json', body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic local response' } : { data: result.data }) }).catch(() => {})
    }
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + route)
  return { page, context, state, requests, holds, text: key => catalogs[language]['ui.campaignDiscovery.' + key], tr: key => catalogs[language]['ui.restaurantCampaigns.' + key], hold(match) { const h = { match, started: deferred(), release: deferred(), used: false }; holds.push(h); return h }, async close() { for (const h of holds) h.release.resolve(); await context.close(); check(errors, [], 'No uncaught browser errors') } }
}
async function language(page, lang) { await page.locator('.language-switcher-trigger').click(); await page.locator(`.language-switcher-option[lang="${lang}"]`).click() }
async function navigate(page, to) { await page.evaluate(to => { history.pushState({ ...history.state, key: crypto.randomUUID() }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) }, to) }
async function capture(f, name) {
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  check((await f.page.locator('main').innerText()).includes('ui.campaignDiscovery.'), false, 'All feature strings localized')
  await f.page.screenshot({ path: path.join(output, name + '.png') }); screenshots++
}
try {
  const f = await fixture()
  await f.page.locator('.restaurant-card').first().waitFor()
  check(await f.page.locator('.campaign-discovery-badge').count(), 1)
  check(f.state.calls.filter(c => /\/campaigns$/.test(c.path)).length, 0, 'Catalog does not issue per-card campaign reads')
  const sizes = await f.page.locator('.restaurant-card').evaluateAll(rows => rows.map(r => Math.round(r.getBoundingClientRect().height)))
  check(new Set(sizes).size, 1, 'Campaign badge preserves equal card slots')
  for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
    await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
    await f.page.locator('.restaurant-card').first().scrollIntoViewIfNeeded()
    await capture(f, `catalog-az-${width}-${theme}`)
  }
  await f.page.goto(origin + '/restaurants/1')
  await f.page.locator('.campaign-profile-teaser').waitFor()
  check(await f.page.locator('.campaign-profile-teaser').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), true, 'Teaser visible in first viewport')
  check(await f.page.locator('.campaign-profile-teaser a').getAttribute('href'), '/restaurants/1#campaign-40')
  await f.page.locator('.campaign-profile-teaser a').click()
  await f.page.waitForFunction(() => document.activeElement?.id === 'campaign-40')
  check(await f.page.locator('#campaign-40').count(), 1)
  await navigate(f.page, '/restaurants/1#campaign-1')
  await f.page.waitForFunction(() => document.activeElement?.id === 'campaign-1')
  check(f.state.calls.filter(c => c.path === '/api/v1/public/restaurants/1/campaigns' && c.query === '?beforeId=2').length, 1, 'Exact old target uses one bounded existing keyset read')
  check(await f.page.locator('#campaign-1').count(), 1)
  await capture(f, 'target-outside-first-page')
  f.state.records.find(r => r.id === 1).isPublished = false
  await f.page.reload(); await f.page.getByText(f.text('unavailable'), { exact: true }).waitFor()
  check(await f.page.locator('#campaign-1').count(), 0, 'Unpublished campaign is not exposed through notification target')
  await capture(f, 'unpublished-target')
  f.state.noCampaigns = true; await f.page.goto(origin + '/'); await f.page.locator('.restaurant-card').first().waitFor(); check(await f.page.locator('.campaign-discovery-badge').count(), 0)
  await f.close()

  for (const lang of ['az', 'en', 'ru']) {
    const f = await fixture({ route: '/restaurants/1', language: lang })
    await f.page.locator('.campaign-profile-teaser').waitFor()
    for (const width of [320, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
      await f.page.evaluate(() => scrollTo(0, 0)); await capture(f, `profile-${lang}-${width}-${theme}`)
    }
    check(await f.page.locator('.campaign-profile-teaser strong').innerText(), lang === 'en' ? 'QA English campaign 40' : lang === 'ru' ? 'Тестовая акция 40' : 'QA campaign 40')
    await f.close()
  }
  {
    const f = await fixture({ route: '/restaurants/1' }); await f.page.locator('.campaign-profile-teaser').waitFor()
    const old = f.hold((p, r) => p === '/api/v1/public/restaurants/1' && r.headers()['accept-language'] === 'en')
    await language(f.page, 'en'); await old.started.promise
    check(await f.page.locator('.campaign-profile-teaser').count(), 0, 'Old locale teaser hidden during revalidation')
    await language(f.page, 'ru'); await f.page.locator('.campaign-profile-teaser strong').filter({ hasText: 'Тестовая' }).waitFor()
    f.state.records.at(-1).translations.find(r => r.languageCode === 'en').title = 'Fresh English after ABA'
    await language(f.page, 'en'); await f.page.getByText('Fresh English after ABA', { exact: true }).first().waitFor()
    old.release.resolve(); await f.page.waitForTimeout(100)
    check(await f.page.locator('.campaign-profile-teaser strong').innerText(), 'Fresh English after ABA')
    await navigate(f.page, '/restaurants/2'); await f.page.getByRole('heading', { name: 'QA Second Restaurant' }).waitFor(); check(await f.page.locator('.campaign-profile-teaser').count(), 0)
    await f.close()
  }
  {
    const f = await fixture({ route: '/notifications' })
    await f.page.getByText('QA campaign publication', { exact: true }).first().click()
    await f.page.waitForURL('**/restaurants/1#campaign-1')
    await f.page.locator('#campaign-1').waitFor()
    check(f.state.calls.some(c => c.method === 'POST' && c.path === '/api/v1/notifications/900/read'), true)
    check(f.state.calls.filter(c => /\/user\/select-profile/.test(c.path)).length, 0, 'Public campaign click does not switch staff profile')
    await f.close()
  }
  {
    const f = await fixture({ route: '/account' })
    const panel = f.page.locator('.campaign-email-preferences'), input = panel.getByRole('checkbox')
    await input.waitFor(); check(await input.isChecked(), true)
    await input.uncheck()
    const hold = f.hold((p, r) => p.endsWith('/campaign-email-preference') && r.method() === 'PUT')
    await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).evaluate(button => { button.click(); button.click() })
    await hold.started.promise
    check(await input.isDisabled(), true); check(f.state.calls.filter(c => c.method === 'PUT').length, 1, 'Double click sends one versioned write')
    hold.release.resolve(); await panel.getByText(f.text('preferenceSaved')).waitFor()
    check(f.state.email, { emailEnabled: false, version: 1 })
    await input.check(); f.state.dropPreference = true
    await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click()
    await panel.getByText(f.text('preferenceUnknown')).waitFor()
    check(await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).isDisabled(), true)
    await panel.getByRole('button', { name: f.text('checkPreference') }).click(); await panel.getByText(f.text('reviewPreference')).waitFor()
    check(await input.isChecked(), true); check(await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).isDisabled(), true, 'Applied unknown result is reconciled without another write')
    await f.page.setViewportSize({ width: 320, height: 1000 }); await panel.scrollIntoViewIfNeeded(); await capture(f, 'email-preference-mobile')
    f.state.failedPreference = 409; await input.uncheck(); await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click(); await panel.getByText(f.text('preferenceUnknown')).waitFor()
    f.state.failedPreference = 0; await panel.getByRole('button', { name: f.text('checkPreference') }).click(); await panel.getByText(f.text('reviewPreference')).waitFor()
    check(await input.isChecked(), false, 'Conflict preserves unsaved desired checkbox')
    const refreshes = f.state.calls.filter(c => c.path.endsWith('/user/refresh')).length
    f.state.failedPreference = 401; await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click(); await panel.getByText(f.text('preferenceDenied')).waitFor()
    check(f.state.calls.filter(c => c.path.endsWith('/user/refresh')).length, refreshes, '401 write has no automatic refresh or replay')
    await f.close()
  }
  {
    const f = await fixture({ route: '/account', role: 3 })
    await f.page.locator('.profile-account-grid').waitFor(); check(await f.page.locator('.campaign-email-preferences').count(), 0)
    check(f.state.calls.some(c => c.path.endsWith('/campaign-email-preference')), false, 'Staff profile does not fetch customer setting')
    await f.close()
  }
  {
    const f = await fixture({ route: '/account' })
    const panel = f.page.locator('.campaign-email-preferences')
    await panel.getByRole('checkbox').uncheck()
    const hold = f.hold((p, r) => p.endsWith('/campaign-email-preference') && r.method() === 'PUT')
    await panel.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click(); await hold.started.promise
    await navigate(f.page, '/restaurants/2'); await f.page.getByRole('heading', { name: 'QA Second Restaurant' }).waitFor()
    hold.release.resolve(); await f.page.waitForTimeout(100)
    check(await f.page.getByText(f.text('preferenceSaved')).count(), 0, 'Late preference save does not announce success after leaving its scope')
    await navigate(f.page, '/account'); await panel.getByRole('checkbox').waitFor()
    check(await panel.getByRole('checkbox').isChecked(), false, 'Reloaded profile reads authoritative applied state')
    await f.close()
  }
  for (const lang of ['az', 'en', 'ru']) {
    const token = 'synthetic-opaque-secret'
    const f = await fixture({ route: '/campaign-email/unsubscribe#token=' + token, role: 0, language: lang })
    await f.page.getByRole('heading', { name: f.text('unsubscribeTitle') }).waitFor()
    check(f.page.url(), origin + '/campaign-email/unsubscribe')
    check(f.state.unsubscribeCount, 0, 'Opening an email link does not unsubscribe')
    check(f.requests.some(r => r.url.includes(token)), false, 'Token never enters a request URL')
    check(await f.page.evaluate(token => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(token), token), false, 'Token is not persisted')
    f.state.failedUnsubscribe = 503
    await f.page.getByRole('button', { name: f.text('unsubscribeConfirm') }).click(); await f.page.getByText(f.text('unsubscribeFailed')).waitFor()
    f.state.failedUnsubscribe = 0
    const hold = f.hold(p => p === '/api/v1/public/campaign-email/unsubscribe')
    await f.page.getByRole('button', { name: f.text('unsubscribeConfirm') }).evaluate(button => { button.click(); button.click() }); await hold.started.promise
    check(f.state.unsubscribeCount, 2, 'One explicit retry; no double-click duplicate')
    hold.release.resolve(); await f.page.getByText(f.text('unsubscribeSuccess')).waitFor()
    check(f.state.calls.filter(c => c.path.endsWith('/campaign-email/unsubscribe')).map(c => c.body), [{ token }, { token }])
    await f.page.setViewportSize({ width: 320, height: 1000 }); await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(f, `unsubscribe-${lang}-320-dark`)
    await f.close()
  }
  for (const fragment of ['', '#token=a&token=b', '#token=' + 'x'.repeat(2049)]) {
    const f = await fixture({ route: '/campaign-email/unsubscribe' + fragment, role: 0 })
    await f.page.getByText(f.text('unsubscribeInvalid')).waitFor(); check(await f.page.getByRole('button', { name: f.text('unsubscribeConfirm') }).count(), 0); check(f.state.unsubscribeCount, 0)
    await f.close()
  }
  {
    const f = await fixture({ route: '/campaign-email/unsubscribe#token=synthetic-invalid', role: 5 })
    f.state.failedUnsubscribe = 400
    const button = f.page.getByRole('button', { name: f.text('unsubscribeConfirm') })
    await button.waitFor(); await button.focus(); await f.page.keyboard.press('Enter')
    await f.page.getByText(f.text('unsubscribeInvalid')).waitFor()
    check(await button.count(), 0, 'Invalid server token is discarded, not endlessly retried')
    check(f.state.unsubscribeCount, 1)
    check(f.state.calls.some(c => /logout/.test(c.path)), false, 'Unsubscribe does not log out the current account')
    await navigate(f.page, '/account'); await f.page.locator('.campaign-email-preferences').waitFor()
    await f.close()
  }
  {
    const f = await fixture({ route: '/restaurants/1', language: 'ru' })
    f.state.records.at(-1).translations = [{ languageCode: 'ru', title: 'ОченьДлинноеНазвание'.repeat(6), body: null }]
    await f.page.reload(); await f.page.locator('.campaign-profile-teaser').waitFor()
    await f.page.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'profile-long-title-320')
    check(await f.page.locator('.campaign-profile-teaser strong').getAttribute('title'), 'ОченьДлинноеНазвание'.repeat(6), 'Full campaign title remains accessible')
    await f.close()
  }
  {
    const f = await fixture({ route: '/admin/restaurants/1/campaigns', role: 3 })
    const row = f.page.locator('.campaign-management-list article').first(); await row.waitFor()
    await row.getByRole('button', { name: f.tr('unpublish'), exact: true }).click(); await f.page.locator('.campaign-publish-confirm').getByRole('button', { name: f.tr('confirm'), exact: true }).click()
    await row.getByRole('button', { name: f.tr('publish'), exact: true }).click(); await f.page.getByText(f.text('broadcastNotice')).waitFor(); await capture(f, 'publish-confirm-desktop')
    await f.page.locator('.campaign-publish-confirm').getByRole('button', { name: f.tr('confirm'), exact: true }).click(); await f.page.getByText(f.text('queued')).waitFor()
    check(f.state.publications, 1, 'Republish is explicit; UI does not issue extra publish calls')
    await f.close()
  }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, screenshots, boundary: 'Built React app + synthetic route mocks; not real delivery or combined backend E2E' }, null, 2))
  console.log(`Campaign discovery browser: ${checks} checks, ${screenshots} screenshots passed (mock APIs)`)
} finally { await browser.close() }
