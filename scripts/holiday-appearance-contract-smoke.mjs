import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mock } from 'node:test'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, response, calls = []
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
globalThis.__holidayHttp = async (...args) => { calls.push(args); return { data: response } }
const bundle = await build({ stdin: { contents: "export * from './src/features/holidayAppearance/holidayApi';export * from './src/features/holidayAppearance/holidayPresets';export * from './src/features/holidayAppearance/publicHolidayCache';export * from './src/features/holidayAppearance/holidayRefresh';export * from './src/features/holidayAppearance/holidayRequestPolicy'", resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'http', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export const httpClient=(...a)=>globalThis.__holidayHttp(...a)' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
check(api.holidayKeys, ['newyear', 'novruz', 'ramazan', 'qurban', 'womens_day', 'victory_may', 'independence', 'national_salvation', 'armed_forces', 'sovereignty', 'independence_restoration', 'victory_november', 'flag_day', 'constitution', 'national_revival', 'solidarity'])
const initial = { enabled: false, presetKey: null, revision: 0, updatedAt: null, presetKeys: api.holidayKeys }
check(api.parseAdminHoliday(initial), initial)
for (const presetKey of api.holidayKeys) {
  check(api.parseAdminHoliday({ ...initial, enabled: true, presetKey }).presetKey, presetKey)
  check(api.parseAdminHoliday({ ...initial, presetKey }).enabled, false)
  check(api.parsePublicHoliday({ enabled: true, presetKey, revision: 1, freshness: 'current' }).presetKey, presetKey)
}
for (const patch of [{ enabled: undefined }, { enabled: 1 }, { enabled: true }, { presetKey: 'QURBAN' }, { presetKey: '' }, { presetKey: ' qurban' }, { presetKey: 'https://outside.invalid/script.js' }, { revision: -1 }, { revision: 1.5 }, { revision: 2147483648 }, { presetKeys: api.holidayKeys.slice(1) }, { presetKeys: [...api.holidayKeys].reverse() }, { updatedAt: '2026-12-16' }]) rejects(() => api.parseAdminHoliday({ ...initial, ...patch }))
check(api.parseAdminHoliday({ ...initial, updatedAt: '2026-12-16T12:00:00+00:00' }).updatedAt, '2026-12-16T12:00:00+00:00')
const current = { enabled: true, presetKey: 'newyear', revision: 7, freshness: 'current' }
for (const patch of [{ enabled: false }, { revision: null }, { presetKey: 'unknown' }, { freshness: 'fresh' }, { presetKey: null }]) rejects(() => api.parsePublicHoliday({ ...current, ...patch }))
check(api.parsePublicHoliday(api.unavailableHoliday), api.unavailableHoliday)
check(api.readHolidayCache(0), api.unavailableHoliday)
check(api.acceptHolidayConfig({ ...current, freshness: 'stale' }, 0), api.unavailableHoliday, 'No verified local history: stale fails soft to ordinary catalog')
check(api.acceptHolidayConfig(current, 1000), current)
check(api.acceptHolidayConfig({ ...current, freshness: 'stale' }, 299000), current)
check(api.acceptHolidayConfig(api.unavailableHoliday, 300999), current)
check(api.acceptHolidayConfig(api.unavailableHoliday, 301000), api.unavailableHoliday)
check(api.acceptHolidayConfig({ ...current, revision: 6 }, 301001), api.unavailableHoliday)
check(api.acceptHolidayConfig({ ...current, enabled: false, presetKey: null, revision: 8 }, 302000).enabled, false)
check(api.acceptHolidayConfig(current, 302001).revision, 8, 'Older public reply cannot undo a newer off')
check(api.acceptHolidayConfig({ ...current, revision: 8 }, 302002).enabled, false, 'Same-revision contradictory payload cannot replace accepted value')
const stale = { ...current, presetKey: 'qurban', revision: 10, freshness: 'stale' }
api.acceptHolidayConfig({ ...current, revision: 9 }, 400000)
check(api.acceptHolidayConfig(stale, 500000), stale)
check(api.acceptHolidayConfig(stale, 600000), stale)
check(api.readHolidayCache(700000), api.unavailableHoliday, 'Repeated stale response does not extend cache forever')
const signal = new AbortController().signal
response = initial; check(await api.holidayApi.admin(signal), initial); check(calls.at(-1)[0], '/platform/appearance/holiday')
response = { ...initial, enabled: true, presetKey: 'qurban', revision: 1, updatedAt: '2026-12-16T12:00:00+00:00' }
check(await api.holidayApi.save(initial, true, 'qurban', signal), response)
check(JSON.parse(calls.at(-1)[1].body), { enabled: true, presetKey: 'qurban', expectedRevision: 0 })
for (const r of [{ ...response, revision: 0 }, { ...response, presetKey: 'novruz' }, { ...response, enabled: false }]) { response = r; await assert.rejects(api.holidayApi.save(initial, true, 'qurban', signal)); checks++ }
response = initial; await api.holidayApi.save(initial, false, null, signal); check(calls.at(-1)[1].method, 'PUT')
response = current; await api.holidayApi.public(signal); check(calls.at(-1)[0], '/public/appearance/holiday')
for (const [path, options] of calls) {
  if (path.startsWith('/public/')) check(options.signal, signal)
  else { check(options.signal instanceof AbortSignal, true); check(options.signal.aborted, false); check(options.signal !== signal, true) }
  check(options.skipAuthRefresh, true); check(options.sessionEffects, 'none'); check(options.cache, 'no-store')
}
const originalHttp = globalThis.__holidayHttp
try {
  for (const write of [false, true]) {
    const caller = new AbortController()
    let complete, requestSignal
    globalThis.__holidayHttp = (_, options) => { requestSignal = options.signal; return new Promise(resolve => { complete = resolve }) }
    mock.timers.enable({ apis: ['setTimeout'] })
    const pending = write ? api.holidayApi.save(initial, true, 'qurban', caller.signal) : api.holidayApi.admin(caller.signal)
    const rejected = assert.rejects(pending, error => error.name === 'TimeoutError')
    mock.timers.tick(api.holidayAdminRequestTimeoutMs + 1)
    await rejected; checks++
    check(requestSignal.aborted, true, 'Deadline cancels transport even if it ignores abort')
    check(caller.signal.aborted, false, 'Deadline preserves caller lifetime for UI error and cleanup')
    complete({ data: { ...initial, enabled: true, presetKey: 'qurban', revision: 1 } })
    await Promise.resolve()
    mock.timers.reset()
  }
  const caller = new AbortController()
  let requestSignal
  globalThis.__holidayHttp = (_, options) => { requestSignal = options.signal; return new Promise(() => {}) }
  const pending = api.holidayApi.admin(caller.signal)
  const rejected = assert.rejects(pending, error => error.name === 'AbortError')
  caller.abort(); await rejected; checks++
  check(requestSignal.aborted, true, 'Unmount/session cancellation reaches derived transport')
  let requests = 0
  globalThis.__holidayHttp = () => { requests++; return new Promise(() => {}) }
  await assert.rejects(api.holidayApi.admin(caller.signal)); checks++
  check(requests, 0, 'Already canceled caller cannot issue request')
  globalThis.__holidayHttp = originalHttp
  mock.timers.enable({ apis: ['setTimeout'] })
  response = initial
  let successfulSignal
  globalThis.__holidayHttp = (_, options) => { successfulSignal = options.signal; return Promise.resolve({ data: response }) }
  await api.holidayApi.admin(signal)
  mock.timers.tick(api.holidayAdminRequestTimeoutMs + 1)
  check(successfulSignal.aborted, false, 'Completed request clears its timer')
} finally { mock.timers.reset(); globalThis.__holidayHttp = originalHttp }
for (const [setting, expected] of [[undefined, 15000], ['', 15000], ['broken', 15000], ['0', 15000], ['-1', 15000], ['999', 15000], ['120001', 15000], ['1500.5', 15000], ['1000', 1000], ['120000', 120000], ['25000', 25000]]) {
  const env = setting === undefined ? {} : { VITE_HOLIDAY_ADMIN_REQUEST_TIMEOUT_MS: setting }
  const policy = await build({ entryPoints: ['src/features/holidayAppearance/holidayRequestPolicy.ts'], bundle: true, write: false, format: 'esm', define: { 'import.meta.env': JSON.stringify(env) } })
  const parsed = await import('data:text/javascript;base64,' + Buffer.from(policy.outputFiles[0].text).toString('base64'))
  check(parsed.holidayAdminRequestTimeoutMs, expected)
}
const hints = []; globalThis.BroadcastChannel = class { constructor(name) { check(name, api.holidayChannel) } postMessage(value) { hints.push(value) } close() {} }
api.publishHolidayRevision(7); check(hints, [{ revision: 7 }])
const families = [...new Set(Object.values(api.holidayPresets).map(p => p.family))].sort()
check(families, ['floral', 'national', 'newyear', 'novruz', 'qurban', 'ramazan'])
for (const family of families) check(fs.statSync(`public/holiday-themes/${family}.jpg`).size <= 110000, true)
const handoff = JSON.parse(fs.readFileSync('docs/holiday-appearance-ui-messages.json'))
for (const language of ['az', 'en', 'ru']) {
  check(Object.keys(handoff[language]).sort(), Object.keys(handoff.az).sort())
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`))
  for (const [key, value] of Object.entries(handoff[language])) check(catalog[key], value)
  for (const preset of api.holidayKeys) { check(Boolean(handoff[language][`ui.holiday.name.${preset}`]), true); check(Boolean(handoff[language][`ui.holiday.heading.${preset}`]), true) }
}
console.log(`Holiday contracts: ${checks} checks passed (mock HTTP, no live setting writes)`)
