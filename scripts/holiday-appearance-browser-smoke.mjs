import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { holidayFixtureState, holidayResponse, fixtureHolidayKeys } from './holiday-appearance-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59988', dist = path.resolve('dist'), output = path.resolve(process.env.HOLIDAY_OUTPUT || 'dist/holiday-appearance')
fs.mkdirSync(output, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(lang => [lang, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`))]))
let checks = 0, screenshots = 0
const performance = {}
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
async function fixture({ route = '/admin/appearance/holiday', role = 1, language = 'az', preset = null, failRead = 0, holdPublic = false, holdAdmin = false, clock = false, reducedMotion = 'no-preference' } = {}) {
  const state = holidayFixtureState(), requests = [], errors = [], holds = []
  state.role = role; state.holidayFailRead = failRead
  if (preset) state.holiday = { ...state.holiday, enabled: true, presetKey: preset, revision: 1, updatedAt: '2026-12-16T12:00:00+00:00' }
  if (holdAdmin) holds.push({ match: (p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'GET', started: deferred(), release: deferred(), used: false })
  if (holdPublic) holds.push({ match: p => p === '/api/v1/public/appearance/holiday', started: deferred(), release: deferred(), used: false })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion })
  await context.addInitScript(lang => { localStorage.setItem('ecafe.language', lang); window.__hidden = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden }) }, language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    requests.push({ path: p, method: req.method(), time: Date.now() })
    if (url.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      const result = holidayResponse(state, url, req.method(), req.postData() ? req.postDataJSON() : null, req.headers())
      const hold = holds.find(h => !h.used && h.match(p, req))
      if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      if (state.dropHolidayWrite && p === '/api/v1/platform/appearance/holiday' && req.method() === 'PUT') { state.dropHolidayWrite = false; return route.abort() }
      return route.fulfill(result.image ? { contentType: 'image/png', body: fs.readFileSync(path.join(dist, 'ecafe-icon.png')) } : { status: result.status, contentType: 'application/json', body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic test response' } : { data: result.data }) }).catch(() => {})
    }
    if (state.brokenImage && p.startsWith('/holiday-themes/')) return route.fulfill({ status: 404 })
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(e.message))
  if (clock) await page.clock.install({ time: new Date('2026-12-16T12:00:00Z') })
  await page.goto(origin + route)
  return { state, page, context, requests, holds, text: key => catalogs[language]['ui.holiday.' + key], hold(match) { const h = { match, started: deferred(), release: deferred(), used: false }; holds.push(h); return h }, async close() { holds.forEach(h => h.release.resolve()); await context.close(); check(errors, [], 'No uncaught browser errors') } }
}
async function capture(f, name) {
  const image = f.page.locator('.holiday-visual > img')
  if (await image.count()) {
    await image.evaluate(img => img.decode())
    check(await image.evaluate(img => getComputedStyle(img).objectFit), 'contain', 'Preview and public hero preserve the complete photo')
    check(await image.evaluate(img => {
      const box = img.getBoundingClientRect(), scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight)
      return scale > 0 && img.naturalWidth * scale <= box.width + .1 && img.naturalHeight * scale <= box.height + .1
    }), true, 'Natural-ratio image fits within the visual frame without clipping')
  }
  await f.page.evaluate(async () => { await Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => {}))) })
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  check((await f.page.locator('main').innerText()).includes('ui.holiday.'), false)
  await f.page.screenshot({ path: path.join(output, name + '.png') }); screenshots++
}
async function frames(page, count = 90) {
  return page.evaluate(count => new Promise(resolve => { const times = []; function next(now) { times.push(now); if (times.length < count + 1) requestAnimationFrame(next); else { const intervals = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b); resolve({ frames: count, medianMs: intervals[Math.floor(count / 2)], p95Ms: intervals[Math.floor(count * .95)], fps: 1000 * count / (times.at(-1) - times[0]) }) } } requestAnimationFrame(next) }), count)
}
async function verifyAdminDeadlines() {
  {
    const f = await fixture({ holdAdmin: true, clock: true })
    try {
      await f.holds[0].started.promise
      await f.page.clock.fastForward(120_001)
      await f.page.getByText(f.text('readFailed'), { exact: true }).waitFor()
      check(await f.page.locator('.holiday-admin').getAttribute('aria-busy'), 'false', 'Timed-out initial GET clears busy')
      check(await f.page.locator('#holiday-preset').count(), 0, 'Read timeout does not invent saved off')
      check(f.state.holidayCalls.filter(c => c.path.includes('/platform/')).length, 1, 'No automatic GET retry')
      f.state.holiday = { ...f.state.holiday, enabled: true, presetKey: 'novruz', revision: 2, updatedAt: '2026-12-16T12:00:00Z' }
      await f.page.getByRole('button', { name: f.text('loadLatest') }).click()
      await f.page.locator('#holiday-preset').waitFor()
      check(await f.page.locator('#holiday-preset').inputValue(), 'novruz', 'Explicit GET recovers after timeout')
      f.holds[0].release.resolve(); await f.page.waitForTimeout(50)
      check(await f.page.locator('#holiday-preset').inputValue(), 'novruz', 'Late old GET cannot replace recovered state')
    } finally { await f.close() }
  }
  for (const applied of [true, false]) {
    const f = await fixture({ clock: true })
    try {
      const select = f.page.locator('#holiday-preset')
      await select.selectOption('qurban'); await f.page.getByRole('switch').check()
      if (!applied) f.state.holidayFailWrite = 503
      const h = f.hold((p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'PUT')
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await h.started.promise
      await f.page.clock.fastForward(120_001)
      await f.page.getByText(f.text('unknown'), { exact: true }).waitFor()
      check(await f.page.locator('.holiday-admin').getAttribute('aria-busy'), 'false', 'Timed-out PUT clears busy')
      check(await select.isDisabled(), false, 'Timeout unlocks draft controls')
      check(await select.inputValue(), 'qurban', 'Timeout retains draft')
      check(await f.page.getByRole('button', { name: f.text('save'), exact: true }).isDisabled(), true, 'Unknown PUT blocks another write')
      check(await f.page.getByText(f.text('saved'), { exact: true }).count(), 0, 'Timeout is not save success')
      check(f.state.holidayCalls.filter(c => c.method === 'PUT').length, 1, 'No automatic PUT retry')
      check(f.state.holiday.revision, applied ? 1 : 0, 'Both committed and unapplied unknown outcomes tested')
      f.state.holidayFailWrite = 0
      await f.page.getByRole('button', { name: f.text('loadLatest') }).click()
      await f.page.getByText(f.text('reviewLatest'), { exact: true }).waitFor()
      check(await select.inputValue(), 'qurban', 'Reconciliation preserves local draft')
      check(await f.page.getByRole('button', { name: f.text('save'), exact: true }).isDisabled(), applied, 'Only confirmed matching state is clean')
      await select.selectOption('novruz')
      const newer = f.hold((p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'PUT')
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await newer.started.promise
      h.release.resolve(); await f.page.waitForTimeout(50)
      check(await select.isDisabled(), true, 'Late old success/failure cannot clear newer request busy')
      check(await f.page.getByText(f.text('saved'), { exact: true }).count(), 0, 'Late old response cannot announce success')
      newer.release.resolve(); await f.page.getByText(f.text('saved'), { exact: true }).waitFor()
      check(await select.inputValue(), 'novruz', 'Only newer acknowledged save is applied')
      check(f.state.holidayCalls.filter(c => c.method === 'PUT').length, 2, 'Only explicit second save sends second PUT')
    } finally { await f.close() }
  }
  {
    const f = await fixture({ clock: true })
    try {
      await f.page.locator('#holiday-preset').selectOption('qurban'); await f.page.getByRole('switch').check()
      const h = f.hold((p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'PUT')
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await h.started.promise
      await f.page.evaluate(() => dispatchEvent(new CustomEvent('ecafe:auth-expired', { detail: { message: 'Synthetic revocation' } })))
      await f.page.waitForURL('**/login'); await f.page.clock.fastForward(120_001)
      h.release.resolve(); await f.page.waitForTimeout(50)
      check(await f.page.locator('.holiday-admin').count(), 0, 'Timeout and late completion cannot revive revoked admin UI')
      check(await f.page.getByText(f.text('saved'), { exact: true }).count(), 0)
      check(await f.page.getByText(f.text('unknown'), { exact: true }).count(), 0, 'Cleanup abort does not surface timeout in another scope')
    } finally { await f.close() }
  }
}
try {
  for (const preview of [true, false]) {
    const f = await fixture({ route: preview ? '/admin/appearance/holiday' : '/', role: preview ? 1 : 5, preset: 'victory_november', reducedMotion: 'reduce' })
    await f.page.setViewportSize({ width: preview ? 1920 : 1675, height: 1050 })
    await f.page.locator('.holiday-visual > img').waitFor()
    await capture(f, `national-${preview ? 'admin-preview' : 'public-wide'}`)
    await f.page.setViewportSize({ width: 390, height: 1000 })
    await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark')
    await capture(f, `national-${preview ? 'admin-preview' : 'public'}-390-dark`)
    await f.close()
  }
  await verifyAdminDeadlines()
  if (!process.argv.includes('--admin-deadline-only')) {
    {
      const f = await fixture(); const select = f.page.locator('#holiday-preset'), toggle = f.page.getByRole('switch')
      await select.waitFor(); check(await toggle.isChecked(), false); check(f.state.holiday.revision, 0)
      check(await select.locator('optgroup').count(), 3); check(await select.locator('option').count(), 17)
      await toggle.check(); check(await select.getAttribute('aria-invalid'), 'true'); check(await select.getAttribute('aria-describedby'), 'holiday-preset-required'); check(await f.page.getByRole('button', { name: f.text('save'), exact: true }).isDisabled(), true); await toggle.uncheck()
      await select.focus()
      for (const key of fixtureHolidayKeys) { await select.selectOption(key); check(await f.page.locator('.holiday-selected-summary strong').innerText(), f.text('name.' + key)); check(f.state.holiday.presetKey, null); check(await select.evaluate(el => el === document.activeElement), true) }
      await select.selectOption('qurban'); await toggle.check(); await f.page.locator('.holiday-preview img').evaluate(img => img.decode())
      await f.page.getByRole('button', { name: f.text('savedView'), exact: true }).click(); await f.page.getByText(f.text('standard'), { exact: true }).waitFor(); check(await toggle.isChecked(), true, 'Saved view does not erase draft')
      await f.page.getByRole('button', { name: f.text('draftView'), exact: true }).click()
      const hold = f.hold((p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'PUT')
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).evaluate(button => { button.click(); button.click() }); await hold.started.promise
      check(await select.isDisabled(), true); check(f.state.holidayCalls.filter(c => c.method === 'PUT').length, 1)
      check(await f.page.getByText(f.text('saved'), { exact: true }).count(), 0, 'No optimistic save success')
      hold.release.resolve(); await f.page.getByText(f.text('saved'), { exact: true }).waitFor(); check(f.state.holiday.presetKey, 'qurban')
      const pub = await f.context.newPage(); await pub.goto(origin); await pub.locator('.holiday-hero[data-holiday=qurban]').waitFor()
      await select.selectOption('novruz'); await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await pub.locator('.holiday-hero[data-holiday=novruz]').waitFor()
      check(f.state.holiday.revision, 2, 'Same-origin publication hint causes authoritative re-read in open tab')
      await select.selectOption('ramazan'); f.state.holiday = { ...f.state.holiday, enabled: false, presetKey: 'newyear', revision: 3 }
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await f.page.getByText(f.text('conflict')).waitFor()
      await f.page.getByRole('button', { name: f.text('loadLatest') }).click(); await f.page.getByText(f.text('reviewLatest')).waitFor()
      check(await select.inputValue(), 'ramazan'); check(await toggle.isChecked(), true)
      await f.page.getByRole('button', { name: f.text('reset') }).click(); check(await toggle.isChecked(), false); check(await select.inputValue(), 'newyear')
      await toggle.check(); f.state.dropHolidayWrite = true
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await f.page.getByText(f.text('unknown')).waitFor()
      check(await f.page.getByRole('button', { name: f.text('save'), exact: true }).isDisabled(), true)
      await f.page.getByRole('button', { name: f.text('loadLatest') }).click(); await f.page.getByText(f.text('reviewLatest')).waitFor()
      check(await f.page.getByRole('button', { name: f.text('save'), exact: true }).isDisabled(), true, 'Unknown applied write reconciles without another PUT')
      await f.page.reload(); await select.waitFor(); check(await select.inputValue(), 'newyear'); check(await toggle.isChecked(), true)
      await toggle.uncheck(); await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await f.page.getByText(f.text('saved'), { exact: true }).waitFor(); await pub.locator('.holiday-hero').waitFor({ state: 'detached' })
      await capture(f, 'admin-saved-off'); await f.close()
    }
    for (const language of ['az', 'en', 'ru']) {
      const f = await fixture({ language }); await f.page.locator('#holiday-preset').selectOption('armed_forces'); await f.page.getByRole('switch').check(); await f.page.locator('.holiday-preview img').evaluate(image => image.decode())
      for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1000 }); await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme); await capture(f, `admin-${language}-${width}-${theme}`) }
      if (language === 'ru') { await f.page.evaluate(() => document.body.style.zoom = '2'); check(await f.page.locator('.holiday-preview-panel').evaluate(el => el.getBoundingClientRect().right <= innerWidth + 1), true, 'Preview remains inside viewport at 200% CSS zoom'); await capture(f, 'admin-ru-200-percent'); await f.page.evaluate(() => document.body.style.zoom = '') }
      await f.close()
    }
    for (const role of [2, 3, 4, 5, 6]) {
      const f = await fixture({ role }); await f.page.waitForTimeout(150)
      check(await f.page.locator('.holiday-admin').count(), 0); check(f.state.holidayCalls.filter(c => c.path.includes('/platform/')).length, 0, 'Unauthorized role cannot read global admin setting')
      await f.close()
    }
    {
      const f = await fixture(); await f.page.locator('#holiday-preset').selectOption('qurban'); await f.page.getByRole('switch').check()
      const hold = f.hold((p, r) => p === '/api/v1/platform/appearance/holiday' && r.method() === 'PUT')
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await hold.started.promise
      await f.page.evaluate(() => dispatchEvent(new CustomEvent('ecafe:auth-expired', { detail: { message: 'Synthetic session revocation' } })))
      await f.page.waitForURL('**/login'); hold.release.resolve(); await f.page.waitForTimeout(100)
      check(await f.page.getByText(f.text('saved'), { exact: true }).count(), 0, 'Late accepted write does not announce success after session revocation')
      check(await f.page.locator('.holiday-admin').count(), 0)
      await f.close()
    }
    {
      const f = await fixture({ route: '/', role: 5, preset: 'qurban', holdPublic: true })
      await f.holds[0].started.promise; await f.page.locator('.restaurant-card').first().waitFor()
      const nav = async to => f.page.evaluate(to => { history.pushState({ ...history.state, key: crypto.randomUUID() }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) }, to)
      await nav('/account'); await f.page.locator('.profile-account-grid').waitFor()
      f.state.holiday = { ...f.state.holiday, presetKey: 'novruz', revision: 2 }
      await nav('/'); await f.page.locator('.holiday-hero[data-holiday=novruz]').waitFor(); f.holds[0].release.resolve(); await f.page.waitForTimeout(100)
      check(await f.page.locator('.holiday-hero').getAttribute('data-holiday'), 'novruz', 'Public route ABA ignores the old aborted config')
      await f.close()
    }
    {
      const f = await fixture({ failRead: 503 }); await f.page.getByText(f.text('readFailed')).waitFor(); check(await f.page.getByRole('switch').count(), 0, 'Read failure is not a real off state')
      f.state.holidayFailRead = 0; await f.page.getByRole('button', { name: f.text('loadLatest') }).click(); await f.page.getByRole('switch').waitFor()
      await f.page.locator('#holiday-preset').selectOption('qurban'); await f.page.getByRole('switch').check(); f.state.holidayFailWrite = 401
      const count = f.state.calls.filter(c => c.path.endsWith('/user/refresh')).length
      await f.page.getByRole('button', { name: f.text('save'), exact: true }).click(); await f.page.getByText(f.text('denied')).waitFor()
      check(f.state.calls.filter(c => c.path.endsWith('/user/refresh')).length, count, '401 PUT does not refresh/replay')
      await f.close()
    }
    {
      const f = await fixture({ route: '/', role: 5, holdPublic: true }); await f.holds[0].started.promise; await f.page.locator('.restaurant-card').first().waitFor()
      check(await f.page.locator('.holiday-hero').count(), 0, 'Catalog is usable without waiting for decorative config')
      f.holds[0].release.resolve(); await f.page.waitForTimeout(100)
      check(f.requests.filter(r => r.path.startsWith('/holiday-themes/')).length, 0, 'Off fetches no decoration images')
      check(f.requests.some(r => /HolidayHero.*\.js$/.test(r.path)), false, 'Off does not eagerly load effect JS')
      await f.page.setViewportSize({ width: 320, height: 1000 }); performance.offMobile = await frames(f.page)
      await f.close()
    }
    const families = { newyear: 'newyear', novruz: 'novruz', ramazan: 'ramazan', qurban: 'qurban', womens_day: 'floral', victory_may: 'national' }
    for (const [preset, family] of Object.entries(families)) {
      const f = await fixture({ route: '/', role: 5, preset }); const hero = f.page.locator('.holiday-hero'); await hero.waitFor(); await hero.locator('img').evaluate(image => image.decode())
      check([...new Set(f.requests.filter(r => r.path.startsWith('/holiday-themes/')).map(r => r.path))], [`/holiday-themes/${family}.jpg`], 'Only active family asset loaded')
      check(await hero.locator('.holiday-particle').count() <= 8, true)
      check(await hero.locator('.holiday-effects').evaluate(el => getComputedStyle(el).pointerEvents), 'none')
      check(await f.page.locator('.holiday-brand-mark').count(), 0, 'Header brand has no seasonal star')
      check(await f.page.locator('.site-topbar .brand').count(), 1, 'The ECafe wordmark remains visible')
      await capture(f, `public-${preset}-desktop`)
      const before = await hero.locator('.holiday-particle').first().evaluate(el => getComputedStyle(el).transform); await f.page.waitForTimeout(120); const after = await hero.locator('.holiday-particle').first().evaluate(el => getComputedStyle(el).transform); check(before !== after, true, 'CSS effect is moving')
      await hero.getByRole('button', { name: f.text('pause') }).click(); check(await hero.getAttribute('data-running'), 'false'); check(await hero.locator('.holiday-moving').first().evaluate(el => getComputedStyle(el).animationPlayState), 'paused')
      await f.page.reload(); await hero.waitFor(); check(await hero.getAttribute('data-running'), 'false', 'User pause persists independently of admin enabled')
      await hero.getByRole('button', { name: f.text('resume') }).click()
      await f.page.emulateMedia({ reducedMotion: 'reduce' }); await hero.getByText(f.text('reducedMotion')).waitFor(); check(await hero.getAttribute('data-running'), 'false'); check(await hero.locator('.holiday-particle').count(), 0)
      await f.page.emulateMedia({ reducedMotion: 'no-preference' }); await hero.getByRole('button', { name: f.text('pause') }).waitFor()
      await f.page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event('visibilitychange')) }); check(await hero.getAttribute('data-running'), 'false')
      await f.page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')) })
      await f.page.setViewportSize({ width: 320, height: 1000 }); await f.page.waitForFunction(() => document.querySelectorAll('.holiday-particle').length === 4)
      check(await hero.locator('.holiday-visual').evaluate(el => { const image = el.getBoundingClientRect(), copy = el.nextElementSibling.getBoundingClientRect(); return image.bottom <= copy.top + 1 }), true, 'Mobile motion stays above copy')
      await capture(f, `public-${preset}-320`)
      if (preset === 'newyear') { performance.mobile = await frames(f.page); const cdp = await f.context.newCDPSession(f.page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); performance.mobileCpu4x = await frames(f.page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }) }
      await f.page.goto(origin + '/account'); await f.page.locator('.profile-account-grid').waitFor(); check(await f.page.locator('.holiday-moving').count(), 0, 'Critical/account pages have no seasonal effects')
      await f.close()
    }
    {
      const f = await fixture({ route: '/', role: 5, preset: 'novruz', clock: true }); await f.page.locator('.holiday-hero').waitFor()
      const count = () => f.state.holidayCalls.filter(c => c.path.includes('/public/')).length, first = count()
      await f.page.clock.fastForward(60_100); await f.page.waitForTimeout(50); check(count(), first + 1)
      await f.page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event('visibilitychange')) }); const hiddenCount = count()
      await f.page.clock.fastForward(120_100); check(count(), hiddenCount, 'Hidden tab stops periodic API reads')
      await f.page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')) }); await f.page.waitForTimeout(50); check(count(), hiddenCount + 1)
      const focused = count(); await f.page.evaluate(() => { dispatchEvent(new Event('focus')); dispatchEvent(new Event('focus')) }); check(count(), focused, 'Focus is throttled, not a request storm')
      f.state.freshness = 'unavailable'; await f.page.clock.fastForward(60_100); await f.page.waitForTimeout(50); check(await f.page.locator('.holiday-hero').count(), 1, 'Unavailable is not an authoritative new off')
      await f.page.clock.fastForward(301_000); await f.page.waitForTimeout(50); check(await f.page.locator('.holiday-hero').count(), 0, 'Bounded last-valid config expires')
      await f.close()
    }
    {
      const f = await fixture({ route: '/', role: 5, preset: 'qurban' })
      const failedImage = f.page.waitForResponse(response => response.url().endsWith('/holiday-themes/qurban.jpg') && response.status() === 404)
      f.state.brokenImage = true; await f.page.reload(); await failedImage
      const fallback = await f.page.waitForFunction(() => Boolean(document.querySelector('.restaurant-card') && document.querySelector('.page-header') && !document.querySelector('.holiday-hero')))
      check(await fallback.jsonValue(), true, 'Confirmed image failure preserves ordinary heading/catalog'); await f.close()
    }
  }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, screenshots, performance, boundary: 'Built React UI with mock APIs; simulated visibility/clock, local headless desktop Chrome, not a physical phone or combined backend E2E' }, null, 2))
  console.log(`Holiday browser: ${checks} checks, ${screenshots} screenshots passed; frame samples ${JSON.stringify(performance)}`)
} finally { await browser.close() }
