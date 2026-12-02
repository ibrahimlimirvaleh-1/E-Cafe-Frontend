import assert from 'node:assert/strict'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://ecafe.test'
const bundle = buildSync({ stdin: { resolveDir: path.resolve('.'), loader: 'tsx', contents: `
  import React, { StrictMode } from 'react'
  import { createRoot } from 'react-dom/client'
  import { BrowserRouter, useLocation } from 'react-router-dom'
  import { AuthProvider, useAuth } from './src/shared/auth/AuthContext'
  import { getAccessToken } from './src/shared/auth/tokenStorage'
  import { ecafeApi } from './src/shared/api/ecafeApi'
  import { createUserSessionEventsConnection } from './src/shared/realtime/userSessionEvents'
  let allowed = true
  const policyProbe = createUserSessionEventsConnection({ onUserDeactivated() {}, onUserRoleChanged() {}, onRestaurantAccessChanged() {}, onNotificationsChanged() {}, shouldReconnect: () => allowed })
  window.__retryDelay = (count, enabled = true) => {
    allowed = enabled
    return policyProbe._reconnectPolicy.nextRetryDelayInMilliseconds({previousRetryCount: count, elapsedMilliseconds: 0, retryReason: new Error('fixture')})
  }
  function Probe() {
    const auth = useAuth(), location = useLocation()
    window.__auth = auth
    window.__login = async () => auth.setSession(await ecafeApi.auth.login({email:'B@fixture.test',password:'fake-test-password'}))
    window.__snapshot = () => ({ user: auth.user?.userId, status: auth.realtimeStatus, token: getAccessToken(), path: location.pathname, verified: auth.isProfileVerified })
    return <output>{auth.user?.userId || 'anonymous'}</output>
  }
  createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><AuthProvider><Probe /></AuthProvider></BrowserRouter></StrictMode>)
` }, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api/v1' }), 'process.env.NODE_ENV': '"development"' } }).outputFiles[0].text
const waitFor = async check => { const end = Date.now() + 8000; while (!check()) { assert.ok(Date.now() < end, 'Expected mock activity did not arrive'); await new Promise(resolve => setTimeout(resolve, 10)) } }
const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const claims = token => JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let passed = 0

async function setup(initialLifetime = 600, initialRejection = 0) {
  const context = await browser.newContext()
  await context.addCookies([{ name: 'fixture_refresh', value: 'A', url: origin, httpOnly: true, secure: true }])
  await context.addInitScript(() => {
    localStorage.setItem('ecafe.language', 'en')
    const RealDate = Date
    window.__clockOffset = 0
    window.Date = class extends RealDate { static now() { return RealDate.now() + window.__clockOffset } }
    window.__retries = new Map()
    window.__retryDelays = []
    const set = setTimeout.bind(window), clear = clearTimeout.bind(window)
    window.setTimeout = (handler, delay, ...args) => {
      const id = set(handler, delay, ...args)
      if ([10000, 20000, 40000, 60000].includes(delay)) {
        window.__retryDelays.push(delay)
        window.__retries.set(id, () => { clear(id); window.__retries.delete(id); handler(...args) })
      }
      return id
    }
    window.clearTimeout = id => { window.__retries.delete(id); clear(id) }
    window.__notifications = 0; window.__orderSync = 0
    window.addEventListener('ecafe:notifications-refresh', () => window.__notifications++)
    window.addEventListener('ecafe:orders-sync', () => window.__orderSync++)
  })
  const state = { offset: 0, refreshes: [], negotiations: [], profiles: 0, sockets: [], revoked: 0, refreshFailure: 0, network: false, errors: [] }
  const token = (sid, lifetime = 600) => 'header.' + Buffer.from(JSON.stringify({ userId: sid === 'A' ? '42' : '84', roleId: '5', sessionId: sid, sessionVersion: 1, exp: Math.floor((Date.now() + state.offset) / 1000) + lifetime })).toString('base64url') + '.signature'
  await context.routeWebSocket('**/hubs/user-events*', socket => {
    const accessToken = new URL(socket.url()).searchParams.get('access_token')
    const client = { socket, sid: claims(accessToken).sessionId, ready: false, closed: false }
    state.sockets.push(client)
    socket.onMessage(message => { for (const part of message.toString().split('\x1e').filter(Boolean)) if (JSON.parse(part).protocol) { socket.send('{}\x1e'); client.ready = true } })
    socket.onClose(() => { client.closed = true })
  })
  const ping = setInterval(() => { for (const c of state.sockets) if (c.ready && !c.closed) { try { c.socket.send('{"type":6}\x1e') } catch {} } }, 2000)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/probe.js') return route.fulfill({ contentType: 'text/javascript', body: bundle })
    if (p === '/api/v1/user/login') return route.fulfill({ contentType: 'application/json', headers: { 'Set-Cookie': 'fixture_refresh=B; Path=/; HttpOnly; Secure; SameSite=Lax' }, body: JSON.stringify({ data: { accessToken: token('B') } }) })
    if (p === '/api/v1/user/refresh') {
      const sid = req.headers().cookie?.includes('fixture_refresh=B') ? 'B' : 'A'
      state.refreshes.push(sid)
      if (state.network) return route.abort()
      if (state.revoked || state.refreshFailure) return route.fulfill({ status: state.revoked || state.refreshFailure, contentType: 'application/json', body: JSON.stringify({ code: state.revoked ? 'SessionInvalid' : 'Unavailable' }) })
      return json(route, { accessToken: token(sid, state.refreshes.length === 1 ? initialLifetime : 600) })
    }
    if (p === '/api/v1/profile') {
      state.profiles++
      const user = claims(req.headers().authorization.split(' ')[1])
      // Deliberately HTTP 200 even when the hub token has expired or session is revoked.
      return json(route, { userId: user.userId, roleId: 5, name: 'Fixture', isActive: true, profiles: [] })
    }
    if (p === '/hubs/user-events/negotiate') {
      const payload = claims(req.headers().authorization.split(' ')[1])
      state.negotiations.push(payload)
      if (initialRejection) {
        state.revoked = initialRejection
        return route.fulfill({ status: initialRejection, body: '{}' })
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    }
    if (p.startsWith('/api/')) return json(route, {})
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="root"></div><script src="/probe.js"></script>' })
  })
  const newPage = async () => {
    const page = await context.newPage()
    page.on('pageerror', error => state.errors.push(error.message))
    await page.goto(origin + '/account')
    if (initialRejection) await page.waitForURL(origin + '/login')
    else await page.waitForFunction(() => window.__snapshot?.().status === 'connected' && window.__snapshot().verified)
    return page
  }
  const page = await newPage()
  const closeTransport = (sid = 'A', automatic = false) => {
    const client = state.sockets.find(c => c.sid === sid && c.ready && !c.closed)
    client.closed = true
    if (automatic) client.socket.close({ code: 1006 })
    else client.socket.send('{"type":7,"allowReconnect":false}\x1e')
  }
  const advance = async ms => { state.offset += ms; await page.evaluate(offset => { window.__clockOffset = offset }, state.offset) }
  const retry = () => page.evaluate(() => { for (const run of [...window.__retries.values()]) run() })
  const close = async () => { clearInterval(ping); await context.close(); assert.deepEqual(state.errors, []) }
  return { context, page, state, newPage, closeTransport, advance, retry, close }
}

try {
  {
    const c = await setup(15)
    assert.equal(c.state.refreshes.length, 2, 'near-expiry startup refreshes before first negotiate')
    assert.ok(c.state.negotiations[0].exp * 1000 > Date.now() + 30_000)
    assert.deepEqual(await c.page.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 27].map(count => window.__retryDelay(count))), [0, 2000, 4000, 8000, 16000, 30000, null, null])
    assert.equal(await c.page.evaluate(() => window.__retryDelay(0, false)), null)
    await c.close(); passed++
  }
  for (const status of [401, 403]) {
    const c = await setup(600, status)
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), undefined)
    assert.equal(await c.page.evaluate(() => window.__retries.size), 0)
    assert.equal(c.state.negotiations.length, 1)
    assert.equal(c.state.refreshes.length, 2, 'failed initial transport performs one authoritative refresh')
    await c.close(); passed++
  }
  for (const automatic of [false, true]) {
    const c = await setup(), before = c.state.refreshes.length
    const notifications = await c.page.evaluate(() => window.__notifications)
    await c.advance(610_000)
    c.closeTransport('A', automatic)
    await waitFor(() => c.state.refreshes.length > before)
    if (!automatic) { await c.page.waitForFunction(() => window.__retries.size > 0); await c.retry() }
    await c.page.waitForFunction(() => window.__snapshot().status === 'connected')
    assert.equal(c.state.refreshes.length, before + 1)
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '42')
    assert.ok(c.state.negotiations.at(-1).exp * 1000 > Date.now() + c.state.offset + 30_000)
    assert.ok(await c.page.evaluate(before => window.__notifications > before, notifications))
    assert.ok(await c.page.evaluate(() => window.__orderSync > 0))
    await c.close(); passed++
  }
  for (const status of [401, 403]) for (const automatic of [false, true]) {
    const c = await setup(), starts = c.state.negotiations.length
    c.state.revoked = status
    c.closeTransport('A', automatic)
    await c.page.waitForURL(origin + '/login')
    await c.retry()
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), undefined)
    assert.equal(await c.page.evaluate(() => window.__retries.size), 0)
    assert.equal(c.state.negotiations.length, starts)
    await c.close(); passed++
  }
  for (const network of [false, true]) {
    const c = await setup(), before = c.state.refreshes.length
    await c.advance(610_000)
    c.state.refreshFailure = network ? 0 : 503; c.state.network = network
    c.closeTransport()
    await waitFor(() => c.state.refreshes.length > before)
    await c.page.waitForFunction(() => window.__retries.size > 0)
    await c.retry()
    await c.page.waitForFunction(() => window.__retries.size > 0)
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '42')
    assert.equal(c.state.refreshes.length, before + 1, 'cooldown prevents refresh spam')
    assert.deepEqual(await c.page.evaluate(() => window.__retryDelays.slice(-2)), [10000, 20000], 'manual retry increases its backoff')
    c.state.refreshFailure = 0; c.state.network = false
    await c.advance(31_000)
    await c.retry()
    await c.page.waitForFunction(() => window.__snapshot().status === 'connected')
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '42')
    await c.close(); passed++
  }
  {
    const c = await setup(), second = await c.newPage()
    await second.evaluate(() => window.__login())
    await second.waitForFunction(() => window.__snapshot().user === '84' && window.__snapshot().status === 'connected')
    const before = c.state.refreshes.length
    c.closeTransport('A')
    await c.page.waitForFunction(() => window.__retries.size > 0)
    await c.retry()
    await c.page.waitForFunction(() => window.__snapshot().status === 'connected')
    assert.equal(c.state.refreshes.length, before, 'older tab never uses the new shared refresh cookie')
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), '42')
    assert.equal(await second.evaluate(() => window.__snapshot().user), '84')
    const beforeNotifications = await c.page.evaluate(() => window.__notifications)
    c.state.sockets.findLast(socket => socket.sid === 'A' && socket.ready && !socket.closed).socket.send('{"type":1,"target":"NotificationsChanged","arguments":[]}\x1e')
    await c.page.waitForFunction(before => window.__notifications > before, beforeNotifications)
    const cookies = await c.context.cookies()
    assert.equal(cookies.find(cookie => cookie.name === 'fixture_refresh').value, 'B')
    await c.close(); passed++
  }
  console.log(`PASS ${passed} real-SDK realtime scenarios: startup/automatic/manual expiry with profile 200, terminal401/403 stop, 503/network recovery, notification sync and two-page cookie isolation`)
} finally { await browser.close() }
