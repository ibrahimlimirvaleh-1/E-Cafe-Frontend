import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({
  headless: true, executablePath: process.env.CHROME_PATH || undefined,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const origin = 'http://127.0.0.1:59988'
const dist = path.resolve('dist')
const output = path.resolve(process.env.FLOOR_PLAN_OUTPUT || 'node_modules/.tmp/floor-plan-proof')
const rasterizer = await browser.newPage()
const media = Buffer.from(await rasterizer.evaluate(async source => {
  const image = new Image()
  image.src = 'data:image/svg+xml,' + encodeURIComponent(source)
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d').drawImage(image, 0, 0)
  return canvas.toDataURL('image/png').split(',')[1]
}, fs.readFileSync('scripts/fixtures/floor-plan/diagram.svg', 'utf8')), 'base64')
await rasterizer.close()
const csp = fs.readFileSync('nginx.prod.conf', 'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1]
assert.ok(csp)
fs.mkdirSync(output, { recursive: true })
const booking = '/restaurants/1/tables?reservedAt=2027-01-10T14%3A00%3A00Z&peopleCount=2'
const point = { tableId: 1, tableNo: 1, capacity: 4, x: .25, y: .45 }
let checks = 0
const check = (value, message) => { assert.ok(value, message); checks++ }

async function setup(role, { width = 1440, theme = 'light', enabled = true, language = 'en', bookingName } = {}) {
  const fixture = panoramaFixture(role, language)
  const state = { version: 1, points: [point], enabled, hasPlan: true, requests: [], drop: false, receipts: new Map() }
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 960 }, hasTouch: width < 600 })
  await context.addInitScript(({ role, theme, language, bookingName }) => {
    localStorage.setItem('ecafe.language', language)
    localStorage.setItem('ecafe.theme', theme)
    if (role === 3) localStorage.setItem('ecafe.activeProfile.42', '1:3')
    if (bookingName && location.pathname === '/restaurants/1/tables') {
      history.replaceState({ ...history.state, usr: { restaurantName: bookingName } }, '', location.href)
    }
  }, { role, theme, language, bookingName })
  const page = await context.newPage(), errors = [], resourceUrls = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => resourceUrls.push(request.url()))
  await page.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('"protocol"')) socket.send('{}\x1e') }))
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method(), body = request.postData() || ''
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/api/')) state.requests.push({ path: url.pathname, method, body, headers: request.headers() })
    if (url.pathname === '/hubs/user-events/negotiate') return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'floor', connectionToken: 'floor', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    const json = data => route.fulfill({ json: { success: true, statusCode: 200, message: '', data } })
    const failure = (status, code) => route.fulfill({ status, json: { code, message: 'Fixture error' } })
    if (/^\/api\/v1\/restaurant\/getById\/[12]$/.test(url.pathname)) return json({ id: Number(url.pathname.at(-1)), name: 'Test restaurant ' + url.pathname.at(-1), isActive: true, workingHours: [] })
    if (url.pathname.endsWith('/reservation-preselection')) return json({ restaurantId: 1, enabled: false, ready: true, canCreateSelection: false, existingSelectionSupported: true, unavailableReasonCode: null })
    const match = url.pathname.match(/^\/api\/v1\/(?:(public|admin)\/)?restaurants\/1\/floor-plan(.*)$/)
    if (match) {
      const audience = match[1] || 'manager', suffix = match[2], root = url.pathname.slice(0, url.pathname.length - suffix.length)
      if ((audience === 'admin' && role !== 1) || (audience === 'manager' && role !== 3)) return failure(403, 'AccessDenied')
      const picture = { imageUrl: (state.externalImage ? 'https://invalid.example' : '') + root + '/image/' + state.version, width: 700, height: 400, points: state.points }
      if (method === 'GET') {
        if (suffix.startsWith('/image/')) return state.hasPlan && suffix === '/image/' + state.version && (audience === 'manager' || state.enabled)
          ? route.fulfill({ status: 200, contentType: 'image/png', body: media, headers: { 'cache-control': 'private, no-store' } }) : failure(404, 'FloorPlanNotFound')
        if (suffix.startsWith('/operations/')) {
          if (state.holdLookup) {
            const hold = state.holdLookup
            state.holdLookup = null
            hold.started.resolve()
            await hold.release.promise
          }
          if (state.lookupError) return failure(...state.lookupError)
          const found = state.receipts.get(suffix.split('/').at(-1))
          return found ? json(found) : failure(404, 'FloorPlanRequestNotFound')
        }
        if (state.contextError) return failure(...state.contextError)
        const hasPlan = state.hasPlan
        if (audience === 'public') return json({ restaurantId: 1, plan: hasPlan && state.enabled ? picture : null })
        return json({ restaurantId: 1, enabled: state.enabled, version: state.version, hasPlan, canManage: audience === 'manager' && state.enabled, plan: hasPlan && audience === 'manager' ? picture : null })
      }
      if (audience === 'manager' && !state.enabled) return failure(409, 'FloorPlanDisabled')
      const input = suffix === '/image'
        ? { requestId: body.match(/name="requestId"\r\n\r\n([^\r]+)/)?.[1], expectedVersion: Number(body.match(/name="expectedVersion"\r\n\r\n(\d+)/)?.[1]) }
        : JSON.parse(body)
      if (state.receipts.has(input.requestId)) return json(state.receipts.get(input.requestId))
      if (!input.requestId || input.expectedVersion !== state.version) return failure(409, 'FloorPlanChanged')
      if (state.dropBefore) { state.dropBefore = false; return route.abort() }
      if (suffix === '/points' && state.pointsWriteError) return failure(...state.pointsWriteError)
      if (suffix === '/points' && input.points.some(point => point.tableId === state.inactiveTableId)) return failure(400, 'FloorPlanInvalid')
      if (suffix === '/setting') state.enabled = input.enabled
      else if (suffix === '/image') { state.hasPlan = true; state.points = [] }
      else if (suffix === '/points') state.points = input.points.map(item => ({ ...item, tableNo: item.tableId, capacity: 4 }))
      else if (method === 'DELETE') { state.hasPlan = false; state.points = [] }
      else return failure(404, 'FloorPlanNotFound')
      const receipt = { requestId: input.requestId, restaurantId: 1, version: ++state.version, enabled: state.enabled, hasPlan: state.hasPlan }
      state.receipts.set(input.requestId, receipt)
      if (state.drop) { state.drop = false; return route.abort() }
      return json(receipt)
    }
    const response = await fixture.respond({ url: url.href, method, body, headers: request.headers() })
    if (response?.abort) return route.abort()
    if (response) return route.fulfill(response)
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.abort()
    return route.fulfill({ path: file, headers: path.extname(file) === '.html' ? { 'content-security-policy': csp } : {} })
  })
  return { state, page, fixture, resourceUrls, open: route => page.goto(origin + route), async close() { check(!errors.length, errors.join('; ')); await context.close() } }
}

const appDialog = page => page.locator('.floor-plan-dialog[open]')
const confirm = page => page.locator('.floor-plan-confirm[open] .ui-button-primary').click()
const panel = page => page.locator('.floor-plan-management')
const writeRequests = state => state.requests.filter(request => /floor-plan/.test(request.path) && request.method !== 'GET')
const controls = c => ({
  setting: panel(c.page).getByRole('switch'),
  lookup: panel(c.page).getByRole('button', { name: 'Check result', exact: true }),
  retry: panel(c.page).getByRole('button', { name: 'Send the same operation again', exact: true }),
  discard: panel(c.page).getByRole('button', { name: 'Close unconfirmed request', exact: true }),
})
const pointer = page => page.evaluate(() => Object.entries(sessionStorage).find(([key]) => key.startsWith('ecafe.floorPlan.v1:')) ?? null)
const waitUnknown = c => panel(c.page).getByText('The result is unconfirmed. Check the same request.').waitFor()
const waitNotFound = c => panel(c.page).getByText('No result for this request yet.').waitFor()
const waitSaved = c => panel(c.page).getByText('Saved.', { exact: true }).waitFor()
const adminPath = '/admin/restaurants/1'
const managerPath = '/admin/tables?restaurantId=1'
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }

async function startAdminRecovery() {
  const c = await setup(1)
  await c.open(adminPath)
  c.state.dropBefore = true
  await controls(c).setting.click()
  await confirm(c.page)
  await waitUnknown(c)
  await c.page.reload()
  await controls(c).setting.waitFor()
  return c
}

async function startManagerRecovery(image = false) {
  const c = await setup(3)
  await c.open(managerPath)
  c.state[image ? 'dropBefore' : 'drop'] = true
  if (image) {
    await panel(c.page).locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: media })
    await panel(c.page).getByRole('button', { name: 'Save plan' }).click()
    await confirm(c.page)
  } else {
    await panel(c.page).getByRole('button', { name: 'Edit markers' }).click()
    await panel(c.page).getByRole('button', { name: 'Save markers' }).click()
  }
  await waitUnknown(c)
  if (!image) { c.state.enabled = false; c.state.version++ }
  await c.page.reload()
  await panel(c.page).getByText(image ? 'On' : 'Off', { exact: true }).waitFor()
  return c
}

async function recoveryTests() {
  const admin = await startAdminRecovery()
  const a = controls(admin)
  await a.lookup.click()
  await waitNotFound(admin)
  const manager = await startManagerRecovery()
  const m = controls(manager)
  if (process.env.FLOOR_PLAN_PROBE_BASELINE) {
    check(await a.setting.isDisabled() && await a.retry.count() === 0 && admin.state.version === 1 && writeRequests(admin.state).length === 1, 'Baseline: exact negative leaves admin blocked after reload')
    console.log('REPRO P2a: same UUID returns exact 404 and current version is unchanged, but the admin switch stays locked with no retry')
    check(await m.lookup.count() === 0 && manager.state.receipts.size === 1 && writeRequests(manager.state).length === 1, 'Baseline: feature off hides existing receipt lookup')
    console.log('REPRO P2b: manager receipt exists, but disable hides lookup')
    await admin.close()
    await manager.close()
    return
  }
  check(await a.retry.count() === 1 && await a.setting.isDisabled(), 'Loaded JSON allows only explicit same-intent retry')
  check(writeRequests(admin.state).length === 1, 'A lookup never resends the write')
  await a.retry.click()
  await waitSaved(admin)
  const [original, retry] = writeRequests(admin.state)
  check(retry.body === original.body && retry.path === original.path, 'Retry after reload uses the exact original UUID and body')
  check(admin.state.receipts.size === 1 && !admin.state.enabled && await pointer(admin.page) === null, 'One applied setting, pointer removed')
  await admin.close()

  const raced = await startAdminRecovery()
  await controls(raced).lookup.click()
  await waitNotFound(raced)
  const racedId = JSON.parse((await pointer(raced.page))[1]).requestId
  raced.state.receipts.set(racedId, { requestId: racedId, restaurantId: 1, version: 2, enabled: false, hasPlan: true })
  raced.state.version = 2
  raced.state.enabled = false
  await controls(raced).retry.click()
  await waitSaved(raced)
  check(writeRequests(raced.state).length === 1 && await pointer(raced.page) === null, 'A request applied after the first lookup is reconciled rather than resent')
  await raced.close()

  check(await panel(manager.page).getByRole('button', { name: /Replace plan|Edit markers|Delete plan/ }).count() === 0, 'Disabled manager has no write controls')
  await m.lookup.click()
  await waitSaved(manager)
  check(await pointer(manager.page) === null && writeRequests(manager.state).length === 1, 'Disabled manager reconciles the existing receipt without another write')
  check(await panel(manager.page).getByText('Off', { exact: true }).count() === 1, 'Fresh disabled context takes precedence over the earlier receipt')
  await manager.close()

  const denied = await startAdminRecovery()
  const d = controls(denied)
  const originalPointer = await pointer(denied.page)
  for (const error of [[404, 'FloorPlanNotFound'], [401, 'SessionInvalid'], [403, 'AccessDenied']]) {
    denied.state.lookupError = error
    await d.lookup.click()
    await waitUnknown(denied)
    check(await d.retry.count() === 0 && await d.discard.count() === 0 && await d.setting.isDisabled(), 'Generic 404 and permission errors cannot authorize replay or discard')
    check((await pointer(denied.page))[1] === originalPointer[1], 'Lookup denial keeps the original pointer')
  }
  denied.state.lookupError = null
  denied.state.contextError = [500, 'Unavailable']
  await d.lookup.click()
  await waitUnknown(denied)
  check(await d.retry.count() === 0 && await d.discard.count() === 0 && (await pointer(denied.page))[1] === originalPointer[1], 'Exact negative plus failed current read keeps pending')
  denied.state.contextError = null
  denied.state.version++
  await d.lookup.click()
  await panel(denied.page).getByText('The plan version changed. The original request is kept because its result is unconfirmed.').waitFor()
  check(await d.retry.count() === 0 && await d.discard.count() === 0 && writeRequests(denied.state).length === 1, 'Changed version does not rebase or clear the old intent')
  await denied.close()

  const readFailed = await startManagerRecovery()
  const savedPointer = await pointer(readFailed.page)
  readFailed.state.contextError = [500, 'Unavailable']
  await controls(readFailed).lookup.click()
  await waitUnknown(readFailed)
  const acknowledged = JSON.parse((await pointer(readFailed.page))[1])
  check(acknowledged.requestId === JSON.parse(savedPointer[1]).requestId && acknowledged.appliedVersion === 2 &&
    !await panel(readFailed.page).getByText('Saved.', { exact: true }).count(), 'An applied historical receipt and failed fresh context stay pending under the same UUID')
  readFailed.state.contextError = null
  const historical = readFailed.state.receipts.get(acknowledged.requestId)
  readFailed.state.receipts.delete(acknowledged.requestId)
  await readFailed.page.reload()
  await controls(readFailed).lookup.click()
  await waitUnknown(readFailed)
  check(await controls(readFailed).retry.count() === 0 && await controls(readFailed).discard.count() === 0 &&
    JSON.parse((await pointer(readFailed.page))[1]).requestId === acknowledged.requestId, 'A later negative response cannot override a receipt already observed')
  readFailed.state.receipts.set(acknowledged.requestId, historical)
  await controls(readFailed).lookup.click()
  await waitSaved(readFailed)
  check(await pointer(readFailed.page) === null && writeRequests(readFailed.state).length === 1, 'Fresh authorized read completes manager recovery after read failure')
  await readFailed.close()

  const binary = await startManagerRecovery(true)
  const b = controls(binary)
  const binaryPointer = await pointer(binary.page)
  const data = JSON.parse(binaryPointer[1])
  check(!data.intent && !binaryPointer[1].includes('plan.png'), 'A binary upload stores no image bytes or fabricated replay data')
  await b.lookup.click()
  await waitNotFound(binary)
  check(await b.discard.count() === 1 && await b.retry.count() === 0 && (await pointer(binary.page))[1] === binaryPointer[1], 'Negative receipt and current context only offer explicit acknowledgement')
  await b.discard.click()
  await binary.page.keyboard.press('Escape')
  check((await pointer(binary.page))[1] === binaryPointer[1], 'Cancelling close keeps the exact pointer')
  await b.discard.click()
  binary.state.contextError = [500, 'Unavailable']
  await confirm(binary.page)
  await waitUnknown(binary)
  check((await pointer(binary.page))[1] === binaryPointer[1], 'Acknowledgement rechecks both proofs and never clears after a read failure')
  binary.state.contextError = null
  await b.lookup.click()
  await waitNotFound(binary)
  await b.discard.click()
  await confirm(binary.page)
  await panel(binary.page).getByText('The unconfirmed request was closed. You can start a new operation.').waitFor()
  check(await pointer(binary.page) === null && writeRequests(binary.state).length === 1, 'Explicit close releases binary recovery without another write')
  check(await panel(binary.page).getByRole('button', { name: 'Replace plan' }).isEnabled(), 'Manager can deliberately start a fresh upload after closing')
  await binary.close()

  const late = await startAdminRecovery()
  const [key, oldRaw] = await pointer(late.page)
  const old = JSON.parse(oldRaw)
  late.state.receipts.set(old.requestId, { requestId: old.requestId, restaurantId: 1, version: 2, enabled: false, hasPlan: true })
  late.state.version = 2
  const hold = { started: deferred(), release: deferred() }
  late.state.holdLookup = hold
  await controls(late).lookup.click()
  await hold.started.promise
  const newer = JSON.stringify({ requestId: '64bfe5e7-40cd-4131-ba88-2db816001300', expectedVersion: 2 })
  await late.page.evaluate(([key, newer]) => sessionStorage.setItem(key, newer), [key, newer])
  hold.release.resolve()
  await waitUnknown(late)
  check((await pointer(late.page))[1] === newer && !await panel(late.page).getByText('Saved.', { exact: true }).count(), 'Late receipt cannot remove a newer stored operation')
  await late.close()

  const switched = await startAdminRecovery()
  const beforeSwitch = await pointer(switched.page)
  const inFlight = { started: deferred(), release: deferred() }
  switched.state.holdLookup = inFlight
  await controls(switched).lookup.click()
  await inFlight.started.promise
  await switched.page.evaluate(() => {
    history.pushState({}, '', '/admin/restaurants/2')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await switched.page.getByRole('heading', { name: 'Test restaurant 2', exact: true }).waitFor()
  inFlight.release.resolve()
  check((await pointer(switched.page))[1] === beforeSwitch[1] && await controls(switched).retry.count() === 0, 'Changing restaurant during lookup preserves the original restaurant pointer')
  await switched.close()
}

async function startRejectedPoints(pointsWriteError) {
  const c = await setup(3)
  await c.open(managerPath)
  c.state.dropBefore = true
  await panel(c.page).getByRole('button', { name: 'Edit markers' }).click()
  await panel(c.page).locator('.floor-plan-editor select').selectOption('2')
  await panel(c.page).getByRole('button', { name: 'Place marker' }).click()
  await panel(c.page).getByRole('button', { name: 'Save markers' }).click()
  await waitUnknown(c)
  await c.page.reload()
  const buttons = controls(c)
  await buttons.lookup.click()
  await waitNotFound(c)
  if (pointsWriteError) c.state.pointsWriteError = pointsWriteError
  else c.state.inactiveTableId = 2
  const replay = c.page.waitForResponse(res => res.url().endsWith('/floor-plan/points') && res.request().method() === 'PUT')
  await buttons.retry.click()
  const response = await replay
  check(response.status() === (pointsWriteError?.[0] ?? 400), 'Replay gets the expected server rejection')
  const [original, repeated] = writeRequests(c.state)
  check(repeated.body === original.body && JSON.parse(original.body).points.some(point => point.tableId === 2), 'Inactive-table replay is the exact original body and UUID')
  check(c.state.receipts.size === 0 && c.state.version === 1, 'The rejected replay applied nothing')
  return c
}

async function inactiveTableRecoveryTests() {
  const c = await startRejectedPoints()
  const buttons = controls(c)
  const rejected = panel(c.page).getByText('The server rejected these markers. You can check the result or close the request to edit the plan.', { exact: true })
  if (process.env.FLOOR_PLAN_PROBE_INACTIVE_BASELINE) {
    await waitUnknown(c)
    await buttons.lookup.click()
    await waitNotFound(c)
    check(await buttons.retry.count() === 1 && await buttons.discard.count() === 0 &&
      await panel(c.page).getByRole('button', { name: 'Edit markers' }).isDisabled(), 'Baseline: the invalid replay can only be retried indefinitely')
    console.log('REPRO P2: inactive table returns exact 400 FloorPlanInvalid; original UUID is retained but the editor stays locked with no close action')
    await c.close()
    return
  }
  await rejected.waitFor()
  const original = JSON.parse(writeRequests(c.state)[0].body)
  check(await buttons.discard.isEnabled() && await buttons.retry.count() === 0, 'Exact marker rejection offers guarded close, not another invalid retry')
  await c.page.reload()
  await buttons.lookup.click()
  await rejected.waitFor()
  const [, rejectedRaw] = await pointer(c.page)
  const kept = JSON.parse(rejectedRaw)
  check(kept.requestId === original.requestId && kept.expectedVersion === original.expectedVersion &&
    JSON.stringify(kept.intent.points.map(point => ({ ...point, tableId: Number(point.tableId) }))) === JSON.stringify(original.points), 'Rejection survives reload without changing the original intent')
  check(await panel(c.page).getByRole('button', { name: 'Edit markers' }).isDisabled(), 'Rejecting a replay does not itself unlock editing')
  for (const failure of [[404, 'FloorPlanNotFound'], [403, 'AccessDenied']]) {
    await buttons.discard.click()
    c.state.lookupError = failure
    await confirm(c.page)
    await waitUnknown(c)
    check((await pointer(c.page))[1] === rejectedRaw && await buttons.discard.count() === 0, 'Close with a generic 404 or permission denial preserves the rejected UUID')
    c.state.lookupError = null
    await buttons.lookup.click()
    await rejected.waitFor()
  }
  await buttons.discard.click()
  c.state.receipts.set(original.requestId, { requestId: original.requestId, restaurantId: 2, version: 1, enabled: true, hasPlan: true })
  await confirm(c.page)
  await waitUnknown(c)
  check((await pointer(c.page))[1] === rejectedRaw && await buttons.discard.count() === 0, 'Mismatched restaurant receipt cannot clear the rejected pointer')
  c.state.receipts.delete(original.requestId)
  await buttons.lookup.click()
  await rejected.waitFor()
  await buttons.discard.click()
  c.state.contextError = [500, 'Unavailable']
  await confirm(c.page)
  await waitUnknown(c)
  check((await pointer(c.page))[1] === rejectedRaw, 'Failed fresh read during confirmation keeps the rejected UUID')
  c.state.contextError = null
  await buttons.lookup.click()
  await rejected.waitFor()
  await buttons.discard.click()
  c.state.version++
  await confirm(c.page)
  await panel(c.page).getByText('The plan version changed. The original request is kept because its result is unconfirmed.').waitFor()
  check((await pointer(c.page))[1] === rejectedRaw && await buttons.discard.count() === 0, 'Changed version cannot unlock the marker editor')
  await c.close()

  const recovered = await startRejectedPoints()
  const r = controls(recovered)
  const recoveredId = JSON.parse(writeRequests(recovered.state)[0].body).requestId
  await r.discard.click()
  const checksBefore = recovered.state.requests.filter(request => request.path.includes('/operations/')).length
  await confirm(recovered.page)
  await panel(recovered.page).getByText('The unconfirmed request was closed. You can start a new operation.', { exact: true }).waitFor()
  check(recovered.state.requests.filter(request => request.path.includes('/operations/')).length === checksBefore + 1, 'Explicit close checks the same receipt again')
  check(await pointer(recovered.page) === null && writeRequests(recovered.state).length === 2, 'Closing does not create a replacement operation or replay the old one')
  await panel(recovered.page).getByRole('button', { name: 'Edit markers' }).click()
  await panel(recovered.page).getByRole('button', { name: 'Save markers' }).click()
  await waitSaved(recovered)
  const corrected = JSON.parse(writeRequests(recovered.state).at(-1).body)
  check(corrected.requestId !== recoveredId && corrected.points.every(point => point.tableId !== 2), 'A separate deliberate edit can omit the inactive table')
  await recovered.close()

  const later = await startRejectedPoints()
  const id = JSON.parse(writeRequests(later.state)[0].body).requestId
  later.state.version = 2
  later.state.receipts.set(id, { requestId: id, restaurantId: 1, version: 2, enabled: true, hasPlan: true })
  await controls(later).discard.click()
  await confirm(later.page)
  await waitSaved(later)
  check(await pointer(later.page) === null && writeRequests(later.state).length === 2, 'An authoritative receipt wins over a previously rejected replay')
  await later.close()

  const replaced = await startRejectedPoints()
  const [key] = await pointer(replaced.page)
  await controls(replaced).discard.click()
  const hold = { started: deferred(), release: deferred() }
  replaced.state.holdLookup = hold
  await confirm(replaced.page)
  await hold.started.promise
  const newer = JSON.stringify({ requestId: '64bfe5e7-40cd-4131-ba88-2db816001301', expectedVersion: 1 })
  await replaced.page.evaluate(([key, raw]) => sessionStorage.setItem(key, raw), [key, newer])
  hold.release.resolve()
  await waitUnknown(replaced)
  check((await pointer(replaced.page))[1] === newer && writeRequests(replaced.state).length === 2, 'Old confirmation cannot clear a newer stored pointer')
  await replaced.close()

  for (const failure of [[400, 'OtherValidationError'], [401, 'SessionInvalid'], [403, 'AccessDenied']]) {
    const negative = await startRejectedPoints(failure)
    await waitUnknown(negative)
    const raw = JSON.parse((await pointer(negative.page))[1])
    check(!raw.rejectedPoints && await controls(negative).discard.count() === 0, 'Generic validation or authorization responses are not definitive marker rejection')
    await negative.close()
  }
}

async function viewerTests() {
  for (const [width, language, theme] of [[320, 'az', 'light'], [390, 'az', 'light'], [390, 'ru', 'dark'], [1440, 'en', 'light']]) {
    const c = await setup(5, { width, language, theme, bookingName: 'Sahil Restaurant' })
    const { page, state, fixture } = c
    const copy = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
    const table = (id, capacity) => ({ id, restaurantId: 1, tableNo: id, name: 'Masa-' + id, capacity, isActive: true, isPublic: true, status: 'Available' })
    fixture.state.booking = { tables: [table(1, 6), table(2, 2)] }
    state.points = [
      { tableId: 1, tableNo: 1, capacity: 6, x: .25, y: .45 },
      { tableId: 2, tableNo: 2, capacity: 2, x: .8, y: .27 },
      { tableId: 3, tableNo: 3, capacity: 4, x: .8, y: .73 },
      { tableId: 4, tableNo: 4, capacity: 1, x: .53, y: .49 },
    ]
    fixture.state.media.set(3, 1)
    fixture.state.versions.set(3, 1)
    const plan = appDialog(page)
    const pano = page.locator('.table-panorama-dialog[open]')
    const markers = plan.locator('.floor-plan-marker')
    const selected = plan.locator('.floor-plan-selection')
    const preview = selected.locator('.floor-plan-panorama-entry')
    const choose = selected.locator('.ui-button-primary')
    const mediaReads = () => state.requests.filter(r => /\/tables\/\d+\/panorama\//.test(r.path)).map(r => r.path)
    const heavy = () => c.resourceUrls.filter(url => /pannellum|PanoramaCanvas/.test(url))
    const planOpener = page.locator('.floor-plan-entry')
    await c.open(booking)
    const originalUrl = page.url()
    await planOpener.click()
    await markers.first().waitFor()
    check(await plan.locator('.floor-plan-heading').innerText().then(value => value.includes('Sahil Restaurant')), 'Booking context is shown in the plan header')
    check(await markers.count() === 4 && await selected.count() === 0 && await pano.count() === 0, 'The plan does not preselect a table or open a camera')
    check(mediaReads().length === 0 && heavy().length === 0, 'The plan raster and marker metadata do not load panoramic media or its viewer')

    await markers.nth(1).click()
    check(await choose.count() === 1 && await preview.count() === 0, 'A bookable table with no panorama has only its reservation action')
    await markers.nth(2).click()
    await preview.waitFor()
    check(await choose.count() === 0 && (await selected.locator('.floor-plan-status').innerText()).trim() === copy['ui.floorPlan.unavailable'], 'Occupied table retains its permitted panorama but cannot be booked')
    await markers.nth(3).click()
    check(await choose.count() === 0 && await preview.count() === 0 && (await selected.locator('.floor-plan-status').innerText()).trim() === copy['ui.floorPlan.tooSmall'], 'Small table explains capacity without inventing a panorama or purchase action')
    await markers.first().click()
    await preview.waitFor()
    check(await choose.count() === 1 && (await preview.innerText()).trim() === copy['ui.floorPlan.panoramaView'], 'Permitted selected table has two separate localized actions')
    check(await pano.count() === 0 && mediaReads().length === 0 && heavy().length === 0 && page.url() === originalUrl, 'Selecting markers only changes selected-table state')
    check(await plan.evaluate(node => node.scrollWidth <= node.clientWidth + 1) && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'No page or plan dialog horizontal clipping')
    check((await choose.boundingBox()).height >= 44 && (await preview.boundingBox()).height >= 44, 'Both separate actions are 44px touch targets')
    const tag = `${width}-${language}-${theme}`
    await page.screenshot({ path: path.join(output, `floor-plan-v2-${tag}.png`) })

    await plan.locator('.floor-plan-zoom button').last().click()
    await plan.locator('.floor-plan-zoom button').last().click()
    const viewport = plan.locator('.floor-plan-viewport')
    await viewport.evaluate(node => { node.scrollLeft = 62; node.scrollTop = 28 })
    await preview.scrollIntoViewIfNeeded()
    await preview.focus()
    const before = await plan.evaluate(node => {
      const viewport = node.querySelector('.floor-plan-viewport')
      return [node.scrollTop, viewport.scrollLeft, viewport.scrollTop, node.querySelector('.floor-plan-zoom output').textContent]
    })
    check(before[1] > 0 && before[3] === '200%', 'Zoomed plan has a real horizontal scroll offset')
    if (width === 390 && language === 'az') await preview.tap()
    else await page.keyboard.press('Enter')
    await pano.locator('.panorama-renderer canvas').waitFor()
    await pano.locator('.panorama-directions button:not(:disabled)').first().waitFor()
    check(await pano.count() === 1 && await plan.count() === 1 && page.url() === originalUrl, 'Panorama opens in the foreground without route navigation or unmounting the plan')
    check(mediaReads().join() === '/api/v1/restaurants/1/tables/1/panorama/1' && heavy().length > 0, 'Only the selected current table panorama loads on demand')
    check(await pano.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Panorama dialog fits the viewport')
    if (language === 'az') await page.screenshot({ path: path.join(output, `floor-plan-v2-panorama-${tag}.png`) })
    if (width === 320) await page.keyboard.press('Escape')
    else await pano.locator('.panorama-heading').getByRole('button', { name: copy['ui.tablePanorama.close'], exact: true }).click()
    await pano.waitFor({ state: 'detached' })
    const after = await plan.evaluate(node => {
      const viewport = node.querySelector('.floor-plan-viewport')
      return [node.scrollTop, viewport.scrollLeft, viewport.scrollTop, node.querySelector('.floor-plan-zoom output').textContent]
    })
    check(await markers.first().getAttribute('aria-pressed') === 'true' && JSON.stringify(after) === JSON.stringify(before), 'Returning preserves selected marker, zoom and both scroll surfaces')
    check(await preview.evaluate(node => node === document.activeElement), 'Panorama returns focus to its own opener')
    check(await page.evaluate(() => document.body.style.overflow === 'hidden'), 'Closing the nested panorama does not unlock page scrolling')

    if (language === 'ru') {
      fixture.state.failImage = true
      await preview.click()
      await pano.getByRole('button', { name: copy['ui.tablePanorama.retry'], exact: true }).waitFor()
      check(await plan.count() === 1 && page.url() === originalUrl, 'Panorama failure stays inside its own surface')
      fixture.state.failImage = false
      await pano.getByRole('button', { name: copy['ui.tablePanorama.retry'], exact: true }).click()
      await pano.locator('.panorama-renderer canvas').waitFor()
      await page.keyboard.press('Escape')
      check(await preview.evaluate(node => node === document.activeElement), 'Successful panorama retry returns to the same selected table')
    }
    if (width === 1440) {
      await preview.click()
      await pano.waitFor()
      await page.evaluate(() => {
        history.pushState({}, '', '/restaurants/2')
        dispatchEvent(new PopStateEvent('popstate'))
      })
      await plan.waitFor({ state: 'detached' })
      await pano.waitFor({ state: 'detached' })
      check(await page.evaluate(() => document.body.style.overflow === ''), 'Changing restaurant closes both surfaces and frees the scroll lock')
    } else if (width === 390 && language === 'az') {
      await choose.click()
      await page.locator('.reservation-booking-review').waitFor()
      check(page.url().includes('reviewTable=1') && state.requests.filter(r => r.path.endsWith('/tables/availability')).length === 2, 'Primary action retains the real availability recheck and existing review route')
    } else {
      await page.keyboard.press('Escape')
      check(await plan.count() === 0 && await planOpener.evaluate(node => node === document.activeElement), 'Second Escape returns to the original table list opener')
    }
    check(!state.requests.some(r => r.method === 'POST' && /reservation/.test(r.path)), 'Neither surface creates a reservation')
    await c.close()
  }
}

async function panoramaFocusTests() {
  for (const width of [320, 390]) {
    const c = await setup(5, { width })
    const { page, fixture, state, resourceUrls } = c
    const plan = appDialog(page)
    const pano = page.locator('.table-panorama-dialog[open]')
    const marker = plan.locator('.floor-plan-marker')
    const preview = plan.locator('.floor-plan-panorama-entry')
    const media = () => state.requests.filter(r => /\/tables\/1\/panorama\//.test(r.path)).map(r => r.path)
    const openingUrl = origin + booking
    const refreshPanoramas = async () => {
      const response = page.waitForResponse(res => res.url() === origin + '/api/v1/restaurants/1/table-panoramas' && res.status() === 200)
      await page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await response
    }
    const openWithKeyboard = async () => {
      await preview.focus()
      await page.keyboard.press('Enter')
      await pano.locator('.panorama-directions button:not(:disabled)').first().waitFor()
    }
    const layout = () => plan.evaluate(node => {
      const viewport = node.querySelector('.floor-plan-viewport')
      return [node.scrollTop, viewport.scrollLeft, viewport.scrollTop, node.querySelector('.floor-plan-zoom output').textContent]
    })
    const focus = () => marker.evaluate(node => ({
      onMarker: document.activeElement === node,
      visible: node.matches(':focus-visible'),
      tag: document.activeElement?.tagName,
    }))

    await c.open(booking)
    await page.locator('.floor-plan-entry').click()
    await marker.click()
    await plan.locator('.floor-plan-zoom button').last().click()
    await plan.locator('.floor-plan-viewport').evaluate(node => { node.scrollLeft = 44; node.scrollTop = 15 })
    await preview.scrollIntoViewIfNeeded()
    await openWithKeyboard()
    if (!process.env.FLOOR_PLAN_PROBE_FOCUS_BASELINE) {
      await page.keyboard.press('Escape')
      await pano.waitFor({ state: 'detached' })
      check(await preview.evaluate(node => document.activeElement === node), `${width}: normal Escape still focuses the panorama opener`)
      await openWithKeyboard()
    }
    const before = await layout()
    const reads = media().length
    fixture.state.media.delete(1)
    await refreshPanoramas()
    await pano.waitFor({ state: 'detached' })
    await preview.waitFor({ state: 'detached' })
    check(await plan.count() === 1 && await marker.getAttribute('aria-pressed') === 'true', `${width}: revocation closes only the panorama`)
    check(await page.evaluate(() => document.body.style.overflow) === 'hidden', `${width}: revocation retains the parent scroll lock`)
    const after = await focus()
    if (process.env.FLOOR_PLAN_PROBE_FOCUS_BASELINE) {
      check(!after.onMarker && after.tag === 'BODY', `${width}: original build loses focus to BODY`)
      console.log(`REPRO P3 at ${width}px: open plan retains the marker but keyboard focus is ${after.tag}`)
      await c.close()
      continue
    }
    check(after.onMarker && after.visible, `${width}: keyboard focus visibly returns to the selected point`)
    check(JSON.stringify(await layout()) === JSON.stringify(before), `${width}: revocation preserves dialog scroll, map scroll and zoom`)
    check(media().length === reads && page.url() === openingUrl, `${width}: revocation does not load another image or navigate`)

    fixture.state.media.set(1, 2)
    fixture.state.versions.set(1, 2)
    await refreshPanoramas()
    await preview.waitFor()
    check(await pano.count() === 0 && media().length === reads && (await focus()).onMarker,
      `${width}: restoring permission creates only the button, without loading media or moving focus`)
    if (width === 390) {
      await openWithKeyboard()
      check(media().at(-1) === '/api/v1/restaurants/1/tables/1/panorama/2', 'Explicit reopen uses the restored version')
      const replacements = media().length
      fixture.state.media.set(1, 3)
      fixture.state.versions.set(1, 3)
      await refreshPanoramas()
      await pano.waitFor({ state: 'detached' })
      await preview.waitFor()
      check((await focus()).onMarker && media().length === replacements, 'Replacing an open panorama version restores marker focus without opening the new version')
      check(resourceUrls.every(url => !url.includes('/panorama/3')), 'Replacement does not prefetch its file')
    }
    await page.keyboard.press('Escape')
    check(await plan.count() === 0 && await page.locator('.floor-plan-entry').evaluate(node => document.activeElement === node), `${width}: closing the plan still returns to the list opener`)
    check(!state.requests.some(r => r.method === 'POST' && /reservation/.test(r.path)), `${width}: focus restoration never creates a reservation`)
    await c.close()
  }
}

try {
  if (!process.env.FLOOR_PLAN_RECOVERY_ONLY && !process.env.FLOOR_PLAN_VIEWER_V2_ONLY && !process.env.FLOOR_PLAN_FOCUS_ONLY) {
  for (const [width, theme] of [[320, 'light'], [390, 'dark']]) {
    const c = await setup(5, { width, theme }), { page, state } = c
    await c.open(booking)
    await page.locator('.floor-plan-entry').waitFor()
    check(!state.requests.some(r => /floor-plan\/image|pannellum/i.test(r.path)), 'No speculative plan/360 media')
    check(await page.locator('.reservation-table-card-action').count() >= 1, 'Booking list is present alongside plan')
    check(await page.locator('.table-panorama-entry').count() === 1, '360 remains independent')
    await page.locator('.floor-plan-entry').click()
    await appDialog(page).locator('.floor-plan-marker').click()
    check(!page.url().includes('reviewTable='), 'Marker click alone does not choose a table')
    await page.screenshot({ path: path.join(output, `app-booking-${width}-${theme}.png`) })
    if (width === 320) c.fixture.state.booking = { tables: [] }
    await appDialog(page).getByRole('button', { name: 'Choose this table' }).click()
    if (width === 320) {
      await appDialog(page).getByRole('alert').waitFor()
      check(!page.url().includes('reviewTable='), 'Changed availability does not navigate')
      await page.keyboard.press('Escape')
      check(await page.locator('.reservation-table-card-action').count() >= 1, 'Can fall back to existing table list')
    } else {
      await page.locator('.reservation-booking-review').waitFor()
      check(page.url().includes('reviewTable=1') && page.url().includes('peopleCount=2') && page.url().includes('reservedAt='), 'One shared review route, unchanged booking context')
      check(await page.locator('#reservation-review-title').evaluate(node => node === document.activeElement), 'Review heading receives focus')
    }
    check(state.requests.filter(r => r.path.endsWith('/tables/availability')).length === 2, 'Fresh availability check')
    check(!state.requests.some(r => r.method === 'POST' && /reservation/.test(r.path)), 'No reservation write')
    await c.close()
  }

  const manager = await setup(3, { width: 390, theme: 'dark' })
  await manager.open('/admin/tables?restaurantId=1')
  await panel(manager.page).getByRole('button', { name: 'Edit markers' }).click()
  await panel(manager.page).locator('.floor-plan-editor select').selectOption('2')
  await panel(manager.page).locator('.floor-plan-editor input').first().fill('51.2345')
  await panel(manager.page).getByRole('button', { name: 'Place marker' }).click()
  await manager.page.screenshot({ path: path.join(output, 'app-manager-390-dark.png') })
  manager.state.drop = true
  await panel(manager.page).getByRole('button', { name: 'Save markers' }).click()
  await panel(manager.page).getByText('The result is unconfirmed. Check the same request.').waitFor()
  const write = writeRequests(manager.state)[0], payload = JSON.parse(write.body)
  check(payload.points.some(p => p.tableId === 2 && p.x === .512345), 'Exact marker precision and table ID sent')
  check(write.headers['x-active-restaurant-id'] === '1', 'Manager write uses active restaurant header')
  await manager.page.reload()
  await panel(manager.page).getByRole('button', { name: 'Check result' }).click()
  await panel(manager.page).getByText('Saved.', { exact: true }).waitFor()
  check(manager.state.requests.some(r => r.path.endsWith('/operations/' + payload.requestId)), 'Reload same UUID lookup')
  check(writeRequests(manager.state).length === 1, 'Unknown write is not duplicated')
  await panel(manager.page).locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: media })
  await panel(manager.page).getByRole('button', { name: 'Save plan' }).click()
  await confirm(manager.page)
  await panel(manager.page).getByText('Saved.', { exact: true }).waitFor()
  const imageWrite = writeRequests(manager.state).find(r => r.path.endsWith('/image'))
  check(imageWrite.method === 'PUT' && /name="image"; filename="plan.png"/.test(imageWrite.body) && manager.state.points.length === 0, 'Replacement uses private multipart and clears old markers')
  await panel(manager.page).getByRole('button', { name: 'Delete plan' }).click()
  await confirm(manager.page)
  await panel(manager.page).getByText('No plan added', { exact: true }).waitFor()
  check(writeRequests(manager.state).at(-1).method === 'DELETE', 'Explicit delete is distinct')
  check(await panel(manager.page).getByRole('switch').count() === 0, 'Manager cannot activate plan')
  await manager.close()

  const disabled = await setup(3, { enabled: false })
  await disabled.open('/admin/tables?restaurantId=1')
  await panel(disabled.page).getByText('Plan stored', { exact: true }).waitFor()
  check(await panel(disabled.page).getByRole('button', { name: 'View floor plan' }).count() === 1, 'Disabled manager can preview retained media')
  check(await panel(disabled.page).getByRole('button', { name: /Replace plan|Edit markers|Delete plan/ }).count() === 0, 'Disabled manager sees no writes')
  await disabled.close()

  for (const externalImage of [false, true]) {
    const customer = await setup(5, { enabled: externalImage })
    customer.state.externalImage = externalImage
    const planResponse = customer.page.waitForResponse(response => response.url().endsWith('/floor-plan'))
    await customer.open(booking)
    await planResponse
    await customer.page.locator('.reservation-table-card-action').first().waitFor()
    check(await customer.page.locator('.floor-plan-entry').count() === 0, 'Disabled or cross-origin plan fails closed')
    check(await customer.page.locator('.table-panorama-entry').count() === 1, 'Plan denial leaves table list and 360 intact')
    await customer.close()
  }

  const admin = await setup(1)
  await admin.open('/admin/restaurants/1')
  const setting = panel(admin.page).getByRole('switch')
  await setting.click()
  await admin.page.keyboard.press('Escape')
  check(await setting.evaluate(node => node === document.activeElement), 'Admin confirmation Escape restores focus')
  await setting.click()
  await confirm(admin.page)
  await panel(admin.page).getByText('Off', { exact: true }).waitFor()
  check(admin.state.hasPlan && admin.state.points.length === 1, 'Disable retains plan and marker')
  await setting.click()
  await confirm(admin.page)
  await panel(admin.page).getByText('On', { exact: true }).waitFor()
  check(admin.state.enabled && writeRequests(admin.state).every(r => r.path.endsWith('/setting')), 'Admin changes only restaurant setting')
  await admin.page.screenshot({ path: path.join(output, 'app-admin-1440.png') })
  await admin.close()
  }
  if (!process.env.FLOOR_PLAN_VIEWER_V2_ONLY && !process.env.FLOOR_PLAN_FOCUS_ONLY) {
    if (!process.env.FLOOR_PLAN_INACTIVE_ONLY) await recoveryTests()
    if (!process.env.FLOOR_PLAN_PROBE_BASELINE) await inactiveTableRecoveryTests()
  }
  if (!process.env.FLOOR_PLAN_RECOVERY_ONLY) {
    if (!process.env.FLOOR_PLAN_FOCUS_ONLY) await viewerTests()
    await panoramaFocusTests()
  }
  console.log(`PASS ${checks} built-app synthetic floor-plan integration checks`)
} finally {
  await browser.close()
}
