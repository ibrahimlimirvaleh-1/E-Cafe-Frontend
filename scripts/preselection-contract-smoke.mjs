import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, value, last, calls = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++ }
globalThis.__preselectionHttp = async (url, init) => { last = { url, init }; calls++; return { data: value } }
const bundle = await build({ stdin: { contents: "export * from './src/features/preselection/preselectionApi'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...args)=>globalThis.__preselectionHttp(...args)' : 'export const i18n={t:key=>key}' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const available = { restaurantId: 1, enabled: false, ready: false, canCreateSelection: false, existingSelectionSupported: false, unavailableReasonCode: 'PreselectionFlowNotReady' }
const setting = { ...available, version: 1, canEnable: false, blockers: ['selectionStorage', 'selectionRevisionAndHistory', 'arrivalConsentAndOrderConversion'] }
check(api.parsePreselectionAvailability(available, 1), available); check(api.parsePreselectionSetting(setting, 1), setting)
check(api.parsePreselectionSetting({ ...setting, enabled: true }, 1).enabled, true, 'Stored on/not-ready can be safely turned off')
for (const patch of [{ restaurantId: 2 }, { restaurantId: '1' }, { enabled: 'false' }, { ready: 0 }, { canCreateSelection: true }, { existingSelectionSupported: null }, { unavailableReasonCode: {} }]) { assert.throws(() => api.parsePreselectionAvailability({ ...available, ...patch }, 1)); checks++ }
assert.throws(() => api.parsePreselectionAvailability({ ...available, enabled: true }, 1)); checks++
for (const patch of [{ canEnable: true }, { version: 0 }, { version: -1 }, { version: 1.1 }, { version: Number.MAX_SAFE_INTEGER + 1 }, { blockers: null }, { blockers: [1] }, { blockers: ['selectionStorage', 'selectionStorage'] }]) { assert.throws(() => api.parsePreselectionSetting({ ...setting, ...patch }, 1)); checks++ }
const ready = { ...setting, ready: true, canEnable: true, blockers: [], unavailableReasonCode: null }
check(api.parsePreselectionSetting(ready, 1), ready)
const controller = new AbortController()
value = setting; check(await api.preselectionApi.manager(1, controller.signal), setting)
check(last.url, '/restaurants/1/reservation-preselection'); check(last.init.method, undefined); check(last.init.cache, 'no-store'); check(last.init.sessionEffects, 'none'); check(last.init.signal, controller.signal)
value = available; check(await api.preselectionApi.availability(1, controller.signal), available); check(last.url, '/public/restaurants/1/reservation-preselection'); check(last.init.cache, 'no-store')
value = setting; check(await api.preselectionApi.update(1, false, 1, controller.signal), setting)
check(last.url, '/restaurants/1/reservation-preselection'); check(last.init.method, 'PUT'); check(last.init.skipAuthRefresh, true); check(last.init.sessionEffects, 'none'); check(JSON.parse(last.init.body), { enabled: false, expectedVersion: 1 })
value = { ...ready, enabled: true, version: 2 }; check((await api.preselectionApi.update(1, true, 1)).version, 2)
value = { ...setting, version: 0 }; await assert.rejects(() => api.preselectionApi.update(1, false, 1)); checks++
value = setting; await assert.rejects(() => api.preselectionApi.update(1, true, 1)); checks++
for (const [rid, enabled, version] of [[0, false, 1], [2.5, false, 1], [1, 'true', 1], [1, false, 0], [1, false, -1]]) { const before = calls; await assert.rejects(() => api.preselectionApi.update(rid, enabled, version)); checks++; check(calls, before) }
controller.abort(); const before = calls; await assert.rejects(() => api.preselectionApi.manager(1, controller.signal)); checks++; check(calls, before)
const handoff = JSON.parse(fs.readFileSync('docs/reservation-preselection-ui-messages.json', 'utf8'))
for (const language of ['az', 'en', 'ru']) { const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8')); check(Object.keys(handoff[language]).sort(), Object.keys(handoff.az).sort()); for (const [key, text] of Object.entries(handoff[language])) check(catalog[key], text) }
const browse = fs.readFileSync('src/pages/customer/MenuSelectionPage.tsx', 'utf8')
for (const forbidden of ['reservations.create', 'setQuantity', 'serviceFee', 'onPreorder']) check(browse.includes(forbidden), false)
check(browse.includes('publicMenuStrict'), true)
console.log(`PASS ${checks} preselection API, readiness, strict identity, payload, no-replay and locale checks`)
