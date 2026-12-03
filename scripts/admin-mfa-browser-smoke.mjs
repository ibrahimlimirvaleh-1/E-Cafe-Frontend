import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://ecafe.test', secret = 'JBSWY3DPEHPK3PXP', password = 'fake-password-no-storage', challenge = 'fixture-mfa-challenge-no-storage'
const codes = ['0123456789abcdef0123456789abcdef', '123456789abcdef0123456789abcdef0', '23456789abcdef0123456789abcdef01', '3456789abcdef0123456789abcdef012']
const catalogs = JSON.parse(fs.readFileSync('docs/admin-mfa-ui-messages.json', 'utf8'))
const replacementCatalogs = JSON.parse(fs.readFileSync('docs/mfa-authenticator-recovery-ui-messages.json', 'utf8'))
const replacementSecret = 'KRSXG5DSNFXGOIDB'
const replacementCodes = Array.from({ length: 10 }, (_, index) => (index + 1).toString(16).padStart(32, '0'))
const out = path.resolve('dist/admin-mfa-smoke'); fs.mkdirSync(out, { recursive: true })
const built = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
  import React, { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'
  import { BrowserRouter, useLocation } from 'react-router-dom'
  import { AuthProvider, useAuth } from './src/shared/auth/AuthContext'
  import { AuthPage } from './src/pages/auth/AuthPage'
  import { AdminMfaSection } from './src/features/mfa/AdminMfaSection'
  import { ThemeProvider } from './src/shared/theme/ThemeContext'
  import { getAccessToken } from './src/shared/auth/tokenStorage'
  import { refreshAccessToken } from './src/shared/api/httpClient'
  import { mfaApi } from './src/shared/api/mfaApi'
  import { ecafeApi } from './src/shared/api/ecafeApi'
  import './src/styles/tokens.css'; import './src/styles/globals.css'; import './src/styles/dark-theme.css'
  function Probe(){const auth=useAuth(), loc=useLocation(); window.__auth=auth; window.__refreshCurrent=refreshAccessToken; window.__mfaApi=mfaApi; window.__loginCustomer=async()=>auth.setSession(await ecafeApi.auth.login({email:'customer@fixture.test',password:'fake-password'})); window.__snapshot=()=>({user:auth.user?.userId,token:getAccessToken(),scope:auth.scopeRevision,status:auth.realtimeStatus});
    return <><output hidden data-user={auth.user?.userId || ''}/>{loc.pathname==='/login'?<AuthPage mode="login"/>:<main className="page"><section className="admin-panel"><AdminMfaSection/></section></main>}</>}
  createRoot(document.getElementById('root')).render(<StrictMode><ThemeProvider><BrowserRouter><AuthProvider><Probe/></AuthProvider></BrowserRouter></ThemeProvider></StrictMode>)
` }, bundle: true, write: false, outdir: 'fixture', format: 'iife', jsx: 'automatic', define: { 'import.meta.env': '{"VITE_API_BASE_URL":"/api/v1"}', 'process.env.NODE_ENV': '"development"' } })
const js = built.outputFiles.find(f => f.path.endsWith('.js')).text, css = built.outputFiles.find(f => f.path.endsWith('.css')).text
const token = (id = 1, role = 1, sid = 'A', extra = {}) => 'header.' + Buffer.from(JSON.stringify({ userId: String(id), roleId: String(role), sessionId: sid, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 600, ...extra })).toString('base64url') + '.signature'
const wait = async predicate => { const until = Date.now() + 7000; while (!predicate()) { assert.ok(Date.now() < until, 'Expected fixture request did not arrive'); await new Promise(resolve => setTimeout(resolve, 10)) } }
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status < 300 ? { data } : data) })
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let passed = 0
async function setup({ role = null, language = 'en', width = 390, theme = 'light', enabled = false, statusFailure = 0, authorized = false, authorizationLifetime = 300_000, legacyStatus = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true })
  await context.addInitScript(({ language, theme }) => {
    localStorage.setItem('ecafe.language', language); localStorage.setItem('ecafe.theme', theme)
    const Original = Date; window.__offset = 0
    window.Date = class extends Original { static now() { return Original.now() + window.__offset } }
    const set = setTimeout.bind(window), clear = clearTimeout.bind(window); window.__timeouts = new Map()
    window.setTimeout = (handler, delay, ...args) => { const id = set(handler, delay, ...args); if (delay === 20000) window.__timeouts.set(id, () => { clear(id); window.__timeouts.delete(id); handler(...args) }); return id }
    window.clearTimeout = id => { window.__timeouts.delete(id); clear(id) }
  }, { language, theme })
  const state = { role, enabled, ordinary: false, revoked: false, requests: [], sockets: [], errors: [], urls: [], logs: [], verifyStatus: 0, verifyCode: '', statusFailure, mutationStatus: 0, mutationCode: '', hold: null,
    authorized, authorizationExpiresAt: new Date(Date.now() + authorizationLifetime).toISOString(), grantSession: 'A', pendingReplacement: null, oldAuthenticatorActive: true, replacementCommits: 0, replacementFailure: 0, replacementError: '' }
  if (role) await context.addCookies([{ name: 'fixture_refresh', value: String(role), url: origin, secure: true, httpOnly: true }])
  await context.routeWebSocket('**/hubs/user-events*', socket => {
    const client = { socket, ready: false, closed: false }; state.sockets.push(client)
    socket.onMessage(message => { for (const item of String(message).split('\x1e').filter(Boolean)) if (JSON.parse(item).protocol) { socket.send('{}\x1e'); client.ready = true } })
    socket.onClose(() => { client.closed = true })
  })
  const ping = setInterval(() => { for (const s of state.sockets) if (s.ready && !s.closed) { try { s.socket.send('{"type":6}\x1e') } catch {} } }, 2000)
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname
    state.urls.push(req.url())
    if (u.origin !== origin) return route.abort()
    if (p === '/probe.js') return route.fulfill({ contentType: 'text/javascript', body: js })
    if (p === '/probe.css') return route.fulfill({ contentType: 'text/css', body: css })
    if (p.startsWith('/api/')) state.requests.push({ path: p, method: req.method(), body: req.postData() })
    if (p === '/api/v1/user/refresh') return state.role && !state.revoked ? json(route, { accessToken: token(state.role, state.role) }) : json(route, { code: 'SessionInvalid' }, 401)
    if (p === '/api/v1/profile') { const claims = JSON.parse(Buffer.from(req.headers().authorization.split('.')[1], 'base64url')); return json(route, { userId: claims.userId, roleId: Number(claims.roleId), isActive: true, profiles: [] }) }
    if (p === '/api/v1/user/login') {
      if (state.ordinary) { state.role = 5; return route.fulfill({ contentType: 'application/json', headers: { 'Set-Cookie': 'fixture_refresh=5; Path=/; HttpOnly; Secure; SameSite=Lax' }, body: JSON.stringify({ data: { accessToken: token(5, 5) } }) }) }
      return json(route, { mfaRequired: true, challengeToken: challenge, expiresAt: new Date(Date.now() + 180_000).toISOString() })
    }
    if (p === '/api/v1/user/mfa/verify') {
      if (state.hold) { const hold = state.hold; state.hold = null; hold.started.resolve(); await hold.release.promise }
      if (state.verifyStatus) return json(route, { code: state.verifyCode }, state.verifyStatus)
      state.role = 1
      state.authorized = /^[a-f0-9]{32}$/i.test(JSON.parse(req.postData()).code)
      state.authorizationExpiresAt = new Date(Date.now() + 300_000).toISOString()
      return route.fulfill({ contentType: 'application/json', headers: { 'Set-Cookie': 'fixture_refresh=1; Path=/; HttpOnly; Secure; SameSite=Lax' }, body: JSON.stringify({ data: { accessToken: token() } }) })
    }
    const claims = () => JSON.parse(Buffer.from(req.headers().authorization.split('.')[1], 'base64url'))
    const canReplace = () => state.enabled && state.authorized && !state.revoked && Date.now() < Date.parse(state.authorizationExpiresAt) && claims().sessionId === state.grantSession && claims().userId === '1'
    if (p === '/api/v1/user/mfa/status') return state.statusFailure ? json(route, { code: 'AccessDenied' }, state.statusFailure) : json(route, { enabled: state.enabled, required: state.enabled, recoveryCodesRemaining: state.enabled ? 4 : 0, ...legacyStatus ? {} : { canReplaceAuthenticator: canReplace(), recoveryAuthorizationExpiresAt: state.authorized ? state.authorizationExpiresAt : null } })
    if (p === '/api/v1/user/mfa/replacement') {
      if (!canReplace()) return json(route, { code: 'MfaRecoveryAuthorizationInvalid' }, 403)
      if (state.replacementFailure) return json(route, { code: state.replacementError }, state.replacementFailure)
      if (JSON.parse(req.postData()).currentPassword !== password) return json(route, { code: 'InvalidCredentials' }, 401)
      if (state.pendingReplacement?.owner !== undefined && state.pendingReplacement.owner !== claims().sessionId) return json(route, { code: 'MfaChallengeInvalid' }, 409)
      state.pendingReplacement ??= { owner: claims().sessionId, sharedKey: replacementSecret, authenticatorUri: `otpauth://totp/ECafe:fixture-new-phone?secret=${replacementSecret}&issuer=ECafe`, expiresAt: state.authorizationExpiresAt }
      if (state.hold) { const hold = state.hold; state.hold = null; hold.started.resolve(); await hold.release.promise }
      return json(route, state.pendingReplacement)
    }
    if (p === '/api/v1/user/mfa/replacement/confirm') {
      if (!canReplace()) return json(route, { code: 'MfaRecoveryAuthorizationInvalid' }, 403)
      if (state.replacementFailure) return json(route, { code: state.replacementError }, state.replacementFailure)
      if (JSON.parse(req.postData()).code !== '654321') return json(route, { code: 'MfaInvalidCode' }, 400)
      state.replacementCommits++; state.oldAuthenticatorActive = false; state.authorized = false
      if (state.hold) { const hold = state.hold; state.hold = null; hold.started.resolve(); await hold.release.promise }
      return json(route, { recoveryCodes: replacementCodes })
    }
    if (p === '/api/v1/user/mfa/enrollment') return state.mutationStatus ? json(route, { code: state.mutationCode }, state.mutationStatus) : json(route, { sharedKey: secret, authenticatorUri: `otpauth://totp/ECafe:fixture?secret=${secret}&issuer=ECafe`, expiresAt: new Date(Date.now() + 180_000).toISOString() })
    if (p === '/api/v1/user/mfa/enrollment/confirm' || p === '/api/v1/user/mfa/recovery-codes') {
      if (state.hold) { const hold = state.hold; state.hold = null; hold.started.resolve(); await hold.release.promise }
      if (state.mutationStatus) return json(route, { code: state.mutationCode }, state.mutationStatus)
      state.enabled = true
      return json(route, { recoveryCodes: codes })
    }
    if (p === '/hubs/user-events/negotiate') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) return json(route, {})
    const publicRoot = path.resolve('public'), asset = path.resolve(publicRoot, '.' + p)
    if (asset.startsWith(publicRoot + path.sep) && fs.existsSync(asset) && fs.statSync(asset).isFile()) return route.fulfill({ body: fs.readFileSync(asset), contentType: p.endsWith('.png') ? 'image/png' : 'application/octet-stream' })
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><link rel="stylesheet" href="/probe.css"></head><body><div id="root"></div><script src="/probe.js"></script></body></html>' })
  })
  const page = await context.newPage(); page.on('pageerror', error => state.errors.push(error.message)); page.on('console', message => state.logs.push(message.text()))
  await page.goto(origin + (role ? '/account' : '/login'))
  await page.waitForFunction(() => Boolean(window.__auth?.isAuthReady))
  const label = key => key.startsWith('replacement.') ? replacementCatalogs[language]['ui.mfaReplacement.' + key.slice(12)] : catalogs[language]['ui.mfa.' + key]
  const click = async key => (await page.locator('dialog[open]').count() ? page.locator('dialog[open]') : page).getByRole('button', { name: label(key), exact: true }).click()
  async function login() { await page.locator('input[type=email]').fill('admin@fixture.test'); await page.locator('input[type=password]').fill(password); await page.locator('button[type=submit]').click(); await page.getByRole('heading', { name: label('verifyTitle') }).waitFor() }
  async function enroll() { await click('enable'); await page.getByLabel(label('password'), { exact: true }).fill(password); await click('continue'); await page.locator('.mfa-qr').waitFor() }
  async function replace() { await click('replacement.action'); await page.getByLabel(label('password'), { exact: true }).fill(password); await click('continue'); await page.locator('.mfa-qr').waitFor() }
  async function assertPrivate() {
    const values = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, url: location.href }))
    for (const value of [secret, replacementSecret, challenge, password, ...codes, ...replacementCodes]) assert.ok(!values.includes(value), 'Sensitive MFA data must not be persisted or put in URL')
    for (const value of [secret, replacementSecret, challenge, password, ...codes, ...replacementCodes]) assert.ok(![...state.urls, ...state.logs].some(item => item.includes(value)), 'Sensitive MFA values never enter request URLs or console/telemetry')
  }
  async function fit() {
    for (const img of await page.locator('.brand img').all()) assert.ok(await img.evaluate(el => el.complete && el.naturalWidth > 0), 'Brand assets render')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal page overflow')
    if (await page.locator('dialog[open]').count()) assert.ok(await page.locator('dialog[open]').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'No horizontal dialog overflow')
    for (const button of await page.locator('.mfa-replacement-dialog footer button').all()) assert.ok(await button.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }), 'Replacement actions stay visible in the viewport')
    if (await page.locator('.mfa-replacement-dialog').count()) assert.ok(await page.locator('.mfa-replacement-dialog').evaluate(el => el.querySelector('.mfa-dialog-body').getBoundingClientRect().bottom <= el.querySelector('footer').getBoundingClientRect().top), 'The action footer never covers the form body')
  }
  return { page, context, state, label, click, login, enroll, replace, assertPrivate, fit,
    hold() { const h = { started: deferred(), release: deferred() }; state.hold = h; return h },
    async close() { clearInterval(ping); await assertPrivate(); await context.close(); assert.deepEqual(state.errors, []) },
  }
}
try {
  {
    const c = await setup(); await c.login()
    assert.equal(c.state.sockets.length, 0); assert.equal(await c.page.evaluate(() => window.__snapshot().token), '')
    assert.equal((await c.context.cookies()).length, 0)
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('verify')
    await c.page.waitForFunction(() => window.__snapshot().user === '1')
    await wait(() => c.state.sockets.some(s => s.ready)); assert.equal((await c.context.cookies()).find(c => c.name === 'fixture_refresh').httpOnly, true)
    await c.close(); passed++
  }
  for (const [status, code, message] of [[401, 'MfaInvalidCode', 'invalidCode'], [401, 'MfaChallengeInvalid', 'expired'], [429, 'TooManyRequests', 'rateLimited'], [503, 'Unavailable', 'failed']]) {
    const c = await setup(); await c.login(); c.state.verifyStatus = status; c.state.verifyCode = code
    const refreshes = c.state.requests.filter(r => r.path.endsWith('/refresh')).length
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('verify'); await c.page.getByText(c.label(message), { exact: true }).waitFor()
    assert.equal(c.state.sockets.length, 0); assert.equal(c.state.requests.filter(r => r.path.endsWith('/refresh')).length, refreshes)
    await c.close(); passed++
  }
  {
    const c = await setup(); await c.login(); await c.click('recoveryCode'); await c.page.getByLabel(c.label('recoveryCode'), { exact: true }).fill(codes[0]); await c.click('verify'); await c.page.waitForFunction(() => window.__snapshot().user === '1'); await c.close(); passed++
  }
  {
    const c = await setup(); await c.login(); await c.page.evaluate(() => { window.__offset += 181000 }); await c.page.getByText(c.label('expired'), { exact: true }).waitFor()
    assert.equal(await c.page.getByRole('button', { name: c.label('verify'), exact: true }).isDisabled(), true)
    await c.click('backToLogin'); await c.page.locator('input[type=email]').waitFor(); await c.login(); await c.page.reload(); await c.page.locator('input[type=email]').waitFor(); assert.equal(await c.page.locator('.mfa-login').count(), 0); await c.close(); passed++
  }
  {
    const c = await setup(); c.state.ordinary = true
    await c.page.locator('input[type=email]').fill('customer@fixture.test'); await c.page.locator('input[type=password]').fill(password); await c.page.locator('button[type=submit]').click(); await c.page.waitForFunction(() => window.__snapshot().user === '5')
    assert.equal(await c.page.locator('.mfa-section').count(), 0); await c.close(); passed++
  }
  for (const role of [2, 3, 4, 5, 6]) {
    const c = await setup({ role }); assert.equal(await c.page.locator('.mfa-section').count(), 0); assert.equal(c.state.requests.some(r => r.path.includes('/mfa/')), false); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1 }); await c.enroll(); await c.fit()
    const pixels = await c.page.locator('.mfa-qr').evaluate(canvas => { const p = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let black = 0; for (let i = 0; i < p.length; i += 4) if (p[i] === 0 && p[i + 3] === 255) black++; return black / (p.length / 4) })
    assert.ok(pixels > 0.15 && pixels < 0.65, 'Locally generated QR contains both data modules and white margin')
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('confirmEnable'); await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor()
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), undefined)
    const downloaded = c.page.waitForEvent('download'); await c.click('download'); const file = await downloaded
    assert.equal(fs.readFileSync(await file.path(), 'utf8'), codes.join('\n') + '\n')
    await c.page.getByLabel(c.label('saved'), { exact: true }).check(); await c.click('backToLogin'); await c.page.locator('input[type=email]').waitFor(); assert.equal(await c.page.locator('.mfa-recovery-codes').count(), 0); await c.close(); passed++
  }
  for (const early of [false, true]) {
    const c = await setup({ role: 1 }); await c.enroll(); const hold = c.hold()
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('confirmEnable'); await hold.started.promise
    if (early) { c.state.revoked = true; const s = c.state.sockets.findLast(s => s.ready && !s.closed); s.socket.send('{"type":1,"target":"UserDeactivated","arguments":[{"message":"Session updated"}]}\x1e'); await c.page.waitForURL(origin + '/login') }
    else await c.page.evaluate(t => window.__auth.setSession({ accessToken: t }), token(84, 5, 'B'))
    hold.release.resolve()
    if (early) { await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor(); assert.equal(await c.page.locator('.mfa-recovery-codes li').count(), codes.length) }
    else { await c.page.waitForFunction(() => window.__snapshot().user === '84'); assert.equal(await c.page.locator('dialog[open]').count(), 0) }
    await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true }); await c.click('regenerate'); await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('regenerate'); await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor(); assert.equal(c.state.requests.some(r => r.path.endsWith('/mfa/enrollment')), false)
    await c.page.evaluate(t => window.__auth.setSession({ accessToken: t }), token(84, 5, 'B')); await c.page.waitForFunction(() => !document.querySelector('.mfa-recovery-codes')); assert.equal(await c.page.evaluate(() => window.__snapshot().user), '84'); await c.close(); passed++
  }
  for (const [status, code, message] of [[401, 'InvalidCredentials', 'invalidPassword'], [409, 'MfaAlreadyEnabled', 'alreadyEnabled'], [429, 'TooManyRequests', 'rateLimited'], [503, 'Unavailable', 'failed']]) {
    const c = await setup({ role: 1 }); c.state.mutationStatus = status; c.state.mutationCode = code
    const before = c.state.requests.filter(r => r.path.endsWith('/refresh')).length
    await c.click('enable'); await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.click('continue'); await c.page.getByText(c.label(message), { exact: true }).waitFor()
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '1'); assert.equal(c.state.requests.filter(r => r.path.endsWith('/refresh')).length, before)
    assert.equal(await c.page.locator('input[type=password]').inputValue(), ''); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1 }); await c.enroll(); await c.page.evaluate(() => { window.__offset += 181000 }); await c.page.getByText(c.label('enrollmentExpired'), { exact: true }).waitFor()
    assert.equal(await c.page.locator('.mfa-qr').count(), 0); await c.page.getByRole('button', { name: 'Close', exact: true }).click(); assert.equal(await c.page.locator('dialog[open]').count(), 0); await c.close(); passed++
  }
  {
    const c = await setup(); await c.login(); const hold = c.hold(); await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('verify'); await hold.started.promise
    await c.page.evaluate(t => window.__auth.setSession({ accessToken: t }), token(84, 5, 'B')); hold.release.resolve()
    await c.page.waitForFunction(() => window.__snapshot().user === '84'); assert.equal(await c.page.locator('.mfa-login').count(), 0); await c.close(); passed++
  }
  {
    const c = await setup(); await c.login(); const hold = c.hold(); await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('verify'); await hold.started.promise
    await c.page.locator('.mfa-login').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    assert.equal(c.state.requests.filter(r => r.path.endsWith('/mfa/verify')).length, 1)
    await c.page.evaluate(() => { for (const fire of [...window.__timeouts.values()]) fire() }); hold.release.resolve()
    await c.page.getByText(c.label('failed'), { exact: true }).waitFor(); assert.equal(await c.page.evaluate(() => window.__snapshot().token), '')
    await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, statusFailure: 404 }); await c.page.getByText(c.label('failed'), { exact: true }).waitFor(); assert.equal(await c.page.getByRole('button', { name: c.label('enable'), exact: true }).count(), 0); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1 }); await c.enroll()
    await c.page.evaluate(() => { history.pushState({}, '', '/elsewhere'); dispatchEvent(new PopStateEvent('popstate')) })
    await c.page.waitForFunction(() => !document.querySelector('dialog[open]'))
    assert.equal(await c.page.locator('.mfa-qr').count(), 0); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1 }), second = await c.context.newPage()
    second.on('pageerror', error => c.state.errors.push(error.message))
    await second.goto(origin + '/account'); await second.waitForFunction(() => window.__snapshot?.().user === '1')
    await second.evaluate(() => { window.__nativeLogout = 0; window.addEventListener('storage', event => { if (event.key === 'ecafe.browserLogout' && event.isTrusted) window.__nativeLogout++ }) })
    await c.enroll(); const hold = c.hold()
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('confirmEnable'); await hold.started.promise
    c.state.revoked = true
    for (const client of c.state.sockets.filter(s => s.ready && !s.closed)) { client.closed = true; client.socket.send('{"type":7,"allowReconnect":false}\x1e') }
    hold.release.resolve(); await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor()
    await second.waitForURL(origin + '/login'); await second.waitForFunction(() => window.__nativeLogout > 0)
    assert.equal(await second.evaluate(() => window.__snapshot().token), '')
    assert.equal(await c.page.locator('.mfa-recovery-codes li').count(), codes.length, 'Other-tab revocation/revalidation must not hide successful one-time codes')
    await c.close(); passed++
  }
  for (const legacyStatus of [false, true]) {
    const c = await setup({ role: 1, enabled: true, authorized: legacyStatus, legacyStatus })
    await c.page.getByText(c.label('replacement.recoveryLoginNeeded'), { exact: true }).waitFor()
    await c.page.evaluate(t => window.__auth.setSession({ accessToken: t }), token(1, 1, 'A', { canReplaceAuthenticator: true, amr: ['recovery'] }))
    assert.equal(await c.page.getByRole('button', { name: c.label('replacement.action'), exact: true }).count(), 0)
    if (!legacyStatus) assert.equal(await c.page.evaluate(pw => window.__mfaApi.startReplacement(pw).then(() => 'bad', e => e.code), password), 'MfaRecoveryAuthorizationInvalid')
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '1'); await c.close(); passed++
  }
  for (const recoveryLogin of [false, true]) {
    const c = await setup({ enabled: true }); await c.login()
    if (recoveryLogin) await c.click('recoveryCode')
    await c.page.getByLabel(c.label(recoveryLogin ? 'recoveryCode' : 'code'), { exact: true }).fill(recoveryLogin ? codes[0] : '123456')
    await c.click('verify'); await c.page.waitForFunction(() => window.__snapshot().user === '1')
    await c.page.waitForURL(recoveryLogin ? origin + '/account#mfa-security' : origin + '/admin')
    await c.page.getByText(c.label(recoveryLogin ? 'replacement.available' : 'replacement.recoveryLoginNeeded'), { exact: true }).waitFor()
    assert.equal(await c.page.getByRole('button', { name: c.label('replacement.action'), exact: true }).count(), recoveryLogin ? 1 : 0)
    assert.equal(c.state.requests.filter(r => r.path.endsWith('/mfa/replacement')).length, 0, 'No automatic replacement after login')
    await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }); await c.replace()
    await c.page.locator('.mfa-manual-key summary').click(); await c.page.locator('.mfa-manual-key code').waitFor({ state: 'visible' }); assert.equal(await c.page.locator('.mfa-manual-key code').textContent(), replacementSecret); await c.page.locator('.mfa-manual-key summary').click()
    const firstQr = await c.page.locator('.mfa-qr').evaluate(canvas => canvas.toDataURL()), deadline = c.state.pendingReplacement.expiresAt
    assert.equal(c.state.oldAuthenticatorActive, true); assert.equal(c.state.replacementCommits, 0)
    await c.page.evaluate(() => { window.__offset += 31_000 }); await c.page.evaluate(() => window.__refreshCurrent())
    assert.equal(c.state.authorizationExpiresAt, deadline, 'Refresh must not extend recovery authorization')
    await c.page.locator('dialog[open] header button').click(); await c.replace()
    assert.equal(c.state.pendingReplacement.expiresAt, deadline)
    assert.equal(await c.page.locator('.mfa-qr').evaluate(canvas => canvas.toDataURL()), firstQr, 'Explicit resume displays the same pending QR')
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('123456'); await c.click('replacement.confirm'); await c.page.getByText(c.label('invalidCode'), { exact: true }).waitFor()
    assert.equal(c.state.oldAuthenticatorActive, true); assert.equal(c.state.replacementCommits, 0)
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('654321'); await c.click('replacement.confirm'); await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor()
    assert.equal(c.state.oldAuthenticatorActive, false); assert.equal(c.state.replacementCommits, 1); assert.equal(await c.page.locator('.mfa-recovery-codes li').count(), 10)
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), undefined); await c.close(); passed++
  }
  for (const qr of [false, true]) {
    const c = await setup({ role: 1, enabled: true, authorized: true })
    if (qr) await c.replace(); else { await c.click('replacement.action'); await c.page.getByLabel(c.label('password'), { exact: true }).fill(password) }
    await c.page.evaluate(() => { window.__offset += 301_000 }); await c.page.getByText(c.label('replacement.expired'), { exact: true }).waitFor()
    assert.equal(await c.page.locator('.mfa-qr').count(), 0); assert.ok(!(await c.page.locator('dialog[open]').textContent()).includes(replacementSecret))
    assert.equal(await c.page.locator('dialog[open] button[type=submit]').isDisabled(), true)
    assert.equal(c.state.replacementCommits, 0); assert.equal(c.state.oldAuthenticatorActive, true); await c.close(); passed++
  }
  for (const [status, code, key] of [[401, 'InvalidCredentials', 'invalidPassword'], [429, 'TooManyRequests', 'rateLimited'], [503, 'Unavailable', 'failed'], [409, 'MfaRecoveryAuthorizationInvalid', 'replacement.expired'], [409, '1148', 'replacement.expired']]) {
    const c = await setup({ role: 1, enabled: true, authorized: true }); c.state.replacementFailure = status; c.state.replacementError = code
    await c.click('replacement.action'); await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.click('continue'); await c.page.getByText(c.label(key), { exact: true }).waitFor()
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '1'); assert.equal(c.state.oldAuthenticatorActive, true)
    assert.equal(c.state.requests.filter(r => r.path.endsWith('/mfa/replacement')).length, 1, 'No automatic mutation retries')
    await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }); c.state.pendingReplacement = { owner: 'other-device', sharedKey: 'unchanged-fixture-key' }
    await c.click('replacement.action'); await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.click('continue'); await c.page.getByText(c.label('replacement.setupUnavailable'), { exact: true }).waitFor()
    assert.equal(c.state.pendingReplacement.sharedKey, 'unchanged-fixture-key'); assert.equal(await c.page.locator('.mfa-qr').count(), 0); assert.equal(c.state.oldAuthenticatorActive, true); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }); await c.click('replacement.action'); const hold = c.hold()
    await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.click('continue'); await hold.started.promise
    await c.page.locator('dialog form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    assert.equal(c.state.requests.filter(r => r.path.endsWith('/mfa/replacement')).length, 1)
    await c.page.evaluate(() => { window.__offset += 301_000 }); hold.release.resolve()
    await c.page.getByText(c.label('replacement.expired'), { exact: true }).waitFor(); assert.equal(await c.page.locator('.mfa-qr').count(), 0); assert.equal(c.state.oldAuthenticatorActive, true); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }); await c.click('replacement.action'); const hold = c.hold()
    await c.page.getByLabel(c.label('password'), { exact: true }).fill(password); await c.click('continue'); await hold.started.promise
    c.state.ordinary = true; await c.page.evaluate(() => window.__loginCustomer()); hold.release.resolve()
    await c.page.waitForFunction(() => window.__snapshot().user === '5'); assert.equal(await c.page.locator('dialog[open]').count(), 0)
    assert.equal((await c.context.cookies()).find(cookie => cookie.name === 'fixture_refresh').value, '5'); await c.close(); passed++
  }
  for (const id of [1, 84]) {
    const c = await setup({ role: 1, enabled: true, authorized: true }); await c.replace(); const hold = c.hold()
    await c.page.getByLabel(c.label('code'), { exact: true }).fill('654321'); await c.click('replacement.confirm'); await hold.started.promise
    await c.page.evaluate(t => window.__auth.setSession({ accessToken: t }), token(id, id === 1 ? 1 : 5, 'new-login')); hold.release.resolve()
    await c.page.waitForFunction(() => !document.querySelector('dialog[open]')); assert.equal(await c.page.evaluate(() => window.__snapshot().user), String(id)); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }); await c.replace()
    await c.page.evaluate(() => { history.pushState({}, '', '/elsewhere'); dispatchEvent(new PopStateEvent('popstate')) }); await c.page.waitForFunction(() => !document.querySelector('dialog[open]'))
    assert.equal(await c.page.locator('.mfa-qr').count(), 0); assert.equal(c.state.oldAuthenticatorActive, true); await c.close(); passed++
  }
  {
    const c = await setup({ role: 1, enabled: true, authorized: true }), second = await c.context.newPage()
    second.on('pageerror', error => c.state.errors.push(error.message)); await second.goto(origin + '/account'); await second.waitForFunction(() => window.__snapshot?.().user === '1')
    await second.evaluate(() => { window.__nativeLogout = 0; window.addEventListener('storage', event => { if (event.key === 'ecafe.browserLogout' && event.isTrusted) window.__nativeLogout++ }) })
    await c.replace(); const hold = c.hold(); await c.page.getByLabel(c.label('code'), { exact: true }).fill('654321'); await c.click('replacement.confirm'); await hold.started.promise
    c.state.revoked = true
    for (const client of c.state.sockets.filter(s => s.ready && !s.closed)) { client.closed = true; client.socket.send('{"type":7,"allowReconnect":false}\x1e') }
    hold.release.resolve(); await c.page.getByRole('heading', { name: c.label('recoveryTitle') }).waitFor(); await second.waitForURL(origin + '/login'); await second.waitForFunction(() => window.__nativeLogout > 0)
    assert.equal(await second.evaluate(() => window.__snapshot().token), ''); assert.equal(await c.page.locator('.mfa-recovery-codes li').count(), 10); await c.close(); passed++
  }
  for (const language of ['az', 'en', 'ru']) for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
    const c = await setup({ language, width, theme }); await c.login(); await c.fit(); await c.page.screenshot({ path: path.join(out, `login-${language}-${width}-${theme}.png`), fullPage: true }); await c.close()
    const a = await setup({ role: 1, language, width, theme }); await a.enroll(); await a.fit(); await a.page.screenshot({ path: path.join(out, `enroll-${language}-${width}-${theme}.png`), fullPage: true })
    await a.page.getByLabel(a.label('code'), { exact: true }).fill('123456'); await a.click('confirmEnable'); await a.page.getByRole('heading', { name: a.label('recoveryTitle') }).waitFor(); await a.fit(); await a.page.screenshot({ path: path.join(out, `recovery-${language}-${width}-${theme}.png`), fullPage: true }); await a.close(); passed++
    const r = await setup({ role: 1, enabled: true, authorized: true, language, width, theme }); await r.page.getByText(r.label('replacement.available'), { exact: true }).waitFor(); await r.fit(); await r.page.screenshot({ path: path.join(out, `replacement-settings-${language}-${width}-${theme}.png`), fullPage: true })
    await r.replace(); await r.fit(); await r.page.screenshot({ path: path.join(out, `replacement-${language}-${width}-${theme}.png`), fullPage: true })
    await r.page.getByLabel(r.label('code'), { exact: true }).fill('654321'); await r.click('replacement.confirm'); await r.page.getByRole('heading', { name: r.label('recoveryTitle') }).waitFor(); await r.fit(); await r.page.screenshot({ path: path.join(out, `replacement-recovery-${language}-${width}-${theme}.png`), fullPage: true }); await r.close()
  }
  console.log(`PASS ${passed} MFA/replacement browser scenarios, real AuthProvider/SDK, roles1-6, server-only recovery grant, deadline/resume, stale/new login, real two-tab revocation and one-time recovery; 108 AZ/EN/RU responsive screenshots in ${out}`)
} finally { await browser.close() }
