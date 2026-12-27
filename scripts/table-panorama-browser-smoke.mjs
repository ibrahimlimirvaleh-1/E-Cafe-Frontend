import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { PNG } = createRequire(import.meta.url)(process.env.PNG_MODULE || 'pngjs')
const origin = 'http://127.0.0.1:59983', dist = path.resolve('dist'), output = path.resolve(process.env.PANORAMA_OUTPUT || 'dist/panorama-browser')
fs.mkdirSync(output, { recursive: true })
const catalog = JSON.parse(fs.readFileSync('docs/table-panorama-ui-messages.json', 'utf8'))
const feedbackCopy = language => JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
const productionCsp = fs.readFileSync('nginx.prod.conf', 'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1]
assert.ok(productionCsp, 'Read the actual shipped production CSP for the built-app document')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let checks = 0, shots = 0, active
function check(value, message) { assert.ok(value, message); checks++ }
async function setup({ role = 5, language = 'en', width = 1440, theme = 'light', prepare = () => {} } = {}) {
  const fixture = panoramaFixture(role, language); prepare(fixture.state)
  const context = await browser.newContext({ viewport: { width, height: width === 393 ? 852 : width < 600 ? 844 : 1000 }, hasTouch: width < 600, colorScheme: theme, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme, role }) => {
    localStorage.setItem('ecafe.language', language); localStorage.setItem('ecafe.theme', theme)
    if (role && ![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', `1:${role}`)
    window.__panoramaCsp = []; document.addEventListener('securitypolicyviolation', event => window.__panoramaCsp.push({ directive: event.effectiveDirective, scheme: event.blockedURI.split(':')[0] }))
    window.__panoramaMarker = Math.random(); window.__submits = 0; document.addEventListener('submit', () => window.__submits++)
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL); window.__blobURLs = new Set()
    URL.createObjectURL = blob => { const url = create(blob); window.__blobURLs.add(url); return url }
    URL.revokeObjectURL = url => { window.__blobURLs.delete(url); revoke(url) }
  }, { language, theme, role })
  const page = await context.newPage(), errors = [], requests = [], holds = []
  page.on('pageerror', error => errors.push(error.message)); page.on('request', request => requests.push(request.url()))
  await page.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('"protocol"')) socket.send('{}\x1e') }))
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/hubs/user-events/negotiate') return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'pano', connectionToken: 'pano', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    const response = await fixture.respond({ url: url.href, method: req.method(), headers: req.headers(), body: req.postData() || '' })
    const held = holds.find(h => !h.used && h.match(url.pathname, req.method())); if (held) { held.used = true; held.startedResolve(); await held.release }
    if (response?.abort) return route.abort()
    if (response) return route.fulfill(response)
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ headers: path.extname(file) === '.html' ? { 'content-security-policy': productionCsp } : {}, body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const c = { ...fixture, context, page, requests, t: key => catalog[language]['ui.tablePanorama.' + key], async open(route = '/restaurants/1') { await page.goto(origin + route) },
    hold(match) { let startedResolve, releaseResolve; const item = { match, used: false, started: new Promise(r => { startedResolve = r }), release: new Promise(r => { releaseResolve = r }), startedResolve: () => startedResolve(), releaseResolve: () => releaseResolve() }; holds.push(item); return item },
    async go(route) { await page.evaluate(route => { history.pushState({ key: String(Math.random()) }, '', route); dispatchEvent(new PopStateEvent('popstate')) }, route) },
    async shot(name) { await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true }); shots++ },
    async close() { check(errors.length === 0, 'No uncaught page errors: ' + errors.join(';')); await context.close() },
  }
  active = c; return c
}
const heavy = c => c.requests.filter(p => /pannellum|PanoramaCanvas|\/panorama\/\d+$|\/table-panoramas\/\d+\/\d+\/image$/.test(p))
const writes = c => c.state.requests.filter(r => ['PUT', 'DELETE', 'POST'].includes(r.method) && (r.path.includes('table-panoramas') || r.path.endsWith('/file/upload')))
const pending = c => c.page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('ecafe.panorama.v1:')).map(k => sessionStorage.getItem(k)))
async function pane(c) { await c.page.locator('.panorama-management .panorama-setting').waitFor() }
async function entry(c) { await c.page.locator('.table-panorama-entry').first().waitFor(); return c.page.locator('.table-panorama-entry').first() }
async function view(c) { await (await entry(c)).click(); await c.page.locator('.panorama-directions button:not(:disabled)').first().waitFor(); await c.page.locator('.panorama-renderer canvas').waitFor() }
async function saved(c) {
  const deadline = Date.now() + 10000, previous = c.lastReceiptCount || 0
  while (c.state.receipts.size <= previous || (await pending(c)).length) { assert.ok(Date.now() < deadline, 'New operation did not settle'); await new Promise(resolve => setTimeout(resolve, 20)) }
  c.lastReceiptCount = c.state.receipts.size
  await c.page.getByText(c.t('saved'), { exact: true }).waitFor(); check((await pending(c)).length === 0, 'Confirmed operation clears only its saved recovery intent')
}

async function refreshSameSession(c) {
  await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const profiles = () => c.state.requests.filter(r => r.path === '/api/v1/profile')
  const before = profiles().at(-1)?.headers.authorization
  const refreshed = c.page.waitForResponse(r => r.url().endsWith('/api/v1/user/refresh') && r.status() === 200)
  const reread = c.page.waitForResponse(r => r.url().endsWith('/api/v1/profile') && r.status() === 200)
  c.state.profile401 = true
  await c.page.evaluate(() => dispatchEvent(new Event('focus')))
  await Promise.all([refreshed, reread])
  await c.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const after = profiles().at(-1)?.headers.authorization
  check(typeof before === 'string' && typeof after === 'string' && before !== after, 'Ordinary refresh really replaces the synthetic credential')
  const claims = value => { const p = JSON.parse(Buffer.from(value.split('.')[1], 'base64url')); return [p.userId, p.roleId, p.sessionId, p.sessionVersion] }
  assert.deepEqual(claims(before), claims(after)); checks++
}

async function bookingHelpClearance(width, language, theme) {
  const mobile = width <= 640, copy = feedbackCopy(language)
  const c = await setup({ width, language, theme, prepare: state => {
    state.booking = {
      message: 'Uyğun masalar tapıldı. Məhdud vaxtlı masalar seçildikdə çıxış vaxtı ayrıca göstəriləcək.',
      tables: Array.from({ length: 6 }, (_, index) => ({
        id: index + 1, tableNo: index + 1,
        name: index === 3 ? 'Long window-side table for families with a terrace view' : `Masa-${index + 1}`,
        capacity: 2, status: 'Available',
      })),
    }
    for (const id of [2, 4, 5]) { state.media.set(id, 1); state.versions.set(id, 1) }
  } })
  const page = c.page
  const help = page.getByRole('button', { name: copy['ui.feedback.helpCenter'], exact: true })
  const cards = page.locator('.reservation-table-card')
  const route = '/restaurants/1/reserve?' + new URLSearchParams({ reservedAt: '2027-01-10T14:00:00Z', peopleCount: '2' })
  const actualHit = locator => locator.evaluate(button => {
    const r = button.getBoundingClientRect(), y = r.top + r.height / 2
    const points = [r.left + 5, r.left + r.width / 2, r.right - 5]
    return r.width >= 44 && r.height >= 44 && points.every(x => button.contains(document.elementFromPoint(x, y)))
  })
  const alignWithHelp = async card => {
    await card.locator('.reservation-table-card-action').evaluate(button => {
      const launcher = document.querySelector('.feedback-launcher')
      const a = button.getBoundingClientRect(), b = launcher.getBoundingClientRect()
      window.scrollTo({ top: window.scrollY + (a.top + a.height / 2) - (b.top + b.height / 2), behavior: 'instant' })
    })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
  try {
    await c.open(route)
    const time = page.locator('.reservation-time-submit')
    await time.waitFor()
    await help.waitFor()
    const launcherAtTime = await help.boundingBox()
    await time.click()
    await cards.nth(5).waitFor()
    await cards.nth(1).locator('.table-panorama-entry').waitFor()
    check(await cards.count() === 6, 'Live-like availability shows all six cards')
    const first = await cards.first().locator('.reservation-table-card-action').boundingBox()
    const launcher = await help.boundingBox()
    check(launcher.x === launcherAtTime.x && launcher.width === 56 && launcher.height === 56, 'Help stays in its established bottom-right position')
    check(first.y >= 0 && first.y + first.height <= page.viewportSize().height, `${width}/${language}: first Select fits: ${JSON.stringify(first)}`)
    check(heavy(c).length === 0, 'Availability and launcher do not prefetch panorama bytes')
    for (const index of [1, 2, 3, 5]) {
      const card = cards.nth(index)
      await alignWithHelp(card)
      const select = card.locator('.reservation-table-card-action')
      const view = card.locator('.table-panorama-entry')
      const hit = await select.boundingBox(), fab = await help.boundingBox()
      if (mobile) check(hit.x + hit.width <= fab.x - 6, `${width}/${language} card ${index + 1}: Select intersects the help lane: Select ${JSON.stringify(hit)}, Help ${JSON.stringify(fab)}`)
      check(await actualHit(select), `${width}/${language} card ${index + 1}: the left, center and right of Select hit the button`)
      if (await view.count()) {
        const viewBox = await view.boundingBox()
        if (mobile) check(viewBox.x + viewBox.width <= fab.x - 6, '360 stays outside the help lane')
        check(await actualHit(view), '360 is separately pointer-accessible')
      }
      check(await actualHit(help), 'The launcher itself remains pointer-accessible')
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow after scrolling or wrapping the long name')
    }

    const second = cards.nth(1)
    await alignWithHelp(second)
    if (language === 'az' && mobile) {
      await page.screenshot({ path: path.join(output, `booking-help-${width}-${theme}.png`), animations: 'disabled' }); shots++
    }
    await help.click()
    const helpDialog = page.getByRole('dialog', { name: copy['ui.feedback.helpTitle'] })
    await helpDialog.waitFor()
    for (const [choice, destination] of [['contactAdmin', 'support'], ['contactRestaurant', 'restaurant']]) {
      await helpDialog.getByRole('button', { name: new RegExp(copy['ui.feedback.' + choice], 'i') }).click()
      check(await page.locator('.feedback-recipient strong').innerText() === copy['ui.feedback.' + destination], 'Help still opens the original destination form')
      await page.getByRole('button', { name: copy['ui.feedback.changeRecipient'], exact: true }).click()
    }
    await page.keyboard.press('Escape')
    await helpDialog.waitFor({ state: 'detached' })
    check(await help.evaluate(button => button === document.activeElement), 'Closing help with Escape restores focus')
    const view = second.locator('.table-panorama-entry')
    await alignWithHelp(second)
    await view.click()
    await page.locator('dialog.table-panorama-dialog .panorama-renderer canvas').waitFor()
    check(await page.locator('.reservation-booking-review').count() === 0, 'Opening 360 never chooses a table')
    await page.keyboard.press('Escape')
    await help.waitFor()
    await alignWithHelp(second)
    const selection = await second.locator('.reservation-table-card-action').boundingBox()
    await page.mouse.click(selection.x + selection.width - 5, selection.y + selection.height / 2)
    await page.locator('.reservation-booking-review').waitFor()
    check(new URL(page.url()).searchParams.get('reviewTable') === '2', 'Clicking the right edge of the second Select opens the correct inline review')
    check(c.state.requests.every(r => !(r.method === 'POST' && /\/reservations$|\/feedback(?:\/|$)/.test(r.path))), 'Preview and selecting a table do not create a reservation or feedback')
  } catch (error) {
    await page.screenshot({ path: path.join(output, `booking-help-failure-${width}-${theme}.png`), animations: 'disabled' }).catch(() => {})
    throw error
  } finally {
    await c.close()
  }
}
try {
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 390]) for (const theme of ['light', 'dark']) await bookingHelpClearance(width, language, theme)
  for (const theme of ['light', 'dark']) await bookingHelpClearance(393, 'az', theme)
  for (const width of [375, 414, 768]) await bookingHelpClearance(width, 'en', 'light')
  await bookingHelpClearance(1440, 'en', 'light')
  if (process.argv.includes('--reservation-help-only')) {
    console.log(`PASS ${checks} booking help clearance checks, ${shots} screenshots; mock API, real Chrome hit testing and WebGL`)
  } else {

  {
    const c = await setup(); await c.open(); await entry(c); await refreshSameSession(c)
    await (await entry(c)).click(); await c.page.locator('.panorama-directions button:not(:disabled)').first().waitFor({ timeout: 6000 })
    check(await c.page.locator('canvas').count() === 1 && writes(c).length === 0, 'Same-session refresh keeps public entry and real viewer usable')
    await c.page.keyboard.press('Escape'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); await refreshSameSession(c)
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await saved(c)
    check(!c.state.enabled && writes(c).length === 1, 'Same-session refresh keeps explicit admin mutation usable without reload'); await c.close()
  }
  {
    const c = await setup(); const held = c.hold((p, m) => m === 'GET' && /\/panorama\/1$/.test(p)); await c.open(); await (await entry(c)).click(); await held.started
    await refreshSameSession(c); held.releaseResolve(); await c.page.locator('.panorama-directions button:not(:disabled)').first().waitFor({ timeout: 6000 })
    check(await c.page.locator('canvas').count() === 1, 'Image started before same-session refresh still completes in its actual scope'); await c.page.keyboard.press('Escape'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); const held = c.hold((p, m) => m === 'GET' && p === '/api/v1/admin/restaurants/1/table-panoramas'); await c.open('/admin/tables?restaurantId=1'); await held.started
    await refreshSameSession(c); held.releaseResolve(); await pane(c)
    check(!await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).isDisabled(), 'Held initial context exits loading after same-session refresh'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); const held = c.hold((p, m) => m === 'PUT' && p.endsWith('/setting'))
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await held.started
    const original = (await pending(c))[0]; await refreshSameSession(c); check((await pending(c))[0] === original, 'Credential refresh never replaces pending UUID/body')
    held.releaseResolve(); await saved(c); check(writes(c).length === 1 && c.state.receipts.size === 1, 'Held mutation settles once across same-session refresh'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); c.state.drop = 'after'
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    const original = (await pending(c))[0]; await refreshSameSession(c); check((await pending(c))[0] === original, 'Unknown intent stays byte-identical after credential refresh')
    await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await saved(c)
    check(writes(c).length === 1 && c.state.requests.some(r => r.path.endsWith('/operations/' + JSON.parse(original).requestId)), 'Unknown recovery uses original receipt and never posts again'); await c.close()
  }
  {
    const c = await setup({ width: 320, language: 'az', theme: 'dark', prepare: s => { s.media.set(2, 2); s.versions.set(2, 1); s.longName = 'Pencere qarsisinda aile masasi' } })
    await c.open(); const card = c.page.locator('.profile-table-card').nth(1), button = card.locator('.table-panorama-entry')
    await button.waitFor()
    check(await card.locator('img, .profile-table-thumbnail, .table-panorama-photo').count() === 0, 'Panorama availability does not invent a thumbnail/fallback on a no-photo profile card')
    check(await button.evaluate(el => el.getBoundingClientRect().height >= 44 && el.scrollWidth <= el.clientWidth + 1), 'Inset mobile entry is touch-sized and fits the unchanged two-column grid')
    check(heavy(c).length === 0 && await card.locator('a').count() === 0, 'No prefetch or new table-selection navigation')
    await button.focus(); check(await button.evaluate(el => getComputedStyle(el).outlineStyle !== 'none'), 'Native keyboard entry has visible focus')
    await c.shot('profile-card-no-photo-320-dark')
    await button.press('Enter'); await c.page.locator('.panorama-directions button:not(:disabled)').first().waitFor()
    await c.page.keyboard.press('Escape')
    check(await button.evaluate(el => el === document.activeElement) && writes(c).length === 0, 'No-photo entry closes to the same button without a write')
    await c.close()
  }
  for (const options of [{ role: 0, language: 'en', width: 1440 }, { role: 5, language: 'az', width: 390, theme: 'dark' }, { role: 5, language: 'ru', width: 320 }]) {
    const c = await setup(options); await c.open(); const button = await entry(c)
    check(heavy(c).length === 0, 'No speculative library, core chunk or panorama read before entry'); await button.hover(); check(heavy(c).length === 0, 'Hover does not preload')
    const marker = await c.page.evaluate(() => window.__panoramaMarker), url = c.page.url()
    await view(c)
    check(await c.page.locator('.panorama-renderer canvas').count() === 1, 'One actual WebGL canvas')
    check(await c.page.evaluate(() => !window.__panoramaCsp.some(event => event.scheme === 'blob')), 'Actual shipped production CSP permits local Blob reads')
    const renderer = c.page.locator('.panorama-renderer'), before = await renderer.screenshot()
    const pixels = PNG.sync.read(before).data, colors = new Set(); let lit = 0
    for (let i = 0; i < pixels.length; i += 64) { const rgb = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]; colors.add(rgb); if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 90) lit++ }
    check(colors.size > 200 && lit > 200, 'Canvas screenshot has nonblank photographic pixel variation')
    const rect = await c.page.locator('.table-panorama-dialog').boundingBox(); check(rect.y >= 0 && rect.y + rect.height <= (options.width < 600 ? 844 : 1000) + 1, 'Modal fits the visible viewport')
    await c.page.getByRole('button', { name: c.t('right'), exact: true }).click(); const after = await renderer.screenshot()
    check(!before.equals(after), 'Direction button changes rendered panorama pixels')
    await renderer.focus(); await c.page.keyboard.press('ArrowUp'); const pitch = await renderer.screenshot(); check(!pitch.equals(after), 'Keyboard changes real panorama pixels')
    await c.page.getByRole('button', { name: c.t('zoomIn'), exact: true }).click(); check(!(await renderer.screenshot()).equals(pitch), 'Zoom changes real panorama pixels')
    const dragBefore = await renderer.screenshot(), box = await renderer.boundingBox(); await c.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await c.page.mouse.down(); await c.page.mouse.move(box.x + box.width / 2 + 75, box.y + box.height / 2, { steps: 8 }); await c.page.mouse.up(); check(!(await renderer.screenshot()).equals(dragBefore), 'Mouse drag changes real panorama pixels')
    if (options.width < 600) {
      const touchBefore = await renderer.screenshot(), cdp = await c.context.newCDPSession(c.page), x = box.x + box.width / 2, y = box.y + box.height / 2
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 65, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach()
      check(!(await renderer.screenshot()).equals(touchBefore), 'Emulated native touch drag changes panorama pixels')
    }
    const layout = await c.page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, groups: [...document.querySelectorAll('.panorama-controls')].map(e => { const r = e.getBoundingClientRect(); return { width: r.width, y: r.y } }), buttons: [...document.querySelectorAll('.panorama-controls button')].map(e => { const r = e.getBoundingClientRect(); return { width: r.width, height: r.height, border: getComputedStyle(e).borderWidth } }), urls: window.__blobURLs.size }))
    check(!layout.overflow && layout.buttons.length === 6 && layout.buttons.every(b => b.border === '0px'), 'Six borderless controls without viewport overflow')
    if (options.width < 600) { check(layout.buttons.every(b => b.width === 44 && b.height === 44), 'All mobile controls 44px'); check(layout.groups[0].width === 203 && layout.groups[1].width === 100, 'Approved capsule group widths'); check(options.width === 320 ? layout.groups[0].y < layout.groups[1].y : layout.groups[0].y === layout.groups[1].y, 'Whole groups wrap only on narrow screen') }
    check(layout.urls === 1 && writes(c).length === 0, 'One private Blob URL, no reservation/admin writes')
    for (let i = 0; i < 10; i++) await c.page.keyboard.press('Tab')
    check(await c.page.evaluate(() => Boolean(document.activeElement?.closest('.table-panorama-dialog'))), 'Native modal keeps keyboard focus inside')
    await c.shot(`viewer-${options.width}-${options.language}-${options.theme || 'light'}`)
    await c.page.keyboard.press('Escape'); await c.page.locator('.table-panorama-dialog').waitFor({ state: 'detached' })
    check(await c.page.evaluate(() => window.__blobURLs.size) === 0, 'Close releases Blob URL'); check(await button.evaluate(e => e === document.activeElement), 'Focus returns to exact entry')
    check(c.page.url() === url && await c.page.evaluate(() => window.__panoramaMarker === undefined ? false : window.__submits === 0 && window.__panoramaMarker === Number(window.__panoramaMarker)), 'No navigation or form submit')
    check(await c.page.evaluate(value => window.__panoramaMarker === value, marker), 'Same document context')
    await c.close()
  }
  {
    const c = await setup(); await c.open(); await entry(c)
    await c.page.evaluate(async () => { try { await fetch('https://panorama-csp-blocked.invalid/never-send', { credentials: 'omit' }) } catch { /* The shipped policy must block this before transport. */ } })
    await c.page.waitForFunction(() => window.__panoramaCsp.some(event => event.directive === 'connect-src' && event.scheme === 'https'))
    check(true, 'Adding local Blob support still blocks unrelated external connections'); await c.close()
  }
  for (const prepare of [s => { s.enabled = false }, s => { s.media.clear() }, s => { s.denied = true }]) {
    const c = await setup({ prepare }); await c.open(); await c.page.locator('.profile-table-name-row').first().waitFor(); check(await c.page.locator('.table-panorama-entry').count() === 0, 'Disabled/absent/failed metadata has no dead CTA'); check(heavy(c).length === 0, 'No heavy requests for unavailable feature'); await c.close()
  }
  {
    const c = await setup({ prepare: s => { s.failImage = true } }); await c.open(); await (await entry(c)).click(); await c.page.getByText(c.t('loadFailed'), { exact: true }).waitFor(); check(writes(c).length === 0, 'Image failure does not write'); c.state.failImage = false; await c.page.getByRole('button', { name: c.t('retry'), exact: true }).click(); await c.page.locator('.panorama-directions button:not(:disabled)').first().waitFor(); await c.page.getByRole('button', { name: c.t('close'), exact: true }).click(); await c.close()
  }
  {
    const c = await setup(); await c.open('/restaurants/1/tables?reservedAt=2027-01-10T14%3A00%3A00Z&peopleCount=2'); await c.page.locator('.reservation-table-card').first().waitFor()
    check(await c.page.locator('button button').count() === 0, 'Reservation cards contain no nested buttons'); const url = c.page.url(), initial = writes(c).length
    await view(c); await c.page.keyboard.press('Escape'); check(c.page.url() === url && writes(c).length === initial, '360 view preserves date/guest URL and sends no booking write')
    check(await c.page.locator('.reservation-booking-review').count() === 0, 'View never selects the table')
    await c.page.locator('.reservation-table-card-action').first().click()
    await c.page.locator('.reservation-booking-review').waitFor()
    check(await c.page.getByRole('dialog').count() === 0, 'Separate selection button opens the inline booking review')
    await c.close()
  }
  {
    const c = await setup(); const held = c.hold((p, m) => m === 'GET' && /\/panorama\/1$/.test(p)); await c.open(); await (await entry(c)).click(); await held.started; await c.go('/restaurants/2'); held.releaseResolve(); await c.page.getByRole('heading', { name: 'Synthetic restaurant', exact: true }).waitFor(); check(await c.page.locator('.table-panorama-dialog').count() === 0, 'Context change closes loading viewer'); check(await c.page.evaluate(() => window.__blobURLs.size) === 0, 'Late old context does not create Blob URL'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); check(await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).isChecked(), 'Admin sees authoritative setting')
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await saved(c); check(!c.state.enabled && c.state.media.has(1), 'Disable keeps per-table media')
    await view(c); await c.page.keyboard.press('Escape'); check(c.state.enabled === false, 'Admin can preview stored disabled panorama')
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await saved(c); check(c.state.enabled && c.state.media.size === 1, 'Reenable restores same files')
    const row = c.page.locator('.panorama-table-row').filter({ hasText: 'Window table 2' }); await row.getByRole('button', { name: c.t('add'), exact: true }).click(); await row.locator('input[type=file]').setInputFiles('scripts/fixtures/table-panorama/restaurant-panorama.jpg'); await row.getByRole('button', { name: c.t('save'), exact: true }).waitFor({ state: 'visible' }); await c.page.waitForFunction(() => !document.querySelectorAll('.panorama-file-editor button')[1]?.disabled)
    await row.getByRole('button', { name: c.t('save'), exact: true }).click(); await saved(c); check(c.state.media.has(2) && c.state.media.get(1) === 1, 'Save attaches only selected table, other table intact')
    const upload = writes(c).find(r => r.path.endsWith('/file/upload')); check(upload?.body.includes('FileTypeId') && upload.body.includes('9'), 'Existing singular file upload uses actual type9')
    await row.getByRole('button', { name: c.t('delete'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await saved(c); check(!c.state.media.has(2) && c.state.media.has(1), 'Explicit delete only affects selected table')
    await c.shot('admin-1440'); await c.close()
  }
  {
    const c = await setup({ role: 1, prepare: s => { s.empty = true; s.enabled = false } }); await c.open('/admin/tables?restaurantId=1'); await pane(c); await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await saved(c); check(c.state.enabled, 'Empty restaurant can be enabled without fabricated files'); await c.close()
  }
  {
    const c = await setup({ role: 3, width: 390, theme: 'dark', prepare: s => { s.enabled = false } }); await c.open('/admin/tables?restaurantId=1'); await pane(c); check(await c.page.locator('.panorama-management input, .panorama-file-editor, .panorama-management button[title="Delete panorama"]').count() === 0, 'Own manager has no new write controls in DOM'); await view(c); await c.page.keyboard.press('Escape'); check(writes(c).length === 0, 'Manager preview only'); await c.shot('manager-390-dark'); await c.close()
  }
  {
    const c = await setup({ role: 2 }); await c.open('/admin/tables?restaurantId=1'); await c.page.locator('.admin-page').waitFor(); check(await c.page.locator('.panorama-management').count() === 0, 'Owner receives no new panorama grant'); check(!c.state.requests.some(r => r.path.includes('table-panoramas')), 'Owner makes no private panorama read'); await c.close()
  }
  for (const [language, theme, width] of [['az', 'dark', 320], ['ru', 'light', 390]]) {
    const c = await setup({ role: 1, language, theme, width, prepare: s => { s.longName = 'Uzun masa adı — Большой стол у панорамного окна' } }); await c.open('/admin/tables?restaurantId=1'); await pane(c)
    const paneRect = await c.page.locator('.panorama-management').boundingBox(); check(paneRect.width <= width, 'Management pane fits mobile width')
    check(await c.page.locator('.panorama-management').evaluate(e => e.scrollWidth <= e.clientWidth), 'Long translated context has no horizontal overflow'); await c.shot(`admin-${width}-${language}-${theme}`); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c)
    const row = c.page.locator('.panorama-table-row').filter({ hasText: 'Window table 2' }); await row.getByRole('button', { name: c.t('add'), exact: true }).click()
    await row.locator('input[type=file]').setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }); await row.getByText(c.t('invalidFile'), { exact: true }).waitFor(); check(await row.getByRole('button', { name: c.t('save'), exact: true }).isDisabled(), 'Unsupported selected file cannot save'); check(writes(c).length === 0, 'Invalid local file sends no upload or table write')
    c.state.uploadFailure = true; await row.locator('input[type=file]').setInputFiles('scripts/fixtures/table-panorama/restaurant-panorama.jpg'); await row.getByRole('button', { name: c.t('save'), exact: true }).click(); await row.getByText(c.t('uploadUnknown'), { exact: true }).waitFor()
    check(writes(c).length === 1 && writes(c)[0].path === '/api/v1/file/upload', 'Unknown upload never sends table PUT'); check((await pending(c)).length === 0 && !c.state.media.has(2), 'Unknown artifact is not a table mutation'); check(await row.locator('input[type=file]').evaluate(e => e.files.length === 1), 'Upload failure preserves selected local file'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); c.state.fail = 'TablePanoramaChanged'
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor(); const original = (await pending(c))[0]
    c.state.denied = true; await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor(); check((await pending(c))[0] === original && writes(c).length === 1, 'Denied receipt lookup preserves exact intent without extra writes')
    c.state.denied = false; await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('reviewDraft'), exact: true }).waitFor(); check((await pending(c))[0] === original, 'Definite missing receipt does not silently discard draft')
    await c.page.getByRole('button', { name: c.t('reviewDraft'), exact: true }).click(); check((await pending(c)).length === 0 && c.state.enabled, 'Explicit review releases only missing intent; rejected toggle did not apply'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); const held = c.hold((p, m) => p.endsWith('/setting') && m === 'PUT')
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).dblclick(); await held.started; const original = (await pending(c))[0]
    await c.go('/restaurants/2'); held.releaseResolve(); await c.page.getByRole('heading', { name: 'Synthetic restaurant', exact: true }).waitFor(); check(writes(c).length === 1 && (await pending(c))[0] === original, 'Double click sends once; late old scope cannot clear intent'); check(await c.page.locator('.panorama-management').count() === 0, 'No old private context in public route'); await c.close()
  }
  {
    const c = await setup(); await c.open(); await view(c); c.state.enabled = false; await c.page.evaluate(() => dispatchEvent(new Event('focus'))); await c.page.locator('.table-panorama-dialog').waitFor({ state: 'detached' }); check(await c.page.locator('.table-panorama-entry').count() === 0 && await c.page.evaluate(() => window.__blobURLs.size) === 0, 'Public flag refresh removes entry, closes viewer and releases media'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c)
    await c.page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) { if (key.startsWith('ecafe.panorama.v1:')) throw Error('Synthetic storage failure'); return set.call(this, key, value) } })
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await c.page.getByText(c.t('storageUnavailable'), { exact: true }).waitFor(); check(writes(c).length === 0, 'Unavailable recovery storage blocks write before transport'); await c.close()
  }
  {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); const held = c.hold((p, m) => p.endsWith('/setting') && m === 'PUT')
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await held.started
    const newer = await c.page.evaluate(() => { const key = Object.keys(sessionStorage).find(k => k.startsWith('ecafe.panorama.v1:')), value = JSON.parse(sessionStorage.getItem(key)); value.requestId = crypto.randomUUID(); value.enabled = true; sessionStorage.setItem(key, JSON.stringify(value)); return JSON.stringify(value) })
    held.releaseResolve(); await c.page.getByText(c.t('storageUnavailable'), { exact: true }).waitFor(); check((await pending(c))[0] === newer && writes(c).length === 1, 'Late receipt cannot clear or send a newer stored intent'); await c.close()
  }
  for (const drop of ['before', 'after']) {
    const c = await setup({ role: 1 }); await c.open('/admin/tables?restaurantId=1'); await pane(c); c.state.drop = drop
    await c.page.getByRole('switch', { name: c.t('setting'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('confirm'), exact: true }).click(); await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor(); const original = (await pending(c))[0]; check(Boolean(original), 'Unknown operation stored before transport')
    await c.page.reload(); await pane(c); check((await pending(c))[0] === original, 'Reload preserves exact UUID/body'); check(writes(c).length === 1, 'Reload never automatically retries write')
    await c.page.getByRole('button', { name: c.t('checkResult'), exact: true }).click()
    if (drop === 'before') { await c.page.getByRole('button', { name: c.t('retrySame'), exact: true }).waitFor(); await c.page.getByRole('button', { name: c.t('retrySame'), exact: true }).click() }
    await saved(c); check(c.state.settingVersion === 2 && c.state.receipts.size === 1, 'Recovery applies once')
    const bodies = writes(c).map(r => JSON.parse(r.body)); check(bodies.every(b => b.requestId === JSON.parse(original).requestId && b.expectedVersion === 1), 'Recovery never changes UUID or expected version'); await c.close()
  }
  console.log(`PASS ${checks} built-app mocked API checks, ${shots} screenshots, actual Chrome/Pannellum WebGL. No real API/DB/device/provider claim.`)
  }
} catch (error) { if (active && !active.page.isClosed()) { await active.page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {}); console.error((await active.page.locator('body').innerText()).slice(-7000)) }; throw error }
finally { await browser.close() }
