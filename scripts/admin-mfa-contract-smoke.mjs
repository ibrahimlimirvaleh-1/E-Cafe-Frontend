import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import { buildSync } from 'esbuild'

const source = buildSync({ stdin: { resolveDir: process.cwd(), contents: `export * from './src/shared/api/mfaApi'; export { ecafeApi } from './src/shared/api/ecafeApi'; export * from './src/shared/auth/tokenStorage'`, loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'Api', platform: 'browser', define: { 'import.meta.env': '{"VITE_API_BASE_URL":"/api/v1"}' } }).outputFiles[0].text
const storage = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) } }
function fixture() {
  const calls = [], queue = [], events = []
  const window = new EventTarget()
  Object.assign(window, { location: { protocol: 'https:', origin: 'https://ecafe.test', pathname: '/login' }, localStorage: storage(), sessionStorage: storage() })
  window.addEventListener('ecafe:auth-expired', e => events.push(e))
  const navigator = {}
  const context = vm.createContext({ window, document: { cookie: '', documentElement: { lang: 'en' } }, navigator, console, Event, CustomEvent, Headers, Response, FormData, Blob, URL, URLSearchParams, atob, btoa, setTimeout, clearTimeout, fetch: (url, init) => { calls.push({ url, init }); assert.ok(queue.length, 'Unexpected API call'); return queue.shift()() } })
  Object.assign(context, { AbortController, AbortSignal, DOMException })
  vm.runInContext(source, context)
  return { api: context.Api, calls, events, queue, window, navigator, respond(data, status = 200, code) { queue.push(() => Promise.resolve(new Response(JSON.stringify(status < 300 ? { data } : { code }), { status }))) } }
}
const challenge = { mfaRequired: true, challengeToken: 'nonsecret-challenge-fixture', expiresAt: new Date(Date.now() + 180_000).toISOString() }
const key = 'JBSWY3DPEHPK3PXP'
const enrollment = { sharedKey: key, authenticatorUri: `otpauth://totp/ECafe:test?secret=${key}&issuer=ECafe`, expiresAt: challenge.expiresAt }
const token = id => 'header.' + Buffer.from(JSON.stringify({ userId: String(id), roleId: '1', sessionId: 'A' + id, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url') + '.signature'
let passed = 0
{
  const f = fixture(); f.respond(challenge)
  const response = await f.api.ecafeApi.auth.login({ email: 'admin@fixture.test', password: 'fake-password' })
  assert.equal(f.api.isMfaChallenge(response), true)
  assert.equal(f.api.getAccessToken(), '')
  assert.equal(f.window.localStorage.getItem('ecafe.browserSession'), null)
  assert.equal(f.calls.length, 1); passed++
}
for (const bad of [null, [], { ...challenge, mfaRequired: 'true' }, { ...challenge, accessToken: token(1) }, { ...challenge, refreshToken: 'secret' }, { ...challenge, challengeToken: '' }, { ...challenge, expiresAt: 'bad' }]) {
  const f = fixture(); assert.throws(() => f.api.parseMfaChallenge(bad)); passed++
}
{
  const f = fixture(); f.respond({ accessToken: token(5) })
  const result = await f.api.ecafeApi.auth.login({ email: 'customer@fixture.test', password: 'fake-password' })
  assert.equal(result.accessToken, token(5)); assert.equal(f.api.isMfaChallenge(result), false); passed++
}
for (const code of ['000000', '123456', '0123456789abcdef0123456789abcdef']) {
  const f = fixture(); f.respond({ accessToken: token(1) })
  const result = await f.api.mfaApi.verify({ challengeToken: challenge.challengeToken, code })
  assert.equal(result.accessToken, token(1)); assert.equal(f.api.getAccessToken(), '', 'API does not create auth user before UI ownership validation')
  assert.equal(f.calls[0].init.credentials, 'include')
  assert.equal(f.calls[0].url, '/api/v1/user/mfa/verify')
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { challengeToken: challenge.challengeToken, code }); passed++
}
for (const [status, code, expected] of [[401, 'MfaInvalidCode', 'invalidCode'], [401, 'MfaChallengeInvalid', 'expired'], [403, 'MfaEnrollmentRequired', 'enrollmentRequired'], [409, 'MfaAlreadyEnabled', 'alreadyEnabled'], [401, 'InvalidCredentials', 'invalidPassword'], [429, 'TooManyRequests', 'rateLimited'], [503, 'Unavailable', 'failed']]) {
  const f = fixture(), original = token(5)
  f.api.saveAuthTokens({ accessToken: original }, { newLogin: true }); f.respond(null, status, code)
  await assert.rejects(f.api.mfaApi.verify({ challengeToken: challenge.challengeToken, code: '123456' }), error => f.api.mfaErrorKey(error) === expected)
  assert.equal(f.calls.length, 1); assert.equal(f.api.getAccessToken(), original); assert.equal(f.events.length, 0); passed++
}
{
  const f = fixture(), controller = new AbortController(); controller.abort()
  await assert.rejects(f.api.mfaApi.verify({ challengeToken: challenge.challengeToken, code: '123456' }, controller.signal)); assert.equal(f.calls.length, 0); passed++
}
{
  const f = fixture(); let resolve
  f.queue.push(() => new Promise(yes => { resolve = yes }))
  const pending = f.api.mfaApi.verify({ challengeToken: challenge.challengeToken, code: '123456' })
  f.api.saveAuthTokens({ accessToken: token(84) }, { newLogin: true })
  resolve(new Response(JSON.stringify({ data: { accessToken: token(1) } })))
  await assert.rejects(pending)
  assert.equal(f.api.getAccessToken(), token(84)); assert.equal(f.events.length, 0); passed++
}
{
  const f = fixture(); f.respond({ enabled: false, required: false, recoveryCodesRemaining: 0 }); f.respond(enrollment); f.respond({ recoveryCodes: ['0123456789abcdef0123456789abcdef'] }); f.respond({ recoveryCodes: ['123456789abcdef0123456789abcdef0'] })
  assert.equal((await f.api.mfaApi.status()).enabled, false)
  assert.equal((await f.api.mfaApi.enroll('fake-password')).sharedKey, key)
  assert.equal((await f.api.mfaApi.confirm('000000'))[0], '0123456789abcdef0123456789abcdef')
  assert.equal((await f.api.mfaApi.regenerate({ currentPassword: 'fake-password', code: '123456' }))[0], '123456789abcdef0123456789abcdef0')
  assert.deepEqual(f.calls.map(x => x.url), ['/api/v1/user/mfa/status', '/api/v1/user/mfa/enrollment', '/api/v1/user/mfa/enrollment/confirm', '/api/v1/user/mfa/recovery-codes']); passed++
}
for (const bad of [{ ...enrollment, authenticatorUri: 'https://qr.example/secret' }, { ...enrollment, authenticatorUri: 'javascript:alert(1)' }, { ...enrollment, authenticatorUri: 'otpauth://totp/Test?secret=DIFFERENT' }, { ...enrollment, sharedKey: '<script>' }, { ...enrollment, expiresAt: '' }]) {
  assert.throws(() => fixture().api.parseMfaEnrollment(bad)); passed++
}
for (const bad of [{}, { recoveryCodes: [] }, { recoveryCodes: ['short'] }, { recoveryCodes: ['<script>alert</script>'] }, { recoveryCodes: ['ABCD1234', 'ABCD1234'] }, { enabled: true, required: true, recoveryCodesRemaining: -1 }]) {
  const f = fixture(); assert.throws(() => 'enabled' in bad ? f.api.parseMfaStatus(bad) : f.api.parseRecoveryCodes(bad)); passed++
}
const handoff = JSON.parse(fs.readFileSync('docs/admin-mfa-ui-messages.json', 'utf8'))
const replacementStatus = { enabled: true, required: true, recoveryCodesRemaining: 9, canReplaceAuthenticator: true, recoveryAuthorizationExpiresAt: challenge.expiresAt }
{
  const f = fixture(), legacy = f.api.parseMfaStatus({ enabled: true, required: true, recoveryCodesRemaining: 4 })
  assert.equal(legacy.canReplaceAuthenticator, false); assert.equal(legacy.recoveryAuthorizationExpiresAt, null); passed++
}
for (const status of [replacementStatus, { ...replacementStatus, canReplaceAuthenticator: false, recoveryAuthorizationExpiresAt: null }, { ...replacementStatus, canReplaceAuthenticator: false, recoveryAuthorizationExpiresAt: '2020-01-01T00:00:00Z' }]) {
  const parsed = fixture().api.parseMfaStatus(status)
  assert.equal(parsed.canReplaceAuthenticator, status.canReplaceAuthenticator); assert.equal(parsed.recoveryAuthorizationExpiresAt, status.recoveryAuthorizationExpiresAt); passed++
}
for (const bad of [{ ...replacementStatus, enabled: false }, { ...replacementStatus, canReplaceAuthenticator: 'true' }, { ...replacementStatus, recoveryAuthorizationExpiresAt: null }, { ...replacementStatus, recoveryAuthorizationExpiresAt: 'invalid' }, { ...replacementStatus, recoveryAuthorizationExpiresAt: undefined }, { enabled: true, required: true, recoveryCodesRemaining: 1, recoveryAuthorizationExpiresAt: null }]) {
  assert.throws(() => fixture().api.parseMfaStatus(bad)); passed++
}
{
  const f = fixture(); f.respond(enrollment); f.respond(enrollment); f.respond({ recoveryCodes: ['0123456789abcdef0123456789abcdef'] })
  const first = await f.api.mfaApi.startReplacement('fake-password'), resumed = await f.api.mfaApi.startReplacement('fake-password')
  assert.equal(first.sharedKey, resumed.sharedKey); assert.equal(first.expiresAt, resumed.expiresAt)
  await f.api.mfaApi.confirmReplacement('654321')
  assert.deepEqual(f.calls.map(r => r.url), ['/api/v1/user/mfa/replacement', '/api/v1/user/mfa/replacement', '/api/v1/user/mfa/replacement/confirm'])
  assert.deepEqual(f.calls.map(r => JSON.parse(r.init.body)), [{ currentPassword: 'fake-password' }, { currentPassword: 'fake-password' }, { code: '654321' }]); passed++
}
for (const status of [400, 403, 409]) {
  const f = fixture(), original = token(1); f.api.saveAuthTokens({ accessToken: original }, { newLogin: true }); f.respond(null, status, 'MfaRecoveryAuthorizationInvalid')
  await assert.rejects(f.api.mfaApi.startReplacement('fake-password'), error => f.api.mfaErrorKey(error) === 'recoveryAuthorizationInvalid')
  assert.equal(f.api.getAccessToken(), original); assert.equal(f.events.length, 0); assert.equal(f.calls.length, 1); passed++
}
{
  const f = fixture(); f.respond(null, 409, '1148')
  await assert.rejects(f.api.mfaApi.startReplacement('fake-password'), error => f.api.mfaErrorKey(error) === 'recoveryAuthorizationInvalid'); passed++
}
{
  const f = fixture(); f.api.saveAuthTokens({ accessToken: token(1) }, { newLogin: true }); f.api.recordBrowserSession(token(84))
  await assert.rejects(f.api.mfaApi.confirmReplacement('654321')); assert.equal(f.calls.length, 0); passed++
}
{
  const f = fixture(); let release, tail = Promise.resolve()
  f.navigator.locks = { request: (_key, operation) => { const next = tail.then(operation); tail = next.catch(() => {}); return next } }
  f.queue.push(() => new Promise(resolve => { release = resolve })); f.respond({ accessToken: token(84) })
  const finish = f.api.mfaApi.confirmReplacement('654321'), login = f.api.ecafeApi.auth.login({ email: 'new@fixture.test', password: 'fake-password' })
  await new Promise(resolve => setImmediate(resolve)); assert.equal(f.calls.length, 1)
  release(new Response(JSON.stringify({ data: { recoveryCodes: ['0123456789abcdef0123456789abcdef'] } })))
  await finish; await login
  assert.deepEqual(f.calls.map(r => r.url), ['/api/v1/user/mfa/replacement/confirm', '/api/v1/user/login']); passed++
}
const replacementHandoff = JSON.parse(fs.readFileSync('docs/mfa-authenticator-recovery-ui-messages.json', 'utf8'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
  assert.deepEqual(Object.fromEntries(Object.entries(catalog).filter(([key]) => key.startsWith('ui.mfaReplacement.'))), replacementHandoff[language]); passed++
}
{
  const f = fixture(); let tail = Promise.resolve(), release
  f.navigator.locks = { request: (_name, action) => { const next = tail.then(action); tail = next.catch(() => {}); return next } }
  f.queue.push(() => new Promise(resolve => { release = resolve }))
  f.respond({ accessToken: token(84) })
  const update = f.api.mfaApi.confirm('123456'), login = f.api.ecafeApi.auth.login({ email: 'new@fixture.test', password: 'fake-password' })
  await new Promise(resolve => setImmediate(resolve)); assert.equal(f.calls.length, 1)
  release(new Response(JSON.stringify({ data: { recoveryCodes: ['0123456789abcdef0123456789abcdef'] } })))
  await update; await login
  assert.deepEqual(f.calls.map(r => r.url), ['/api/v1/user/mfa/enrollment/confirm', '/api/v1/user/login']); passed++
}
{
  const f = fixture(); f.api.saveAuthTokens({ accessToken: token(1) }, { newLogin: true }); f.api.recordBrowserSession(token(84))
  await assert.rejects(f.api.mfaApi.confirm('123456')); assert.equal(f.calls.length, 0); passed++
}
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
  assert.deepEqual(Object.fromEntries(Object.entries(catalog).filter(([key]) => key.startsWith('ui.mfa.'))), handoff[language]); passed++
}
console.log(`PASS ${passed} MFA API/schema/secret-storage/error-isolation/localization contracts`)
