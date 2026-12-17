import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59989', dist = path.resolve('dist'), shots = path.resolve(process.env.SESSION_RESTORE_OUTPUT || 'dist/session-restore')
fs.mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
let checks = 0, screenshots = 0
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
async function client(language = 'az', mode = 'transient') {
  const state = { mode, refreshes: 0, logouts: 0, hold: null, errors: [] }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await context.addInitScript(language => localStorage.setItem('ecafe.language', language), language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data) })
  await context.route('**/*', async route => {
    const url = new URL(route.request().url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/api/v1/user/refresh') {
      state.refreshes++
      if (state.hold) { const h = state.hold; state.hold = null; h.started.resolve(); await h.release.promise }
      if (state.mode === 'denied') return json(route, { code: 'SessionInvalid' }, 401)
      if (state.mode === 'inactive') return json(route, { code: 'StaffProfileInactive', message: 'Synthetic inactive assignment' }, 403)
      if (state.mode !== 'success') return json(route, { code: 'Unavailable' }, 503)
      const payload = { userId: '42', name: 'QA', surname: 'Restore', roleId: '5', sessionId: 'restore-fixture', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600, profiles: [], permissions: [] }
      return json(route, { accessToken: 'synthetic.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.synthetic' })
    }
    if (p.includes('/logout')) { state.logouts++; return json(route, null) }
    if (p.endsWith('/profile')) return json(route, { userId: '42', name: 'QA', surname: 'Restore', roleId: 5, isActive: true, profiles: [], permissions: [] })
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.includes('/localization/preference')) return json(route, { language })
    if (p.includes('/localization/dictionaries/')) return json(route, { language, version: 'mock', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(route, { roleId: 5, restaurantId: null, items: [], hasMore: false })
    if (p.endsWith('/unread-count')) return json(route, { count: 0 })
    if (p.startsWith('/api/')) return json(route, p.endsWith('/groups') ? [] : { items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasPreviousPage: false, hasNextPage: false })
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) })
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => state.errors.push(error.message))
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
  await page.goto(origin + '/login')
  return { context, page, state, tr: key => catalog['ui.sessionRestore.' + key], async close() { await context.close(); check(state.errors, []) } }
}
async function capture(f, name) {
  await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true, animations: 'disabled' }); screenshots++
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
}
try {
  for (const language of ['az', 'en', 'ru']) {
    const f = await client(language), screen = f.page.locator('.session-restore-screen'), retry = f.page.locator('.session-restore-retry')
    await screen.waitFor()
    check(f.state.refreshes, 1)
    check(await f.page.locator('.session-restore-feedback').count(), 0, 'Initial error is not a failed retry')
    check(await screen.getByRole('link').count(), 0, 'No login/home bypass actions')
    check(await screen.getByText(f.tr('description'), { exact: true }).count(), 1)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await f.page.setViewportSize({ width, height: 900 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
      await capture(f, `${language}-${width}-${theme}`)
      check(await retry.evaluate(el => el.getBoundingClientRect().height >= 44), true)
    }
    await f.page.keyboard.press('Tab'); check(await retry.evaluate(el => el === document.activeElement), true)
    await f.page.keyboard.press('Tab'); check(await f.page.locator('.session-restore-help summary').evaluate(el => el === document.activeElement), true)
    await f.page.keyboard.press('Enter'); check(await f.page.locator('.session-restore-help').evaluate(el => el.open), true)
    check(await screen.getByText(f.tr('helpConnection'), { exact: true }).isVisible(), true)
    const hold = { started: deferred(), release: deferred() }; f.state.hold = hold
    await retry.evaluate(button => { button.click(); button.click() })
    await hold.started.promise
    check(f.state.refreshes, 2, 'Double activation has one real refresh in flight')
    check(await retry.isDisabled(), true); check(await retry.getAttribute('aria-busy'), 'true')
    if (language === 'az') {
      await f.page.emulateMedia({ reducedMotion: 'no-preference' })
      check(await retry.locator('svg').evaluate(el => getComputedStyle(el).animationName), 'session-restore-spin')
      await f.page.emulateMedia({ reducedMotion: 'reduce' })
    }
    check(await retry.locator('svg').evaluate(el => getComputedStyle(el).animationName), 'none', 'Reduced motion stops spinner animation')
    if (language === 'az') await capture(f, 'az-checking-help')
    hold.release.resolve()
    await f.page.locator('.session-restore-feedback').waitFor()
    check(await f.page.locator('.session-restore-feedback').innerText(), f.tr('retryFailed'))
    check(await retry.isEnabled(), true); check(await retry.getAttribute('aria-busy'), 'false')
    check(f.state.logouts, 0, 'Transient failure is not logout')
    check(await f.page.evaluate(() => localStorage.getItem('ecafe.manualLogoutAt')), null)
    await f.page.setViewportSize({ width: language === 'ru' ? 320 : language === 'en' ? 390 : 1440, height: 900 })
    await capture(f, `${language}-retry-failed`)
    if (language === 'ru') {
      await f.page.setViewportSize({ width: 720, height: 450 })
      await capture(f, 'ru-zoom-equivalent-short-viewport')
      check(await f.page.locator('.session-restore-core').evaluate(el => getComputedStyle(el).overflowY !== 'hidden'), true, 'Short/zoom-equivalent layout keeps natural height and scrolling')
    }
    f.state.mode = 'success'; await retry.click()
    await f.page.locator('a.brand').first().waitFor()
    check(await screen.count(), 0, 'Successful restore returns to existing children')
    check(f.state.refreshes, 3); check(f.state.logouts, 0)
    await f.close()
  }
  for (const mode of ['denied', 'inactive']) {
    const f = await client('en', mode)
    await f.page.locator('input[type=password]').first().waitFor()
    check(await f.page.locator('.session-restore-screen').count(), 0, 'Auth denial remains the existing login flow')
    check(await f.page.locator('.auth-card').count() > 0, true, 'Generic auth cards are unchanged')
    await f.close()
  }
  console.log(`PASS ${checks} session restore browser assertions; ${screenshots} screenshots (actual built app, mock API)`)
} finally { await browser.close() }
