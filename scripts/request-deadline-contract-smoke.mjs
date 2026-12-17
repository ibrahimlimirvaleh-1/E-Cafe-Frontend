import assert from 'node:assert/strict'
import vm from 'node:vm'
import path from 'node:path'
import { buildSync } from 'esbuild'

const code = buildSync({ stdin: { contents: "export {httpClient,fetchProtectedBlob,refreshAccessToken} from './src/shared/api/httpClient';export {saveAuthTokens,getAccessToken,getAuthRevision,clearAuthTokens} from './src/shared/auth/tokenStorage';export * from './src/shared/api/requestTimeoutPolicy'", resolveDir: path.resolve('.'), loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'DeadlineTest', platform: 'browser', define: { 'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api/v1' }), 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const flush = () => new Promise(resolve => setImmediate(resolve))
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
function lockManager() {
  let held = false; const queue = []
  function next() {
    if (held) return
    const job = queue.shift(); if (!job) return
    if (job.signal?.aborted) { next(); return }
    held = true; job.signal?.removeEventListener('abort', job.cancel)
    Promise.resolve().then(job.operation).then(job.resolve, job.reject).finally(() => { held = false; next() })
  }
  return { request(_name, options, fn) { const operation = typeof options === 'function' ? options : fn, signal = typeof options === 'function' ? undefined : options.signal; return new Promise((resolve, reject) => { const job = { operation, signal, resolve, reject, cancel: () => reject(signal.reason) }; signal?.addEventListener('abort', job.cancel, { once: true }); queue.push(job); next() }) } }
}
function setup({ locks } = {}) {
  const window = new EventTarget(), responses = [], requests = [], timers = new Map(); let now = 0, id = 0, expired = 0
  Object.assign(window, { location: { protocol: 'https:', pathname: '/confirm-email-change', origin: 'https://ecafe.test' }, localStorage: storage(), sessionStorage: storage() })
  window.addEventListener('ecafe:auth-expired', () => expired++)
  const sandbox = vm.createContext({ window, document: { cookie: '', documentElement: { lang: 'en' } }, console, ...(locks ? { navigator: { locks } } : {}), Event, CustomEvent, Headers, Response, FormData, Blob, URL, URLSearchParams, AbortController, AbortSignal, DOMException, atob, btoa, setTimeout: (fn, delay) => { const key = ++id; timers.set(key, { fn, at: now + delay }); return key }, clearTimeout: key => timers.delete(key), fetch(url, init) { requests.push({ url, init }); assert(responses.length, `Unexpected fetch ${url}`); return responses.shift().promise } })
  vm.runInContext(code, sandbox)
  return { api: sandbox.DeadlineTest, requests, timers, expired: () => expired, queue() { const d = deferred(); responses.push(d); return d }, async advance(ms) { now += ms; for (const [key, t] of [...timers]) if (t.at <= now) { timers.delete(key); t.fn() } await flush() } }
}
const json = (status, data) => new Response(JSON.stringify({ data }), { status, headers: { 'Content-Type': 'application/json' } })
let checks = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
for (const [method, body, limit] of [['GET', undefined, 30000], ['POST', JSON.stringify({ requestId: 'same-uuid' }), 60000], ['POST', new FormData(), 120000]]) {
  const h = setup(); h.api.saveAuthTokens({ accessToken: 'existing-session' }); const late = h.queue(), caller = new AbortController()
  const error = h.api.httpClient('/test', { method, body, signal: caller.signal }).catch(e => e)
  await h.advance(limit - 1); check(h.requests[0].init.signal.aborted, false)
  await h.advance(1); const result = await error
  check(result.statusCode, 0); check(result.code, 'RequestDeadlineExceeded'); check(caller.signal.aborted, false, 'Owner remains alive so unknown-result UI can render')
  check(h.requests.length, 1, 'No automatic write/read replay on timeout')
  late.resolve(json(401, {})); await flush(); check(h.api.getAccessToken(), 'existing-session'); check(h.expired(), 0, 'Late response cannot falsely log out')
  check(h.timers.size, 0)
}
{
  const h = setup(), late = h.queue(), caller = new AbortController(), reason = new DOMException('Left page', 'AbortError')
  const result = h.api.httpClient('/read', { signal: caller.signal }).catch(e => e)
  caller.abort(reason); check(await result, reason); check(h.requests[0].init.signal.aborted, true)
  late.resolve(json(200, {})); await flush(); check(h.timers.size, 0)
}
{
  const h = setup(), body = deferred(), started = deferred(), transport = h.queue()
  const p = h.api.httpClient('/stream', { timeoutMs: 10 }).catch(e => e)
  transport.resolve({ status: 200, ok: true, json() { started.resolve(); return body.promise } }); await started.promise
  await h.advance(10); check((await p).code, 'RequestDeadlineExceeded', 'Deadline includes response body')
  body.resolve({ data: 'late' }); await flush(); check(h.expired(), 0)
}
{
  const h = setup(), a = new AbortController(); h.api.saveAuthTokens({ accessToken: 'old-token' })
  const first = h.queue(), second = h.queue(), refresh = h.queue(), retry = h.queue()
  const one = h.api.httpClient('/one', { signal: a.signal }).catch(e => e), two = h.api.httpClient('/two')
  first.resolve(json(401, {})); second.resolve(json(401, {})); await flush(); await flush()
  check(h.requests.filter(r => r.url.endsWith('/user/refresh')).length, 1)
  a.abort(); check((await one).name, 'AbortError'); check(h.requests.find(r => r.url.endsWith('/user/refresh')).init.signal.aborted, false, 'One waiter cannot abort shared refresh')
  refresh.resolve(json(200, { accessToken: 'renewed' })); retry.resolve(json(200, 'ok'))
  check((await two).data, 'ok'); check(h.api.getAccessToken(), 'renewed'); check(h.requests.filter(r => r.url === '/api/v1/one').length, 1, 'Aborted waiter is not replayed')
}
{
  const locks = lockManager(), h = setup({ locks }); h.api.saveAuthTokens({ accessToken: 'old-token' })
  const old = h.queue(); const expired = h.api.refreshAccessToken().catch(e => e); await flush()
  await h.advance(15000); check((await expired).code, 'RefreshDeadlineExceeded'); check(h.expired(), 0); check(h.api.getAccessToken(), 'old-token')
  const next = h.queue(), recovered = h.api.refreshAccessToken(); await flush()
  check(h.requests.length, 1, 'Cookie lock remains held until physical old fetch settles')
  old.resolve(json(200, { accessToken: 'must-not-publish' })); await flush(); await flush()
  check(h.requests.length, 2, 'Later explicit refresh can proceed after bounded pending lock reset')
  check(h.api.getAccessToken(), 'old-token', 'Expired refresh cannot publish its late token')
  next.resolve(json(200, { accessToken: 'recovered' })); check((await recovered).accessToken, 'recovered')
}
{
  const locks = lockManager(), held = deferred(), owner = locks.request('ecafe.auth-cookie', () => held.promise), h = setup({ locks })
  const p = h.api.refreshAccessToken().catch(e => e); await h.advance(15000)
  check((await p).code, 'RefreshDeadlineExceeded'); check(h.requests.length, 0, 'Cookie-lock acquisition has a finite wait')
  held.resolve(); await owner; await flush(); check(h.requests.length, 0, 'Expired queued cookie operation never starts')
  const next = h.queue(), retry = h.api.refreshAccessToken(); await flush(); next.resolve(json(200, { accessToken: 'new' })); check((await retry).accessToken, 'new')
}
{
  const h = setup(), old = h.queue(), body = deferred(), parsing = deferred(); h.api.saveAuthTokens({ accessToken: 'old' })
  const p = h.api.refreshAccessToken().catch(e => e)
  old.resolve({ status: 401, ok: false, json() { parsing.resolve(); return body.promise } }); await parsing.promise; await h.advance(15000)
  check((await p).statusCode, 0); h.api.clearAuthTokens(); h.api.saveAuthTokens({ accessToken: 'different-login' })
  body.resolve({ code: 'SessionInvalid' }); await flush(); check(h.api.getAccessToken(), 'different-login'); check(h.expired(), 0)
}
{
  const h = setup(); check(h.api.requestTimeoutMs({ method: 'POST' }), 60000); check(h.api.requestTimeoutMs({ timeoutMs: 0 }), 30000); check(h.api.requestTimeoutMs({ timeoutMs: 500 }), 500)
}
console.log(`PASS ${checks} deadline, body, unknown-write, cancellation, shared refresh and cookie-lock assertions`)
