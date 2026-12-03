import assert from 'node:assert/strict'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://ecafe.test', key = 'ecafe.browserLogout', cookie = 'ecafe_refresh_token'
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const waitFor = async check => { const until = Date.now() + 7000; while (!check()) { assert.ok(Date.now() < until, 'Mock activity timed out'); await new Promise(resolve => setTimeout(resolve, 10)) } }
const bundle = buildSync({
  stdin: { resolveDir: path.resolve('.'), loader: 'tsx', contents: `
    import React, { StrictMode } from 'react'
    import { createRoot } from 'react-dom/client'
    import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'
    import { AuthProvider, useAuth } from './src/shared/auth/AuthContext'
    import { getAccessToken, hasManualLogoutMarker, publishBrowserLogout } from './src/shared/auth/tokenStorage'
    import { refreshAccessToken } from './src/shared/api/httpClient'
    import { ecafeApi } from './src/shared/api/ecafeApi'
    import { UserMenu } from './src/shared/layout/UserMenu'
    function Probe() {
      const auth = useAuth(), location = useLocation(), navigate = useNavigate()
      window.__auth = auth
      window.__refresh = () => refreshAccessToken({ notifyOnFailure: false })
      window.__publish = publishBrowserLogout
      window.__navigate = navigate
      window.__loginViaApi = async sid => {
        const tokens = await ecafeApi.auth.login({ email: sid + '@fixture.test', password: 'Test-only-password' })
        window.__auth.setSession(tokens)
      }
      window.__snapshot = () => ({ user: auth.user, ready: auth.isAuthReady, verified: auth.isProfileVerified,
        path: location.pathname, status: auth.realtimeStatus, token: getAccessToken(), manual: hasManualLogoutMarker() })
      return <><UserMenu /><output>{auth.user?.userId || 'anonymous'}</output></>
    }
    createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><AuthProvider><Probe /></AuthProvider></BrowserRouter></StrictMode>)
  ` },
  bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api/v1' }), 'process.env.NODE_ENV': '"development"' },
}).outputFiles[0].text
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const failures = []
let cases = 0
function backend() {
  const sessions = new Map(), state = { sessions, logouts: [], logoutStatus: 204, logoutHold: null, serverClose: false }
  state.session = (sid, userId = '42', version = 0) => { const session = { sid, userId, version, active: true }; sessions.set(sid, session); return session }
  state.first = state.session('browser-session-one')
  return state
}
const jwt = session => 'header.' + Buffer.from(JSON.stringify({ userId: session.userId, name: 'User' + session.userId, surname: 'Fixture', roleId: '5',
  sessionId: session.sid, sessionVersion: session.version, exp: Math.floor(Date.now() / 1000) + 600, restaurantRoles: [], restaurantIds: [], permissions: [] })).toString('base64url') + '.signature'
const profile = session => ({ userId: session.userId, name: 'User' + session.userId, surname: 'Fixture', roleId: 5, isActive: true, profiles: [] })
const claims = token => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
const refreshCookie = session => 'refresh-fixture-' + session.sid

async function newContext(session) {
  const context = await browser.newContext()
  await context.addCookies([{ name: cookie, value: refreshCookie(session), url: origin, secure: true, httpOnly: true, sameSite: 'Lax' }])
  return context
}
async function client(server, context, { socket = true, offline = false, blockedSignal = false } = {}) {
  const page = await context.newPage(), state = { sockets: [], requests: [], holds: [], pending: 0 }
  await page.addInitScript(({ offline, blockedSignal, key }) => {
    localStorage.setItem('ecafe.language', 'en')
    window.__identity = Math.random()
    window.__nativeStorageEvents = []
    window.__delayedStorage = []
    window.__holdLogoutDelivery = false
    if (offline) Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    const add = window.addEventListener.bind(window), remove = window.removeEventListener.bind(window), handlers = new Map()
    add('storage', event => { if (event.key === key) window.__nativeStorageEvents.push({ value: event.newValue, trusted: event.isTrusted }) })
    window.addEventListener = (name, callback, options) => {
      if (name !== 'storage' || typeof callback !== 'function') return add(name, callback, options)
      const wrapped = event => {
        if (window.__holdLogoutDelivery && event.key === key) window.__delayedStorage.push(() => callback(event))
        else callback(event)
      }
      handlers.set(callback, wrapped); return add(name, wrapped, options)
    }
    window.removeEventListener = (name, callback, options) => remove(name, handlers.get(callback) || callback, options)
    if (blockedSignal) {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) { if (name === key) throw new DOMException('Storage unavailable', 'SecurityError'); return set.call(this, name, value) }
    }
  }, { offline, blockedSignal, key })
  page.on('pageerror', error => failures.push(error.message))
  await page.routeWebSocket('**/hubs/user-events*', socket => {
    const entry = { socket, ready: false, closed: false }; state.sockets.push(entry)
    socket.onMessage(message => { for (const part of message.toString().split('\x1e').filter(Boolean)) if (JSON.parse(part).protocol) { socket.send('{}\x1e'); entry.ready = true } })
    socket.onClose(() => { entry.closed = true })
  })
  const ping = setInterval(() => { for (const c of state.sockets) if (c.ready && !c.closed) { try { c.socket.send('{"type":6}\x1e') } catch {} } }, 3000)
  const json = (route, data, status = 200, headers = {}) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify({ data }) })
  const deny = (route, status = 401) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code: 'SessionInvalid', message: 'Fixture denial' }) })
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname, headers = await request.allHeaders()
    if (url.origin !== origin) return route.abort()
    if (p === '/probe.js') return route.fulfill({ contentType: 'text/javascript', body: bundle })
    if (p === '/hubs/user-events/negotiate') {
      if (!socket) return route.abort()
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    }
    if (!p.startsWith('/api/')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="root"></div><script src="/probe.js"></script>' })
    const rawCookie = (headers.cookie || '').split(';').map(item => item.trim()).find(item => item.startsWith(cookie + '='))?.slice(cookie.length + 1)
    const sid = rawCookie?.startsWith('refresh-fixture-') ? rawCookie.slice('refresh-fixture-'.length) : undefined
    const fromCookie = server.sessions.get(sid)
    let fromToken
    try { fromToken = server.sessions.get(claims(headers.authorization?.slice(7)).sessionId) } catch {}
    const row = { path: p, sid, authorization: headers.authorization, method: request.method() }; state.requests.push(row)
    const held = state.holds.find(h => !h.used && h.path === p)
    if (held) { held.used = true; held.started.resolve() }
    if (p === '/api/v1/user/refresh') {
      const data = fromCookie?.active ? { accessToken: jwt(fromCookie) } : null
      if (held) await held.release.promise
      return data ? json(route, data, 200, { 'Set-Cookie': cookie + '=' + refreshCookie(fromCookie) + '; Path=/; Secure; HttpOnly; SameSite=Lax' }) : deny(route)
    }
    if (p === '/api/v1/user/login') {
      const session = server.sessions.get(JSON.parse(request.postData()).email.split('@')[0])
      if (held) await held.release.promise
      return session ? json(route, { accessToken: jwt(session) }, 200, { 'Set-Cookie': cookie + '=' + refreshCookie(session) + '; Path=/; Secure; HttpOnly; SameSite=Lax' }) : deny(route)
    }
    if (p === '/api/v1/profile') {
      state.pending++
      const data = fromToken?.active ? profile(fromToken) : null
      if (held) await held.release.promise
      try { return data ? await json(route, data) : await deny(route) } finally { state.pending-- }
    }
    if (p === '/api/v1/user/logout' || p === '/api/v1/user/logout-all') {
      server.logouts.push(row)
      const hold = server.logoutHold; server.logoutHold = null
      if (hold) { hold.started.resolve(); await hold.release.promise }
      if (server.logoutStatus !== 204) return server.logoutStatus === 0 ? route.abort() : deny(route, server.logoutStatus)
      if (p.endsWith('logout-all')) {
        for (const session of server.sessions.values()) if (session.userId === fromToken?.userId) session.active = false
      } else if (fromCookie) fromCookie.active = false
      if (server.serverClose) for (const c of server.clients || []) for (const entry of c.state.sockets) if (entry.ready && !entry.closed) entry.socket.send('{"type":7,"allowReconnect":false}\x1e')
      return route.fulfill({ status: 204, headers: { 'Set-Cookie': cookie + '=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0' } })
    }
    return json(route, {})
  })
  const instance = {
    page, context, state,
    hold(path) { const held = { path, started: deferred(), release: deferred() }; state.holds.push(held); return held },
    async open() {
      await page.goto(origin + '/account')
      await page.waitForFunction(() => window.__snapshot?.().verified)
      await waitFor(() => !state.pending)
      this.identity = await page.evaluate(() => window.__identity)
    },
    async active(session) {
      // Cookie-lock promises may resolve before React commits setSession's render.
      await page.waitForFunction(id => window.__snapshot().user?.userId === id, session.userId)
      assert.equal(await page.evaluate(() => window.__snapshot().user?.userId), session.userId)
      assert.equal(claims(await page.evaluate(() => window.__snapshot().token)).sessionId, session.sid)
      assert.equal(await page.evaluate(() => window.__identity), this.identity, 'No full-page reload')
    },
    async out() {
      await page.waitForFunction(() => window.__snapshot?.().user === null && window.__snapshot().path === '/login', null, { timeout: 5000 })
      assert.equal(await page.evaluate(() => window.__snapshot().token), '')
      assert.equal(await page.evaluate(() => window.__identity), this.identity)
    },
    async logout(all = false) {
      await page.evaluate(all => { window.__logoutResult = 'pending'; window.__auth[all ? 'logoutAll' : 'logout']().then(() => window.__logoutResult = 'success', () => window.__logoutResult = 'failure') }, all)
    },
    async login(session) {
      await context.addCookies([{ name: cookie, value: refreshCookie(session), url: origin, secure: true, httpOnly: true, sameSite: 'Lax' }])
      await page.evaluate(token => window.__auth.setSession({ accessToken: token }), jwt(session))
      await page.waitForFunction(() => window.__snapshot().verified)
      await this.active(session)
    },
    async close() { clearInterval(ping); await page.close() },
  }
  server.clients ||= []; server.clients.push(instance)
  await instance.open()
  return instance
}
async function pair(options = {}, server = backend()) {
  const context = await newContext(server.first), a = await client(server, context, options.a), b = await client(server, context, options.b)
  return { server, context, a, b, async close() { await a.close(); await b.close(); await context.close() } }
}
try {
  for (const all of [false, true]) for (const mode of ['normal', 'no-socket', 'offline']) {
    const c = await pair({ b: { socket: mode !== 'no-socket', offline: mode === 'offline' } })
    c.server.serverClose = mode === 'normal'
    await c.a.logout(all); await c.b.out(); await c.a.out()
    const events = await c.b.page.evaluate(() => window.__nativeStorageEvents)
    assert.ok(events.some(event => event.trusted), 'A real second page received native shared-storage propagation')
    const signal = JSON.parse(events.find(event => event.value)?.value)
    assert.deepEqual(Object.keys(signal).sort(), ['id', 'sessionId', 'sessionVersion', 'userId', 'version'])
    assert.ok(!JSON.stringify(signal).includes('header.') && !JSON.stringify(signal).includes('refresh_token'), 'No credentials broadcast')
    const stored = await c.b.page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))
    assert.ok(!stored.includes('header.') && !stored.includes(refreshCookie(c.server.first)), 'Neither access nor refresh token is persisted')
    assert.ok(c.b.state.requests.some(r => r.path === '/api/v1/user/refresh' && r.sid === c.server.first.sid), 'Both pages actually used the same HttpOnly cookie session')
    await c.close(); cases++
  }
  {
    const c = await pair({ a: { blockedSignal: true } })
    c.server.serverClose = true
    await c.a.logout(); await c.b.out()
    assert.equal(await c.b.page.evaluate(() => window.__nativeStorageEvents.length), 0, 'No browser-logout signal was available')
    assert.ok(c.b.state.requests.some(r => r.path === '/api/v1/user/refresh'), 'Other-tab marker did not suppress authoritative expiry')
    await c.close(); cases++
  }
  for (const path of ['/api/v1/profile', '/api/v1/user/refresh']) {
    const c = await pair(), held = c.b.hold(path)
    await c.b.page.evaluate(path => { window.__heldWork = path.endsWith('refresh') ? window.__refresh() : (window.dispatchEvent(new Event('focus')), null) }, path)
    await held.started.promise
    await c.a.logout(); await c.b.out()
    held.release.resolve(); await c.b.page.evaluate(() => new Promise(resolve => setTimeout(resolve, 60)))
    await c.b.out(); await c.close(); cases++
  }
  for (const id of ['42', '84']) {
    const c = await pair(), hold = { started: deferred(), release: deferred() }; c.server.logoutHold = hold
    await c.b.page.evaluate(() => window.__holdLogoutDelivery = true)
    await c.a.logout(); await hold.started.promise
    await c.b.page.waitForFunction(() => window.__delayedStorage.length > 0)
    const fresh = c.server.session('fresh-' + id, id)
    await c.b.login(fresh)
    await c.b.page.evaluate(() => { window.__holdLogoutDelivery = false; for (const deliver of window.__delayedStorage.splice(0)) deliver() })
    await c.b.active(fresh)
    hold.release.resolve(); await c.a.out(); await c.b.active(fresh)
    await c.close(); cases++
  }
  for (const path of ['/api/v1/profile', '/api/v1/user/refresh']) {
    const c = await pair(), held = c.b.hold(path)
    await c.b.page.evaluate(path => { window.__heldWork = path.endsWith('refresh') ? window.__refresh() : (window.dispatchEvent(new Event('focus')), null) }, path)
    await held.started.promise
    await c.a.logout(); await c.b.out()
    const fresh = c.server.session('held-fresh-' + path.split('/').at(-1), '84')
    await c.b.login(fresh); held.release.resolve()
    await c.b.page.evaluate(() => new Promise(resolve => setTimeout(resolve, 60)))
    await c.b.active(fresh); await c.close(); cases++
  }
  {
    const c = await pair()
    const initialRequests = c.b.state.requests.length
    for (const value of ['{broken', 'null', '[]', 'x'.repeat(1025), JSON.stringify({ version: 2, id: 'bad' }),
      JSON.stringify({ version: 1, id: '', userId: '42', sessionId: 'browser-session-one', sessionVersion: '0' })]) {
      const before = await c.b.page.evaluate(() => window.__nativeStorageEvents.length)
      await c.a.page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key, value })
      await c.b.page.waitForFunction(before => window.__nativeStorageEvents.length > before, before)
      await c.b.active(c.server.first); cases++
    }
    for (const patch of [{ userId: '84' }, { sessionId: 'older-session' }, { sessionVersion: '1' }]) {
      const signal = { version: 1, id: Math.random().toString(), userId: '42', sessionId: 'browser-session-one', sessionVersion: '0', ...patch }
      const before = await c.b.page.evaluate(() => window.__nativeStorageEvents.length)
      await c.a.page.evaluate(({ key, signal }) => localStorage.setItem(key, JSON.stringify(signal)), { key, signal })
      await c.b.page.waitForFunction(before => window.__nativeStorageEvents.length > before, before)
      await c.b.active(c.server.first); cases++
    }
    assert.equal(c.b.state.requests.length, initialRequests, 'Malformed/other-owner/other-session signals do not trigger requests')
    await c.close()
  }
  {
    const c = await pair(), before = c.b.state.requests.filter(r => r.path === '/api/v1/profile').length
    const signal = { version: 1, id: 'legacy-check', userId: '42', sessionId: '', sessionVersion: '' }
    await c.a.page.evaluate(({ key, signal }) => localStorage.setItem(key, JSON.stringify(signal)), { key, signal })
    await waitFor(() => c.b.state.requests.filter(r => r.path === '/api/v1/profile').length > before)
    await c.b.active(c.server.first); await c.close(); cases++
  }
  for (const all of [false, true]) for (const id of ['42', '84']) {
    const c = await pair()
    const fresh = c.server.session('switched-cookie-' + all + '-' + id, id)
    await c.b.login(fresh)
    await c.a.page.evaluate(() => window.__refresh())
    assert.equal(claims(await c.a.page.evaluate(() => window.__snapshot().token)).sessionId, c.server.first.sid, 'A must not silently adopt B refresh cookie identity')
    await c.a.logout(all); await c.a.out()
    assert.equal(c.server.logouts.length, 0, 'Stale A must not submit logout/logoutAll with B new shared cookie')
    assert.equal(fresh.active, true)
    assert.equal((await c.context.cookies()).find(item => item.name === cookie)?.value, refreshCookie(fresh))
    await c.b.active(fresh)
    assert.equal(await c.b.page.evaluate(() => localStorage.getItem('ecafe.manualLogoutAt')), null, 'Stale A must not persist a browser-wide logout marker for fresh B')
    await c.b.page.reload()
    await c.b.page.waitForFunction(() => window.__snapshot?.().verified)
    c.b.identity = await c.b.page.evaluate(() => window.__identity)
    await c.b.active(fresh)
    await c.close(); cases++
  }
  {
    const c = await pair(), held = c.a.hold('/api/v1/user/refresh')
    await c.a.page.evaluate(() => { window.__oldRefresh = window.__refresh() })
    await held.started.promise
    const fresh = c.server.session('new-cookie-after-refresh', '84')
    await c.b.login(fresh); held.release.resolve()
    await c.a.page.evaluate(() => window.__oldRefresh)
    assert.equal(claims(await c.a.page.evaluate(() => window.__snapshot().token)).sessionId, c.server.first.sid, 'Stale A refresh is not a login or browser-pointer owner')
    await c.a.logout(); await c.a.out()
    assert.equal(c.server.logouts.length, 0, 'Old refresh completion must not overwrite fresh browser identity and enable stale logout')
    await c.b.active(fresh); await c.close(); cases++
  }
  {
    const c = await pair()
    await c.b.page.evaluate(() => window.__holdLogoutDelivery = true)
    const signal = { version: 1, id: 'superseded', userId: '42', sessionId: 'browser-session-one', sessionVersion: '0' }
    await c.a.page.evaluate(({ key, signal }) => { localStorage.setItem(key, JSON.stringify(signal)); localStorage.removeItem(key) }, { key, signal })
    await c.b.page.waitForFunction(() => window.__delayedStorage.length > 0)
    await c.b.page.evaluate(() => { window.__holdLogoutDelivery = false; for (const deliver of window.__delayedStorage.splice(0)) deliver() })
    await c.b.active(c.server.first); await c.close(); cases++
  }
  {
    const c = await pair(), hold = { started: deferred(), release: deferred() }; c.server.logoutHold = hold
    await c.a.page.locator('.logout-action').click(); await hold.started.promise
    const fresh = c.server.session('source-fresh', '84')
    await c.a.login(fresh); await c.a.page.evaluate(() => window.__navigate('/fresh'))
    hold.release.resolve()
    await waitFor(() => !c.server.first.active)
    await c.a.page.evaluate(() => new Promise(resolve => setTimeout(resolve, 60)))
    await c.a.active(fresh)
    assert.equal(await c.a.page.evaluate(() => window.__snapshot().path), '/fresh', 'Late UserMenu completion cannot navigate the new login')
    await c.close(); cases++
  }
  for (const all of [false, true]) for (const status of [0, 401, 403, 503]) {
    const c = await pair(), remoteSession = c.server.session('independent-device')
    const remoteContext = await newContext(remoteSession), remote = await client(c.server, remoteContext)
    c.server.logoutStatus = status
    await c.a.logout(all); await c.a.out(); await c.b.out()
    await c.a.page.waitForFunction(() => window.__logoutResult === 'failure')
    assert.equal(c.server.first.active, true, 'Failed API did not fabricate server revocation')
    await remote.active(remoteSession)
    await remote.close(); await remoteContext.close(); await c.close(); cases++
  }
  {
    const c = await pair(), remoteSession = c.server.session('other-device')
    const remoteContext = await newContext(remoteSession), remote = await client(c.server, remoteContext)
    await c.a.logout(); await c.b.out(); await remote.active(remoteSession)
    assert.equal(remoteSession.active, true)
    await remote.close(); await remoteContext.close(); await c.close(); cases++
  }
  {
    const server = backend(), context = await newContext(server.first), a = await client(server, context)
    const b = await context.newPage()
    let started = false, release = deferred()
    await b.route('**/*', async route => {
      const p = new URL(route.request().url()).pathname
      if (p === '/probe.js') return route.fulfill({ contentType: 'text/javascript', body: bundle })
      if (p === '/api/v1/user/refresh') { started = true; await release.promise; return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { accessToken: jwt(server.first) } }) }) }
      if (p.startsWith('/api/')) return route.fulfill({ contentType: 'application/json', body: '{"data":{}}' })
      return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script src="/probe.js"></script>' })
    })
    await b.goto(origin + '/account'); await waitFor(() => started)
    await a.logout(); release.resolve(); await a.out()
    await b.waitForFunction(() => window.__snapshot?.().ready)
    assert.equal(await b.evaluate(() => window.__snapshot().user), null, 'Pending anonymous cookie restore cannot resurrect logged-out session')
    assert.equal(await b.evaluate(() => window.__snapshot().token), '')
    await a.close(); await b.close(); await context.close(); cases++
  }
  for (const all of [false, true]) for (const logoutStatus of [204, 503]) {
    const c = await pair(), hold = { started: deferred(), release: deferred() }; c.server.logoutHold = hold
    c.server.logoutStatus = logoutStatus
    const fresh = c.server.session('network-fresh-' + all, '84')
    await c.a.logout(all); await hold.started.promise; await c.b.out()
    await c.b.page.evaluate(sid => { window.__pendingLogin = window.__loginViaApi(sid) }, fresh.sid)
    const locks = await c.b.page.evaluate(() => navigator.locks.query())
    assert.ok(locks.pending.some(lock => lock.name === 'ecafe.auth-cookie'), 'Fresh login waits for old logout cookie response')
    assert.equal(c.b.state.requests.filter(r => r.path === '/api/v1/user/login').length, 0)
    hold.release.resolve(); await c.b.page.evaluate(() => window.__pendingLogin)
    await c.a.out(); await c.b.active(fresh)
    assert.equal((await c.context.cookies()).find(item => item.name === cookie)?.value, refreshCookie(fresh))
    await c.b.page.evaluate(() => window.__refresh()); await c.b.active(fresh)
    await c.close(); cases++
  }
  {
    const c = await pair(), held = c.a.hold('/api/v1/user/refresh'), fresh = c.server.session('network-after-old-refresh', '84')
    await c.a.page.evaluate(() => { window.__oldRefresh = window.__refresh() }); await held.started.promise
    await c.b.page.evaluate(sid => { window.__pendingLogin = window.__loginViaApi(sid) }, fresh.sid)
    const locks = await c.b.page.evaluate(() => navigator.locks.query())
    assert.ok(locks.pending.some(lock => lock.name === 'ecafe.auth-cookie'))
    held.release.resolve(); await c.b.page.evaluate(() => window.__pendingLogin)
    await c.b.active(fresh)
    assert.equal((await c.context.cookies()).find(item => item.name === cookie)?.value, refreshCookie(fresh), 'Late old refresh cookie cannot overwrite newer login cookie')
    await c.a.logout(); await c.a.out()
    assert.equal(c.server.logouts.length, 0)
    await c.b.page.reload(); await c.b.page.waitForFunction(() => window.__snapshot?.().verified)
    c.b.identity = await c.b.page.evaluate(() => window.__identity)
    await c.b.active(fresh); await c.close(); cases++
  }
  {
    const c = await pair(), held = c.b.hold('/api/v1/user/login'), fresh = c.server.session('queued-login-before-old-logout', '84')
    await c.b.page.evaluate(sid => { window.__pendingLogin = window.__loginViaApi(sid) }, fresh.sid)
    await held.started.promise
    await c.a.logout()
    held.release.resolve(); await c.b.page.evaluate(() => window.__pendingLogin)
    await c.a.out(); await c.b.active(fresh)
    assert.equal(c.server.logouts.length, 0, 'Queued logout rechecks browser identity under the cookie lock')
    assert.equal((await c.context.cookies()).find(item => item.name === cookie)?.value, refreshCookie(fresh))
    assert.equal(await c.b.page.evaluate(() => localStorage.getItem('ecafe.manualLogoutAt')), null)
    await c.close(); cases++
  }
  assert.deepEqual(failures, [])
  console.log(`PASS ${cases} true cross-tab logout cases: two pages/shared HttpOnly cookie/native storage, logout/logoutAll, socket/offline fallback, stale callbacks/relogin, no token sharing, failed API local-only intent and independent-device preservation`)
} finally { await browser.close() }
