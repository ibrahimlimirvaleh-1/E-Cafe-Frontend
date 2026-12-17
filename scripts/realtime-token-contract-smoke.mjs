import assert from 'node:assert/strict'
import vm from 'node:vm'
import { buildSync } from 'esbuild'

const bundle = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `export { createRealtimeTokenProvider, needsRealtimeTokenRefresh } from './src/shared/realtime/realtimeToken'; export { saveAuthTokens, clearAuthTokens, getAccessToken, getAuthRevision, markManualLogout, recordBrowserSession } from './src/shared/auth/tokenStorage'; export { refreshAccessToken } from './src/shared/api/httpClient';` }, bundle: true, write: false, format: 'iife', globalName: 'Fixture', platform: 'browser', define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api/v1' }), 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const storage = () => { const map = new Map(); return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) } }

function setup(lifetime = 600) {
  // Match the browser cancellation APIs used by the real transport.
  let clock = 1_800_000_000_000
  let current = true
  const requests = [], responses = [], events = []
  const window = new EventTarget()
  Object.assign(window, { location: { protocol: 'https:', origin: 'https://fixture.test', pathname: '/account' }, localStorage: storage(), sessionStorage: storage() })
  window.addEventListener('ecafe:auth-expired', event => events.push(event))
  const context = vm.createContext({ window, document: { cookie: '', documentElement: { lang: 'en' } }, navigator: { onLine: true }, console, Event, CustomEvent, Headers, Response, FormData, Blob, URL, URLSearchParams, atob, btoa, setTimeout, clearTimeout, Date: class extends Date { static now() { return clock } }, fetch: (url, init) => { requests.push({ url, init }); assert.ok(responses.length, 'Unexpected refresh'); return responses.shift().promise } })
  Object.assign(context, { AbortController, AbortSignal, DOMException })
  vm.runInContext(bundle, context)
  const api = context.Fixture
  const token = (seconds = 600, id = '42', sid = 'A') => 'header.' + Buffer.from(JSON.stringify({ userId: id, roleId: '5', sessionId: sid, sessionVersion: 1, exp: Math.floor(clock / 1000) + seconds })).toString('base64url') + '.signature'
  api.saveAuthTokens({ accessToken: token(lifetime) }, { newLogin: true })
  const provider = api.createRealtimeTokenProvider(() => current)
  return { api, provider, window, requests, events, token, advance: ms => { clock += ms }, invalidate: () => { current = false }, queue() { const response = deferred(); responses.push(response); return response }, ok: token => new Response(JSON.stringify({ data: { accessToken: token } }), { status: 200 }), denied: status => new Response(JSON.stringify({ code: 'SessionInvalid' }), { status }) }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
let passed = 0
for (const lifetime of [-300, -1, 0, 15, 30]) {
  const c = setup(lifetime), response = c.queue(), fresh = c.token(600)
  const first = c.provider.get(), second = c.provider.get()
  await tick()
  assert.equal(c.requests.length, 1)
  response.resolve(c.ok(fresh))
  assert.equal(await first, fresh); assert.equal(await second, fresh)
  assert.equal(await c.provider.get(), fresh)
  assert.equal(c.requests.length, 1)
  assert.equal(c.events.length, 0)
  passed++
}
{
  const c = setup()
  assert.equal(await c.provider.get(), c.api.getAccessToken())
  assert.equal(c.requests.length, 0)
  c.advance(580_000)
  const response = c.queue(), fresh = c.token()
  const pending = c.provider.get(); await tick(); response.resolve(c.ok(fresh))
  assert.equal(await pending, fresh)
  passed++
}
for (const status of [401, 403]) {
  const c = setup(), response = c.queue(), pending = c.provider.get({ force: true })
  await tick(); response.resolve(c.denied(status))
  await assert.rejects(pending)
  assert.equal(c.events.length, 1)
  assert.equal(c.api.getAccessToken(), '')
  assert.equal(c.provider.canRetry(), false)
  await assert.rejects(c.provider.get())
  assert.equal(c.requests.length, 1)
  passed++
}
for (const status of [0, 503]) {
  const c = setup(-1), response = c.queue(), old = c.api.getAccessToken(), pending = c.provider.get()
  await tick()
  if (status) response.resolve(new Response('{}', { status }))
  else response.reject(new TypeError('network'))
  await assert.rejects(pending)
  await assert.rejects(c.provider.get())
  assert.equal(c.requests.length, 1, 'failed refresh has cooldown')
  assert.equal(c.api.getAccessToken(), old)
  assert.equal(c.events.length, 0)
  c.advance(31_000)
  const retry = c.queue(), fresh = c.token(), recovery = c.provider.get()
  await tick(); retry.resolve(c.ok(fresh))
  assert.equal(await recovery, fresh)
  assert.equal(c.provider.canRetry(), true)
  passed++
}
{
  const c = setup(10), response = c.queue(), fresh = c.token(), pending = c.provider.get()
  const http = c.api.refreshAccessToken()
  await tick(); assert.equal(c.requests.length, 1)
  response.resolve(c.ok(fresh))
  assert.equal(await pending, fresh); assert.equal((await http).accessToken, fresh)
  passed++
}
{
  const c = setup(10), response = c.queue(), pending = c.provider.get()
  await tick()
  const fresh = c.token(600)
  c.api.saveAuthTokens({ accessToken: fresh })
  response.resolve(c.denied(401))
  assert.equal(await pending, fresh, 'stale refresh null must accept current same-session fresh token')
  assert.equal(c.provider.canRetry(), true)
  assert.equal(await c.provider.get(), fresh)
  assert.equal(c.events.length, 0)
  passed++
}
for (const id of ['42', '84']) {
  const c = setup(10), response = c.queue(), pending = c.provider.get()
  await tick()
  const next = c.token(600, id, 'B')
  c.invalidate(); c.api.saveAuthTokens({ accessToken: next }, { newLogin: true })
  response.resolve(c.denied(401))
  await assert.rejects(pending)
  assert.equal(c.api.getAccessToken(), next)
  assert.equal(c.events.length, 0)
  assert.equal(c.provider.canRetry(), false)
  passed++
}
{
  const c = setup(10), response = c.queue(), pending = c.provider.get()
  await tick(); c.invalidate(); c.api.markManualLogout(); c.api.clearAuthTokens()
  response.resolve(c.ok(c.token()))
  await assert.rejects(pending)
  assert.equal(c.api.getAccessToken(), '')
  assert.equal(c.events.length, 0)
  passed++
}
for (const lifetime of [15, 600]) {
  const c = setup(lifetime), old = c.api.getAccessToken()
  c.api.recordBrowserSession(c.token(600, '84', 'B'))
  const pointer = c.window.localStorage.getItem('ecafe.browserSession')
  assert.equal(c.provider.canRetry(), true)
  assert.equal(await c.provider.get({ force: true }), old, 'valid tab-local JWT does not need the sibling cookie')
  assert.equal(c.requests.length, 0)
  c.advance((lifetime + 1) * 1000)
  await assert.rejects(c.provider.get())
  assert.equal(c.requests.length, 0, 'old tab must not refresh the new shared cookie')
  assert.equal(c.window.localStorage.getItem('ecafe.browserSession'), pointer)
  assert.equal(c.api.getAccessToken(), old)
  assert.equal(c.events.length, 0)
  passed++
}
{
  const c = setup(), old = c.api.getAccessToken(), response = c.queue(), pending = c.provider.get({ force: true })
  await tick(); c.api.recordBrowserSession(c.token(600, '84', 'B'))
  response.resolve(c.ok(c.token()))
  assert.equal(await pending, old)
  assert.equal(c.provider.canRetry(), true)
  assert.equal(c.events.length, 0)
  passed++
}
console.log(`PASS ${passed} realtime token contracts: expiry/margin, coalescing, 401/403 stop, transient cooldown/recovery, null-refresh race, sibling cookie ownership and stale-login isolation`)
