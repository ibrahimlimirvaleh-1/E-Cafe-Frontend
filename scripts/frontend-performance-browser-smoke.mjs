import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
import { holidayFixtureState, holidayResponse } from './holiday-appearance-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const dist = path.resolve('dist'), origin = 'http://127.0.0.1:59987', output = path.resolve(process.env.PERFORMANCE_OUTPUT || 'dist/frontend-performance')
fs.mkdirSync(output, { recursive: true })
let checks = 0, screenshots = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }, deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
{
  const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export {ChunkBoundary} from './src/shared/routing/ChunkBoundary'; export {RouteChunkError} from './src/shared/routing/RouteChunkError'" }, bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text
  const module = { exports: {} }
  new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
  const { ChunkBoundary, RouteChunkError } = module.exports, retry = () => {}, boundary = new ChunkBoundary({ children: 'existing page', retry })
  check(boundary.render(), 'existing page', 'No-error boundary preserves its children')
  const businessError = new Error('Synthetic business render error'); boundary.state = { error: businessError }
  assert.throws(() => boundary.render(), error => error === businessError); checks++
  boundary.state = { error: new RouteChunkError() }
  check(boundary.render().props.retry, retry, 'Only a chunk error renders the manual recovery surface')
}
async function fixture({ route = '/restaurants/1', role = 5, failChunk = false } = {}) {
  const state = holidayFixtureState(), holds = [], requests = [], errors = []; state.role = role; state.menuVersion = 1; state.failChunk = failChunk
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(() => { if (!localStorage.getItem('ecafe.language')) localStorage.setItem('ecafe.language', 'az') })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname, lang = req.headers()['accept-language']?.split('-')[0] || 'az'
    requests.push({ path: p, method: req.method(), lang })
    if (url.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      let result
      const tables = p.match(/^\/api\/v1\/public\/restaurants\/(\d+)\/tables$/), menu = p.match(/^\/api\/v1\/public\/restaurants\/(\d+)\/menu$/)
      if (tables) result = { status: 200, data: [{ id: Number(tables[1]) * 100, restaurantId: Number(tables[1]), name: `T${tables[1]}-${lang}`, tableNo: 1, capacity: 2, isActive: true, isPublic: true, isEmpty: true }] }
      else if (menu) result = { status: 200, data: [{ id: 51, name: `C${menu[1]}-${lang}`, items: [{ id: 501, name: `M${menu[1]}-${lang}-v${state.menuVersion}`, price: 7, isActive: true, isAvailable: true, fileUrl: '/fixture-restaurant.png' }] }] }
      else result = holidayResponse(state, url, req.method(), req.postData() ? req.postDataJSON() : null, req.headers())
      if (state.failProfile && /^\/api\/v1\/public\/restaurants\/\d+$/.test(p)) result = { status: 503, code: 'Unavailable' }
      const hold = holds.find(h => !h.used && h.match(p, req)); if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      return route.fulfill({ status: result.status, contentType: 'application/json', body: result.status === 204 ? '' : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic test response' } : { data: result.data }) }).catch(() => {})
    }
    if (state.failChunk && /RestaurantProfilePage-.*\.js$/.test(p)) return route.fulfill({ status: 404 })
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + route)
  return { page, context, state, requests, hold(match) { const h = { match, started: deferred(), release: deferred(), used: false }; holds.push(h); return h }, async close() { holds.forEach(h => h.release.resolve()); await context.close(); check(errors, []) } }
}
async function language(page, lang) { await page.locator('.language-switcher-trigger').click(); await page.locator(`.language-switcher-option[lang="${lang}"]`).click() }
async function navigate(page, to) { await page.evaluate(to => { history.pushState({ ...history.state, key: crypto.randomUUID() }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) }, to) }
async function capture(f, name) { if (name.startsWith('profile-menu')) await f.page.locator('.restaurant-profile-navigation').evaluate(node => node.scrollIntoView({ block: 'start' })); check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); await f.page.screenshot({ path: path.join(output, name + '.png') }); screenshots++ }
try {
  {
    const f = await fixture(), calls = (suffix, lang = 'az') => f.requests.filter(r => r.path.startsWith('/api/') && r.path.endsWith(suffix) && r.lang === lang).length
    await f.page.getByText('T1-az', { exact: true }).waitFor()
    check(calls('/1/menu'), 0, 'Initial profile does not load inactive menu')
    check(calls('/1/tables'), 1); check(calls('/restaurants/1'), 1)
    check(f.requests.some(r => /AdminDashboardPage|KitchenBoardPage|WaiterDashboardPage/.test(r.path)), false, 'Public profile does not download staff page chunks')
    await capture(f, 'profile-desktop')
    const buttons = f.page.locator('.restaurant-profile-navigation button')
    check(await buttons.nth(1).locator('span').textContent(), '\u2014', 'Unloaded count is unknown, not fake zero')
    await buttons.nth(1).click(); await f.page.getByText('M1-az-v1', { exact: true }).waitFor(); check(calls('/1/menu'), 1)
    await buttons.nth(0).click(); await f.page.getByText('T1-az', { exact: true }).waitFor(); await buttons.nth(1).click(); await f.page.getByText('M1-az-v1', { exact: true }).waitFor(); check(calls('/1/menu'), 1); check(calls('/1/tables'), 1)
    const stale = f.hold((p, r) => p.endsWith('/1/menu') && r.headers()['accept-language'] === 'en')
    await language(f.page, 'en'); await stale.started.promise
    check(await f.page.getByText('M1-az-v1', { exact: true }).count(), 0, 'Old language rows disappear immediately')
    await language(f.page, 'ru'); await f.page.getByText('M1-ru-v1', { exact: true }).waitFor(); f.state.menuVersion = 2
    await language(f.page, 'en'); await f.page.getByText('M1-en-v2', { exact: true }).waitFor(); stale.release.resolve(); await f.page.waitForTimeout(100)
    check(await f.page.getByText('M1-en-v1', { exact: true }).count(), 0, 'Locale ABA rejects stale completion')
    check(calls('/1/tables', 'en'), 0, 'Changing locale on menu does not eagerly request the other panel')
    await f.page.setViewportSize({ width: 320, height: 1000 }); await capture(f, 'profile-menu-mobile')
    await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(f, 'profile-menu-mobile-dark')
    await navigate(f.page, '/restaurants/2'); await f.page.getByText('T2-en', { exact: true }).waitFor(); check(await f.page.getByText('M1-en-v2', { exact: true }).count(), 0); check(calls('/2/menu', 'en'), 0)
    await f.page.goBack(); await f.page.getByText('M1-en-v2', { exact: true }).waitFor(); await f.page.reload(); await f.page.getByText('T1-en', { exact: true }).waitFor()
    await f.close()
  }
  {
    const f = await fixture({ route: '/' }); await f.page.locator('.restaurant-card').first().waitFor(); f.state.failProfile = true
    await navigate(f.page, '/restaurants/1'); await f.page.locator('main [role=alert]').waitFor()
    check(await f.page.locator('#restaurant-profile-title').count(), 0, 'Failed required detail is not replaced by a mock restaurant')
    const before = f.requests.filter(r => r.path.endsWith('/1/tables')).length
    f.state.failProfile = false; await f.page.locator('main [role=alert] button').click(); await f.page.getByText('T1-az', { exact: true }).waitFor()
    check(f.requests.filter(r => r.path.endsWith('/1/tables')).length, before, 'Detail retry does not refetch the successful panel')
    await f.close()
  }
  {
    const f = await fixture({ failChunk: true });
    try { await f.page.locator('.route-load-state[role=alert]').waitFor() }
    catch (error) { fs.writeFileSync(path.join(output, 'chunk-diagnostic.json'), JSON.stringify({ text: await f.page.locator('body').innerText(), requests: f.requests }, null, 2)); throw error }
    check(await f.page.locator('#restaurant-profile-title').count(), 0)
    check(f.requests.filter(r => r.path.startsWith('/api/') && r.method === 'POST' && !r.path.endsWith('/user/refresh')), [], 'Chunk failure never repeats a business action')
    await f.page.locator('.route-load-state button').first().click()
    await f.page.locator('.route-load-state[role=alert]').waitFor()
    check(f.requests.filter(r => r.path.startsWith('/api/') && r.method === 'POST' && !r.path.endsWith('/user/refresh')), [], 'Manual chunk retry does not replay a business action')
    await capture(f, 'chunk-failure')
    f.state.failChunk = false
    await f.page.locator('.route-load-state button').last().click(); await f.page.getByText('T1-az', { exact: true }).waitFor(); check(await f.page.locator('.route-load-state[role=alert]').count(), 0)
    await f.close()
  }
  {
    const f = await fixture({ role: 3, route: '/admin/appearance/holiday' }); await f.page.waitForTimeout(200)
    check(f.requests.some(r => /HolidayAppearancePage-.*\.js$/.test(r.path)), false, 'Role guard runs before privileged chunk is requested')
    check(f.state.holidayCalls.some(r => r.path.includes('/platform/')), false)
    await f.close()
  }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, screenshots, boundary: 'Actual built React app with local synthetic API; no real backend or mutation' }, null, 2))
  console.log(`PASS ${checks} lazy/deep-link/chunk-failure/profile-panel/locale-ABA browser checks; ${screenshots} screenshots`)
} finally { await browser.close() }
