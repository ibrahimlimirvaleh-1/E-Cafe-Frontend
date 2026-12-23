import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { paymentFixture } from './payments-reports-fixture.mjs'

const manifestPath = path.resolve(process.env.PAYMENTS_BRIDGE_MANIFEST || '')
assert.ok(process.env.PAYMENTS_BRIDGE_MANIFEST, 'Explicit isolated bridge manifest is required')
const manifest = JSON.parse(fs.readFileSync(manifestPath)), api = new URL(manifest.apiUrl)
assert.equal(manifest.isolated, true)
assert.match(manifest.runId, /^[a-f0-9]{32}$/)
assert.match(manifest.databaseName, /^ecafe_native_auth_[a-f0-9]{32}$/)
assert.equal(api.hostname, '127.0.0.1'); assert.equal(api.protocol, 'http:'); assert.ok(Number(api.port) > 0)
const probe = await (await fetch(new URL('/__ecafe_settlement__/fixture', api))).json()
assert.equal(probe.runId, manifest.runId); assert.equal(probe.isolated, true); assert.equal(probe.databaseName, manifest.databaseName)
assert.equal(probe.restaurantId, 1001); assert.equal(probe.tableSessionId, 1001); assert.equal(probe.initialBill, '100.00')
assert.equal(path.dirname(path.resolve(manifest.doneFile)), path.dirname(manifestPath))
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59974', dist = path.resolve('dist'), shell = paymentFixture(4, 'en'), wires = [], errors = []
const actor = probe.actors.waiter, baseProfile = shell.profile(), profile = { ...baseProfile, userId: String(actor.userId), restaurantId: 1001, profiles: [{ restaurantId: 1001, restaurantName: 'Isolated PG fixture', roleId: 4, roleName: 'Waiter', isActive: true }] }
const token = 'fixture.' + Buffer.from(JSON.stringify({ ...profile, roleId: '4', restaurantRoles: ['1001:4'], sessionId: 'real-bridge-synthetic-session', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.fixture'
const json = data => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
await context.addInitScript(() => { localStorage.setItem('ecafe.language', 'en'); localStorage.setItem('ecafe.activeProfile.1004', '1001:4') })
await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('protocol')) socket.send('{}\x1e') }))
let writes = 0, checks = 0
const check = (a, b, label) => { assert.deepEqual(a, b, label); checks++ }
await context.route('**/*', async route => {
  const req = route.request(), url = new URL(req.url()), p = url.pathname
  if (url.origin !== origin) return route.abort()
  const root = '/api/v1/table-sessions/1001/bill'
  if (p.startsWith(root)) {
    const allowed = req.method() === 'GET' && (p === root || p === root + '/manual-payments' || /^\/api\/v1\/table-sessions\/1001\/bill\/manual-payments\/requests\/[a-f0-9-]+$/.test(p)) || req.method() === 'POST' && p === root + '/manual-payments'
    assert.equal(allowed, true, 'No other real business endpoints/methods may be forwarded')
    const headers = { 'Content-Type': 'application/json', 'X-Ecafe-Test-Run': manifest.runId, 'X-Ecafe-Test-Actor': 'waiter', 'X-Active-Restaurant-Id': '1001', 'X-Active-Role-Id': '4' }
    const response = await fetch(new URL(p + url.search, api), { method: req.method(), headers, body: req.method() === 'POST' ? req.postData() : undefined, redirect: 'manual' })
    const body = await response.text(); wires.push({ method: req.method(), path: p, query: url.search, requestBody: req.postData(), status: response.status, responseBody: body })
    if (req.method() === 'POST' && ++writes === 2) return route.abort()
    return route.fulfill({ status: response.status, body, contentType: response.headers.get('Content-Type') || 'application/json' })
  }
  if (p === '/api/v1/user/refresh') return route.fulfill(json({ accessToken: token }))
  if (p === '/api/v1/profile') return route.fulfill(json(profile))
  if (p.endsWith('/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'bridge', connectionToken: 'bridge', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
  const rewritten = new URL(url); rewritten.pathname = p.replace('/restaurants/1001/', '/restaurants/1/').replace('/sessions/1001/', '/sessions/21/').replace('/table-sessions/mine/1001', '/table-sessions/mine/21').replace('/table-sessions/1001/orders', '/table-sessions/21/orders')
  const fake = await shell.respond({ url: rewritten.href, method: req.method(), body: req.postData() || '', headers: req.headers() })
  if (fake) {
    if (p.includes('/table-sessions/mine/1001')) { const value = JSON.parse(fake.body); value.data = { ...value.data, id: 1001, restaurantId: 1001, tableId: 1001 }; return route.fulfill({ ...fake, body: JSON.stringify(value) }) }
    return route.fulfill(fake)
  }
  const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
  return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream' })
})
const page = await context.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', error => errors.push(error.message))
const copy = JSON.parse(fs.readFileSync('docs/payments-reports-ui-messages.json')).en, t = key => copy['ui.paymentsReports.' + key]
const panel = page.locator('.payments-v2-panel'), form = panel.locator('form')
let passed = false
try {
  await page.goto(origin + '/waiter/restaurants/1001/sessions/1001/orders?tab=bill'); await form.waitFor()
  await form.getByRole('radio', { name: t('split'), exact: true }).check(); await form.getByLabel(t('cashPortion'), { exact: true }).fill('30'); await form.getByLabel(t('cashReceived'), { exact: true }).fill('50'); await form.getByLabel(t('cashConfirmed'), { exact: true }).check()
  await form.locator('button[type=submit]').click(); await panel.getByText(t('saved'), { exact: false }).waitFor()
  check(writes, 1); const first = JSON.parse(wires.find(row => row.method === 'POST').requestBody)
  check([first.cashAmount, first.cardAmount, first.cashReceivedAmount], ['30.00', '0.00', '50.00'])
  const current = () => wires.filter(row => row.path.endsWith('/manual-payments') && row.method === 'GET' && row.status === 200).at(-1)
  const data = row => { const value = JSON.parse(row.responseBody); return value.data ?? value }
  check(data(current()).remainingAmount, '70.00'); check(data(current()).payments[0].changeAmount, '20.00')
  check(data(current()).payments[0].recordedByUserId, 1004)
  await form.getByRole('radio', { name: t('card'), exact: true }).check(); await form.getByLabel(t('posConfirmed'), { exact: true }).check(); await form.locator('button[type=submit]').click()
  await panel.getByText(t('unknown'), { exact: true }).waitFor(); check(writes, 2)
  const second = JSON.parse(wires.filter(row => row.method === 'POST')[1].requestBody)
  check([second.cashAmount, second.cardAmount, second.cashReceivedAmount], ['0.00', '70.00', null]); check(second.requestId !== first.requestId, true)
  await page.reload(); await panel.getByRole('button', { name: t('checkResult'), exact: true }).click(); await panel.getByText(t('saved'), { exact: false }).waitFor()
  check(writes, 2, 'Lost real HTTP response/reload recovers by GET, no extra payment')
  check(data(current()).remainingAmount, '0.00'); check(data(current()).payments.length, 2)
  check(wires.some(row => row.path.endsWith('/requests/' + second.requestId) && row.status === 200), true)
  check(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('ecafe.manual-payment.v1:'))), [])
  check(errors, []); check(wires.every(row => row.status === 200), true)
  passed = true
  console.log(`PASS ${checks} compiled-browser / actual MVC+service+PG checks; only shell/login synthetic; no bank/provider/live data`)
} catch (error) { console.error(await page.locator('body').innerText()); console.error(wires); throw error }
finally {
  fs.writeFileSync(path.join(path.dirname(manifestPath), 'browser-proof.json'), JSON.stringify({ runId: manifest.runId, passed, checks, wires, proofBoundary: 'Actual manual payment MVC/services/PostgreSQL; synthetic identity and app shell; no provider or production' }, null, 2))
  fs.writeFileSync(manifest.doneFile, JSON.stringify({ runId: manifest.runId, passed, checks }))
  await browser.close()
}
