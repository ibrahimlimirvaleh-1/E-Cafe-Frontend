import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, calls = [], result
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
globalThis.__campaignHttp = async (...args) => { calls.push(args); return { data: result } }
const bundle = await build({ stdin: { contents: "export * from './src/features/restaurantCampaigns/campaignApi';export * from './src/features/restaurantCampaigns/campaignIntent';export * from './src/features/restaurantCampaigns/campaignDraftValidation';export { endpoints } from './src/shared/api/endpoints'", resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: "export const getApiOrigin=()=> 'http://campaign.test';export const httpClient=(...a)=>globalThis.__campaignHttp(...a);export const fetchProtectedBlob=(...a)=>globalThis.__campaignHttp(...a)" }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const now = '2026-12-15T12:00:00Z', uuid = '4ef28d2b-b358-4500-ac6d-6ed0d14a3010'
const manager = { id: 9, restaurantId: 1, title: 'Campaign', body: 'Plain text', imageFileId: null, imageUrl: null, isPublished: false, version: 1, createdAt: now, updatedAt: null, publishedAt: null }
const publicCard = { id: 9, restaurantId: 1, title: 'Campaign', body: 'Plain text', imageUrl: null, publishedAt: now }
check(api.parseCampaign(manager, 1), manager)
check(api.parseCampaign({ ...publicCard, imageFileId: 123, actorUserId: 999 }, 1, true), publicCard)
for (const patch of [{ id: 0 }, { restaurantId: 2 }, { title: '' }, { title: 'x'.repeat(121) }, { body: 'x'.repeat(601) }, { version: 0 }, { isPublished: 'false' }, { updatedAt: undefined }, { createdAt: null }, { imageFileId: 0 }, { imageUrl: '/api/v1/public/restaurants/1/campaigns/9/image' }]) rejects(() => api.parseCampaign({ ...manager, ...patch }, 1))
for (const publishedAt of [null, undefined, '2026-12-15']) rejects(() => api.parseCampaign({ ...publicCard, publishedAt }, 1, true))
const image = '/api/v1/public/restaurants/1/campaigns/9/image'
check(api.parseCampaign({ ...publicCard, imageUrl: image }, 1, true).imageUrl, 'http://campaign.test' + image)
rejects(() => api.parseCampaign({ ...manager, isPublished: true }, 1))
for (const imageUrl of ['https://foreign.test' + image, image + '?token=secret', image + '#token', '/prefix' + image, '/api/v1/public/restaurants/2/campaigns/9/image', 'javascript:alert(1)']) rejects(() => api.parseCampaign({ ...publicCard, imageUrl }, 1, true))
const page = { items: [manager], hasMore: false, nextBeforeId: null, limits: { titleMaxLength: 120, bodyMaxLength: 600 } }
check(api.parseCampaignPage(page, 1, false), page)
for (const patch of [{ hasMore: true }, { nextBeforeId: 2 }, { items: [manager, manager] }, { limits: { titleMaxLength: 999, bodyMaxLength: 600 } }]) rejects(() => api.parseCampaignPage({ ...page, ...patch }, 1, false))
rejects(() => api.parseCampaignPage(page, 1, false, 9))
check(api.parseCampaignPage({ items: [publicCard], hasMore: true, nextBeforeId: 9 }, 1, true).hasMore, true)
const body = { requestId: uuid, title: '  Campaign  ', body: ' Plain text ', imageFileId: null }
check(api.parseCampaignRequest({ ...body, roleId: 1, isPublished: true }), { requestId: uuid, title: 'Campaign', body: 'Plain text', imageFileId: null })
for (const patch of [{ requestId: '../other' }, { imageFileId: -1 }, { title: '  ' }, { body: '' }]) rejects(() => api.parseCampaignRequest({ ...body, ...patch }))
const storage = new Map(); globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
const key = api.campaignIntentKey('42', 'session-one', 1)
api.storeCampaignIntent(key, body); check(api.readCampaignIntent(key).requestId, uuid)
for (const other of [api.campaignIntentKey('43', 'session-one', 1), api.campaignIntentKey('42', 'session-two', 1), api.campaignIntentKey('42', 'session-one', 2)]) check(api.readCampaignIntent(other), null)
rejects(() => api.storeCampaignIntent(key, { ...body, title: 'Different' }))
api.clearCampaignIntent(key, crypto.randomUUID()); check(api.readCampaignIntent(key).requestId, uuid); api.clearCampaignIntent(key, uuid); check(api.readCampaignIntent(key), null)
const signal = new AbortController().signal
result = page; await api.campaignApi.list(1, false, undefined, signal); check(calls.at(-1)[0], '/restaurants/1/campaigns')
result = { items: [publicCard], hasMore: false, nextBeforeId: null }; await api.campaignApi.list(1, true, 10, signal); check(calls.at(-1)[0], '/public/restaurants/1/campaigns?beforeId=10')
result = manager; await api.campaignApi.create(1, body, signal); check(JSON.parse(calls.at(-1)[1].body), api.parseCampaignRequest(body))
await api.campaignApi.lookup(1, uuid, signal); check(calls.at(-1)[0], '/restaurants/1/campaigns/by-request/' + uuid)
result = { ...manager, version: 2, isPublished: true, publishedAt: now }; await api.campaignApi.publish(1, manager, true, signal)
check(calls.at(-1)[0], '/restaurants/1/campaigns/9/publish'); check(JSON.parse(calls.at(-1)[1].body), { expectedVersion: 1 })
result = { id: 72 }
check(await api.campaignApi.upload(new File(['synthetic'], 'qa.png', { type: 'image/png' }), signal), 72)
check(api.endpoints.files.upload, '/file/upload')
check(calls.at(-1)[0], api.endpoints.files.upload)
check(calls.at(-1)[1].method, 'POST'); check(calls.at(-1)[1].body.get('File').name, 'qa.png')
for (const [, options] of calls) { check(options.signal, signal); check(options.cache, 'no-store'); check(options.skipAuthRefresh, true); check(options.sessionEffects, 'none') }
const rules = { titleMaxLength: 120, descriptionMaxLength: 600, imageMaxBytes: 10 * 1024 * 1024, imageMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/avif'] }
const draft = { title: 'a', description: 'b', imageFile: null, imageUrl: null, removeImage: false }
check(api.validateCampaignDraft(draft, rules), null)
check(api.validateCampaignDraft({ ...draft, title: ' ' }, rules), 'title')
check(api.validateCampaignDraft({ ...draft, description: 'x'.repeat(601) }, rules), 'description')
check(api.validateCampaignDraft({ ...draft, title: 'x'.repeat(120), description: 'x'.repeat(600) }, rules), null)
for (const imageFile of [{ type: 'image/svg+xml', size: 1 }, { type: 'image/png', size: rules.imageMaxBytes + 1 }]) check(api.validateCampaignDraft({ ...draft, imageFile }, rules), 'image')
const handoff = JSON.parse(fs.readFileSync('docs/restaurant-campaigns-ui-messages.json'))
for (const language of ['az', 'en', 'ru']) { const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json')); for (const [key, value] of Object.entries(handoff[language])) check(catalog[key], value) }
console.log(`PASS ${checks} campaign contract/validation/owner-scoped recovery and locale assertions`)
