import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://ecafe.test'
const bundle = buildSync({
  stdin: { resolveDir: path.resolve('.'), loader: 'tsx', contents: `
    import React, { StrictMode } from 'react'
    import { createRoot } from 'react-dom/client'
    import { BrowserRouter, useLocation } from 'react-router-dom'
    import { AuthProvider, useAuth } from './src/shared/auth/AuthContext'
    import { getAccessToken } from './src/shared/auth/tokenStorage'
    function Probe() {
      const auth = useAuth(), location = useLocation()
      window.__auth = auth
      window.__snapshot = () => ({ user: auth.user, ready: auth.isAuthReady, verified: auth.isProfileVerified,
        scope: auth.scopeRevision, status: auth.realtimeStatus, path: location.pathname, token: getAccessToken() })
      return <output>{auth.user?.userId || 'anonymous'}</output>
    }
    createRoot(document.getElementById('root')).render(
      <StrictMode><BrowserRouter><AuthProvider><Probe /></AuthProvider></BrowserRouter></StrictMode>)
  ` },
  bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api/v1' }), 'process.env.NODE_ENV': '"development"' },
}).outputFiles[0].text
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const failures = []
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
const denial = (route, status, code) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Fixture denial' }) })
const waitFor = async condition => {
  const until = Date.now() + 6000
  while (!condition()) { assert.ok(Date.now() < until, 'Expected mock activity did not arrive'); await new Promise(resolve => setTimeout(resolve, 10)) }
}

async function setup(role = 5) {
  const context = await browser.newContext()
  await context.addInitScript(role => {
    localStorage.setItem('ecafe.language', 'en')
    localStorage.setItem('ecafe.activeProfile.42', '1:' + role)
    window.__identity = Math.random()
    window.__notifications = 0
    window.__timers = new Map()
    window.__minuteTicks = new Map()
    window.addEventListener('ecafe:notifications-refresh', () => window.__notifications++)
    const set = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window)
    window.setTimeout = (handler, delay, ...args) => {
      const id = set(handler, delay, ...args)
      if (delay === 10000) window.__timers.set(id, () => { clear(id); window.__timers.delete(id); handler(...args) })
      return id
    }
    window.clearTimeout = id => { window.__timers.delete(id); clear(id) }
    const interval = window.setInterval.bind(window), clearInterval = window.clearInterval.bind(window)
    window.setInterval = (handler, delay, ...args) => {
      const id = interval(handler, delay, ...args)
      if (delay === 60000) window.__minuteTicks.set(id, () => handler(...args))
      return id
    }
    window.clearInterval = id => { window.__minuteTicks.delete(id); clearInterval(id) }
  }, role)
  const page = await context.newPage()
  page.on('pageerror', error => failures.push(error.message))
  const state = { profiles: [], refreshes: 0, version: 0, revoked: false, inactive: false, profileFailure: 0, refreshFailure: 0,
    networkFailure: false, expired: false, staffDenial: 0, denyHub: false, sockets: [], holds: [], pending: 0 }
  const assignments = () => [1, 5].includes(role) ? [] : [1, 2].map(id => ({ restaurantId: id, roleId: role, restaurantName: 'R' + id, isActive: true }))
  const profile = (id = '42') => ({ userId: id, name: 'User' + id, surname: 'Fixture', roleId: role, isActive: !state.inactive, profiles: assignments() })
  const token = (id = '42') => 'header.' + Buffer.from(JSON.stringify({ ...profile(id), roleId: String(role), exp: Math.floor(Date.now() / 1000) + 600,
    restaurantId: assignments()[0]?.restaurantId, restaurantRoles: assignments().map(p => p.restaurantId + ':' + p.roleId),
    restaurantIds: assignments().map(p => String(p.restaurantId)), permissions: [] , version: state.version })).toString('base64url') + '.signature'
  await page.routeWebSocket('**/hubs/user-events*', socket => {
    const client = { socket, ready: false, closed: false }; state.sockets.push(client)
    socket.onMessage(message => { for (const part of message.toString().split('\x1e').filter(Boolean)) if (JSON.parse(part).protocol) { socket.send('{}\x1e'); client.ready = true } })
    socket.onClose(() => { client.closed = true })
  })
  const ping = setInterval(() => { for (const client of state.sockets) if (client.ready && !client.closed) { try { client.socket.send('{"type":6}\x1e') } catch {} } }, 3000)
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p === '/probe.js') return route.fulfill({ contentType: 'text/javascript', body: bundle })
    if (p === '/hubs/user-events/negotiate') {
      if (state.denyHub) return denial(route, 401, 'SessionInvalid')
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    }
    if (p === '/api/v1/user/refresh') {
      state.refreshes++
      if (state.refreshFailure) return denial(route, state.refreshFailure, 'Unavailable')
      if (state.revoked) return denial(route, 401, 'SessionInvalid')
      state.expired = false; state.version++
      return json(route, { accessToken: token() })
    }
    if (p === '/api/v1/profile') {
      const request = { headers: route.request().headers() }; state.profiles.push(request); state.pending++
      const result = profile(JSON.parse(Buffer.from(request.headers.authorization.split('.')[1], 'base64url')).userId)
      const hold = state.holds.find(item => !item.used)
      if (hold) { hold.used = true; hold.started.resolve(); await hold.release.promise }
      try {
        if (hold?.result) return await json(route, hold.result)
        if (state.networkFailure) return await route.abort('internetdisconnected')
        if (state.staffDenial) return await denial(route, state.staffDenial, 'StaffProfileInactive')
        if (state.profileFailure) return await denial(route, state.profileFailure, 'Unavailable')
        if (state.revoked || state.expired) return await denial(route, 401, 'SessionInvalid')
        return await json(route, result)
      } finally { state.pending-- }
    }
    if (p.startsWith('/api/')) return json(route, {})
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="root"></div><script src="/probe.js"></script>' })
  })
  await page.goto(origin + '/account')
  await page.waitForFunction(() => window.__snapshot?.().verified && window.__snapshot().status === 'connected')
  await waitFor(() => state.pending === 0)
  const identity = await page.evaluate(() => window.__identity)
  return {
    page, state, context, token, identity,
    closeTransport(raw = false) {
      const socket = state.sockets.findLast(item => item.ready && !item.closed).socket
      if (raw) socket.close({ code: 1006 })
      else socket.send('{"type":7,"allowReconnect":false}\x1e')
    },
    async active(id = '42') {
      assert.equal(await page.evaluate(() => window.__snapshot().user?.userId), id)
      assert.equal(await page.evaluate(() => window.__identity), identity, 'No document refresh')
    },
    hold(result) { const item = { started: deferred(), release: deferred(), result }; state.holds.push(item); return item },
    async settle() { await waitFor(() => state.pending === 0); await page.evaluate(() => new Promise(requestAnimationFrame)) },
    async close() { clearInterval(ping); await context.close() },
  }
}

let cases = 0
try {
  for (const role of [1, 2, 3, 4, 5, 6]) {
    const c = await setup(role), before = c.state.refreshes
    c.state.revoked = true; c.closeTransport()
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    assert.ok(c.state.refreshes > before, 'Terminal close checks credentials immediately, without the retry or poll')
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), null)
    await c.close(); cases++
  }
  for (const status of [401, 403]) {
    const c = await setup(3); c.state.staffDenial = status; c.closeTransport()
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    await c.close(); cases++
  }
  {
    const c = await setup(); c.state.inactive = true; c.closeTransport()
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    await c.close(); cases++
  }
  for (const mode of ['503', 'network', 'refresh503', 'browserOffline']) {
    const c = await setup(), before = c.state.profiles.length
    if (mode === '503') c.state.profileFailure = 503
    if (mode === 'refresh503') { c.state.expired = true; c.state.refreshFailure = 503 }
    if (mode === 'network' || mode === 'browserOffline') c.state.networkFailure = true
    if (mode === 'browserOffline') await c.page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }))
    c.closeTransport()
    if (mode === 'browserOffline') {
      await c.page.waitForFunction(() => window.__snapshot().status === 'offline')
      assert.equal(c.state.profiles.length, before, 'Known offline browser defers network validation until online')
    } else { await waitFor(() => c.state.profiles.length > before) }
    await c.settle()
    await c.active(); assert.ok(await c.page.evaluate(() => window.__snapshot().token))
    c.state.profileFailure = 0; c.state.refreshFailure = 0; c.state.networkFailure = false
    await c.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); window.dispatchEvent(new Event('online')) })
    await c.page.waitForFunction(() => window.__snapshot().status === 'connected')
    await c.active(); await c.close(); cases++
  }
  for (const status of [401, 403]) {
    const c = await setup()
    c.state.refreshFailure = status
    await c.page.evaluate(() => window.dispatchEvent(new Event('online')))
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), null, 'A healthy profile response cannot hide authoritative refresh revocation')
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.profiles.length, held = c.hold()
    await c.page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await held.started.promise
    c.closeTransport()
    await c.page.evaluate(() => { for (let i = 0; i < 30; i++) window.dispatchEvent(new Event('focus')) })
    await c.page.evaluate(() => { for (const tick of window.__minuteTicks.values()) tick() })
    assert.equal(c.state.profiles.length, before + 1, 'Close/focus/StrictMode share one in-flight validation')
    held.release.resolve(); await c.settle(); await c.active()
    assert.equal(c.state.profiles.length, before + 2, 'One serialized post-close check follows the earlier in-flight response')
    await c.close(); cases++
  }
  {
    const c = await setup(), held = c.hold({ userId: '42', name: 'Old', surname: 'Response', roleId: 5, isActive: true, profiles: [] })
    await c.page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await held.started.promise
    c.state.revoked = true; c.closeTransport()
    held.release.resolve()
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    assert.equal(await c.page.evaluate(() => window.__snapshot().user), null, 'A pre-close healthy response cannot mask later server revocation')
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.profiles.length, held = c.hold()
    c.state.denyHub = true
    c.closeTransport(); await held.started.promise
    await c.page.evaluate(() => { for (const run of [...window.__timers.values()]) run() })
    await c.page.evaluate(() => window.dispatchEvent(new Event('focus')))
    assert.equal(c.state.profiles.length, before + 1, 'Retry waits for the existing authoritative check')
    held.release.resolve(); await c.settle(); await c.active()
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.profiles.length
    c.closeTransport(); await c.settle()
    c.state.denyHub = true; c.state.revoked = true
    await c.page.evaluate(() => { for (const run of [...window.__timers.values()]) run() })
    await c.page.waitForURL(origin + '/login', { timeout: 4000 })
    assert.ok(c.state.profiles.length > before + 1, 'A rejected retry start validates immediately instead of waiting another 10s')
    await c.close(); cases++
  }
  {
    const c = await setup(3), before = c.state.profiles.length
    const older = c.hold({ userId: '42', isActive: false, roleId: 3, profiles: [] })
    await c.page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await older.started.promise
    const newer = c.hold()
    c.state.sockets.at(-1).socket.send('{"type":1,"target":"UserRoleChanged","arguments":[{}]}\x1e')
    await newer.started.promise
    older.release.resolve()
    await c.page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)))
    await c.page.evaluate(() => { for (let i = 0; i < 20; i++) window.dispatchEvent(new Event('focus')) })
    assert.equal(c.state.profiles.length, before + 2, 'Older finalizer cannot detach newer forced access reconciliation')
    newer.release.resolve(); await c.settle(); await c.active()
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.profiles.length, held = c.hold()
    await c.page.evaluate(() => window.dispatchEvent(new Event('online')))
    await held.started.promise
    await c.page.evaluate(() => { for (let i = 0; i < 20; i++) window.dispatchEvent(new Event('online')) })
    assert.equal(c.state.profiles.length, before + 1, 'Compatible forced online/refresh checks coalesce as well')
    held.release.resolve(); await c.settle(); await c.active()
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.refreshes
    c.state.expired = true; c.closeTransport()
    await waitFor(() => c.state.refreshes > before); await c.settle()
    await c.page.evaluate(() => { for (const run of [...window.__timers.values()]) run() })
    await c.page.waitForFunction(() => window.__snapshot().status === 'connected')
    await c.active(); assert.equal(c.state.refreshes, before + 1)
    assert.ok(c.state.sockets.length >= 2, 'Expired access token refreshes and reconnects')
    await c.close(); cases++
  }
  {
    const c = await setup(), before = c.state.profiles.length
    c.closeTransport(true)
    await waitFor(() => c.state.profiles.length > before); await c.settle(); await c.active()
    await c.close(); cases++
  }
  for (const id of ['84', '42']) {
    const c = await setup(), held = c.hold({ userId: '42', isActive: false, roleId: 5, profiles: [] })
    c.closeTransport(); await held.started.promise
    await c.page.evaluate(token => { window.__auth.clearSession(); window.__auth.setSession({ accessToken: token }) }, c.token(id))
    await c.page.waitForFunction(id => window.__snapshot().user?.userId === id && window.__snapshot().verified, id)
    held.release.resolve(); await c.settle(); await c.active(id)
    await c.close(); cases++
  }
  {
    const c = await setup(3), held = c.hold({ userId: '42', isActive: false, roleId: 3, profiles: [] })
    c.closeTransport(); await held.started.promise
    await c.page.evaluate(() => window.__auth.selectProfile({ restaurantId: '2', roleId: '3' }))
    await c.page.waitForFunction(() => window.__snapshot().user.restaurantId === '2' && window.__snapshot().verified)
    await c.page.evaluate(() => window.__auth.selectProfile({ restaurantId: '1', roleId: '3' }))
    await c.page.waitForFunction(() => window.__snapshot().user.restaurantId === '1' && window.__snapshot().verified)
    held.release.resolve(); await c.settle(); await c.active()
    assert.equal(await c.page.evaluate(() => window.__snapshot().user.restaurantId), '1')
    await c.close(); cases++
  }
  {
    const first = await setup(), other = await setup()
    first.state.revoked = true; first.closeTransport()
    await first.page.waitForURL(origin + '/login')
    const before = await other.page.evaluate(() => window.__notifications)
    other.state.sockets.at(-1).socket.send('{"type":1,"target":"NotificationsChanged","arguments":[]}\x1e')
    await other.page.waitForFunction(before => window.__notifications > before, before)
    await other.active(); await first.close(); await other.close(); cases++
  }
  assert.deepEqual(failures, [])
  console.log(`PASS ${cases} realtime revocation scenarios: StrictMode, roles 1-6, eventless terminal/raw close, active refresh/reconnect, transient failure retention, coalesced validation, profile ABA, logout/relogin and independent-device notifications; all HTTP/WS mocked`)
} finally { await browser.close() }
