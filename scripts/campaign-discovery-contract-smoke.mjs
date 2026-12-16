import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
const { build, transform } = createRequire(import.meta.url)('esbuild')
let checks = 0, calls = [], response = { data: null }
const check = (a, b) => { assert.deepEqual(a, b); checks++ }
const rejects = fn => { assert.throws(fn); checks++ }
globalThis.__campaignDiscoveryHttp = async (...args) => { calls.push(args); return response }
const bundle = await build({ stdin: { contents: "export * from './src/shared/api/campaignDiscovery';export * from './src/features/restaurantCampaigns/campaignEmailApi';export * from './src/shared/notifications/notificationTarget'", resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'http', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: "export const getApiOrigin=()=> 'http://campaign.test';export const httpClient=(...a)=>globalThis.__campaignDiscoveryHttp(...a)" }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const empty = { activeCount: 0, latest: null }
const latest = { id: 17, restaurantId: 1, title: 'Synthetic campaign', body: 'Escaped <script>plain text</script>', imageUrl: null, publishedAt: '2026-12-16T12:00:00Z' }
check(api.parseCampaignDiscovery({ activeCount: 42, latest }, 1), { activeCount: 42, latest })
for (const value of [null, undefined, [], 'x', { activeCount: 0, latest }, { activeCount: -1, latest }, { activeCount: '1', latest }, { activeCount: 1.5, latest }, { activeCount: 1, latest: null }]) check(api.parseCampaignDiscovery(value, 1), empty)
for (const patch of [{ id: 0 }, { id: 2147483648 }, { restaurantId: 2 }, { title: '' }, { title: 'x'.repeat(121) }, { body: null }, { body: 'x'.repeat(601) }, { publishedAt: '2026-12-16' }, { publishedAt: null }, { imageUrl: '//outside.invalid/secret' }, { imageUrl: '/api/v1/public/restaurants/2/campaigns/17/image' }, { imageUrl: '/api/v1/public/restaurants/1/campaigns/17/image?token=private' }]) check(api.parseCampaignDiscovery({ activeCount: 1, latest: { ...latest, ...patch } }, 1), empty)
check(api.parseCampaignDiscovery({ activeCount: 1, latest: { ...latest, imageUrl: '/api/v1/public/restaurants/1/campaigns/17/image' } }, 1).latest.imageUrl, 'http://campaign.test/api/v1/public/restaurants/1/campaigns/17/image')
const notification = { id: '1', title: 'Campaign', message: 'Plain', typeId: 39, typeName: 'RestaurantCampaignPublished', relatedEntityType: 'CampaignPublication', relatedEntityId: 100, restaurantId: '1', payloadJson: JSON.stringify({ restaurantId: 1, campaignId: 17, publicationId: 100, url: 'https://outside.invalid' }) }
check(api.getNotificationTarget(notification), '/restaurants/1#campaign-17')
for (const payload of [null, [], 'text', 42, {}, { restaurantId: 1, publicationId: 100 }, { restaurantId: 1, campaignId: 0, publicationId: 100 }, { restaurantId: 1, campaignId: '17', publicationId: 100 }, { restaurantId: 1, campaignId: 17, publicationId: 101 }, { restaurantId: 2, campaignId: 17, publicationId: 100 }, { restaurantId: 1, campaignId: 2147483648, publicationId: 100 }]) check(api.getNotificationTarget({ ...notification, payloadJson: JSON.stringify(payload) }), '')
check(api.getNotificationTarget({ ...notification, relatedEntityType: 'Order' }), '')
check(api.getNotificationTarget({ ...notification, payloadJson: '{malformed' }), '')
check(api.getNotificationTarget({ payloadJson: 'null' }), '')
check(api.getNotificationTarget({ payloadJson: '[]' }), '')
for (const value of [null, [], {}, { emailEnabled: 1, version: 0 }, { emailEnabled: true, version: -1 }, { emailEnabled: true, version: 1.5 }, { emailEnabled: true, version: 2147483648 }]) rejects(() => api.parseCampaignEmailPreference(value))
const signal = new AbortController().signal
response = { data: { emailEnabled: true, version: 0 } }
check(await api.campaignEmailApi.get(signal), response.data)
check(calls.at(-1)[0], '/customers/me/campaign-email-preference')
response = { data: { emailEnabled: false, version: 1 } }
check(await api.campaignEmailApi.save({ emailEnabled: true, version: 0 }, false, signal), response.data)
check(JSON.parse(calls.at(-1)[1].body), { emailEnabled: false, expectedVersion: 0 })
for (const data of [{ emailEnabled: true, version: 1 }, { emailEnabled: false, version: 0 }]) { response = { data }; await assert.rejects(api.campaignEmailApi.save({ emailEnabled: true, version: 0 }, false, signal)); checks++ }
response = { statusCode: 204 }; await api.campaignEmailApi.unsubscribe('synthetic-opaque', signal)
check(calls.at(-1)[0], '/public/campaign-email/unsubscribe')
check(JSON.parse(calls.at(-1)[1].body), { token: 'synthetic-opaque' })
response = { statusCode: 200 }; await assert.rejects(api.campaignEmailApi.unsubscribe('synthetic-opaque', signal)); checks++
for (const token of ['', 'x'.repeat(2049)]) { await assert.rejects(api.campaignEmailApi.unsubscribe(token, signal)); checks++ }
for (const [, options] of calls) { check(options.signal, signal); check(options.skipAuthRefresh, true); check(options.sessionEffects, 'none'); check(options.cache, 'no-store') }
const capture = (await transform(fs.readFileSync('src/features/restaurantCampaigns/campaignUnsubscribeToken.ts', 'utf8'), { loader: 'ts', format: 'cjs' })).code
for (const [hash, expected] of [['#token=opaque%2Bvalue', 'opaque+value'], ['#token=', ''], ['#token=a&token=b', ''], ['#token=' + 'x'.repeat(2049), ''], ['#token=' + 'x'.repeat(2048), 'x'.repeat(2048)], ['#token=%20%20', '']]) {
  const replacements = [], sandbox = { module: { exports: {} }, URLSearchParams, window: { location: { pathname: '/campaign-email/unsubscribe', hash }, history: { replaceState: (...a) => replacements.push(a) } } }
  vm.runInNewContext(capture, sandbox)
  check(sandbox.module.exports.readCampaignUnsubscribeToken(), expected)
  check(replacements, [[null, '', '/campaign-email/unsubscribe']])
  sandbox.module.exports.discardCampaignUnsubscribeToken(); check(sandbox.module.exports.readCampaignUnsubscribeToken(), '')
}
const handoff = JSON.parse(fs.readFileSync('docs/campaign-discovery-ui-messages.json'))
for (const lang of ['az', 'en', 'ru']) {
  check(Object.keys(handoff[lang]).sort(), Object.keys(handoff.az).sort())
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`))
  for (const [key, value] of Object.entries(handoff[lang])) check(catalog[key], value)
}
console.log(`Campaign discovery contract: ${checks} checks passed (mock transport; no provider calls)`)
