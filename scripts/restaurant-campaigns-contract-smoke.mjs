import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, calls = [], result
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
globalThis.__campaignHttp = async (...args) => { calls.push(args); return { data: result } }
const bundle = await build({ stdin: { contents: "export * from './src/features/restaurantCampaigns/campaignApi';export * from './src/features/restaurantCampaigns/campaignIntent';export * from './src/features/restaurantCampaigns/campaignDraftValidation';export * from './src/features/restaurantCampaigns/campaignTranslations';export { endpoints } from './src/shared/api/endpoints'", resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: "export const getApiOrigin=()=> 'http://campaign.test';export const httpClient=(...a)=>globalThis.__campaignHttp(...a);export const fetchProtectedBlob=(...a)=>globalThis.__campaignHttp(...a)" }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const now = '2026-12-15T12:00:00Z', uuid = '4ef28d2b-b358-4500-ac6d-6ed0d14a3010'
const manager = { id: 9, restaurantId: 1, title: 'Campaign', body: 'Plain text', translations: [], imageFileId: null, imageUrl: null, isPublished: false, version: 1, createdAt: now, updatedAt: null, publishedAt: null }
const publicCard = { id: 9, restaurantId: 1, title: 'Campaign', body: 'Plain text', imageUrl: null, publishedAt: now }
check(api.parseCampaign(manager, 1), manager)
check(api.parseCampaign({ ...publicCard, imageFileId: 123, actorUserId: 999, translations: [{ languageCode: 'en', title: 'Private raw translation', body: null }] }, 1, true), publicCard)
for (const patch of [{ id: 0 }, { restaurantId: 2 }, { title: '' }, { title: 'x'.repeat(121) }, { body: 'x'.repeat(601) }, { version: 0 }, { isPublished: 'false' }, { updatedAt: undefined }, { createdAt: null }, { imageFileId: 0 }, { imageUrl: '/api/v1/public/restaurants/1/campaigns/9/image' }]) rejects(() => api.parseCampaign({ ...manager, ...patch }, 1))
for (const publishedAt of [null, undefined, '2026-12-15']) rejects(() => api.parseCampaign({ ...publicCard, publishedAt }, 1, true))
const image = '/api/v1/public/restaurants/1/campaigns/9/image'
check(api.parseCampaign({ ...publicCard, imageUrl: image }, 1, true).imageUrl, 'http://campaign.test' + image)
rejects(() => api.parseCampaign({ ...manager, isPublished: true }, 1))
for (const imageUrl of ['https://foreign.test' + image, image + '?token=secret', image + '#token', '/prefix' + image, '/api/v1/public/restaurants/2/campaigns/9/image', 'javascript:alert(1)']) rejects(() => api.parseCampaign({ ...publicCard, imageUrl }, 1, true))
const page = { items: [manager], hasMore: false, nextBeforeId: null, limits: { titleMaxLength: 120, bodyMaxLength: 600, translationLanguages: ['az', 'en', 'ru'], defaultLanguageCode: 'az' } }
check(api.parseCampaignPage(page, 1, false), page)
for (const patch of [{ hasMore: true }, { nextBeforeId: 2 }, { items: [manager, manager] }, { limits: { titleMaxLength: 999, bodyMaxLength: 600 } }]) rejects(() => api.parseCampaignPage({ ...page, ...patch }, 1, false))
for (const patch of [{ translationLanguages: ['az', 'en'] }, { translationLanguages: ['az', 'ru', 'en'] }, { defaultLanguageCode: 'en' }, { defaultLanguageCode: undefined }]) rejects(() => api.parseCampaignPage({ ...page, limits: { ...page.limits, ...patch } }, 1, false))
for (const translations of [undefined, null]) rejects(() => api.parseCampaign({ ...manager, translations }, 1))
rejects(() => api.parseCampaignPage(page, 1, false, 9))
check(api.parseCampaignPage({ items: [publicCard], hasMore: true, nextBeforeId: 9 }, 1, true).hasMore, true)
const body = { requestId: uuid, title: '  Campaign  ', body: ' Plain text ', imageFileId: null }
check(api.parseCampaignRequest({ ...body, roleId: 1, isPublished: true }), { requestId: uuid, title: 'Campaign', body: 'Plain text', imageFileId: null })
for (const patch of [{ requestId: '../other' }, { imageFileId: -1 }, { title: '  ' }, { body: '' }]) rejects(() => api.parseCampaignRequest({ ...body, ...patch }))
const translations = [{ languageCode: 'en', title: 'English title', body: null }, { languageCode: 'ru', title: null, body: 'Русский текст' }]
const rawTranslations = [{ languageCode: 'ru', title: ' ', body: ' Русский текст ' }, { languageCode: 'en', title: ' English title ', body: null }]
check(api.normalizeCampaignTranslations(rawTranslations), translations)
check(api.normalizeCampaignTranslations(undefined), undefined); check(api.normalizeCampaignTranslations(null), undefined)
check(api.normalizeCampaignTranslations([{ languageCode: 'en', title: ' ', body: null }]), [])
check(api.parseCampaignRequest({ ...body, translations: rawTranslations }).translations, translations)
check(Object.hasOwn(api.parseCampaignRequest({ ...body, translations: null }), 'translations'), false, 'Legacy absent/null create intent stays absent')
for (const value of [{}, [null], [{ languageCode: 'az', title: 'x', body: null }], [{ languageCode: 'fr', title: 'x', body: null }], [translations[0], translations[0]], [...translations, translations[0]], [{ languageCode: 'en', title: 12, body: null }], [{ languageCode: 'en', title: 'x'.repeat(121), body: null }], [{ languageCode: 'ru', title: null, body: 'x'.repeat(601) }], [{ languageCode: 'en', title: 'line\nbreak', body: null }], [{ languageCode: 'en', title: null, body: 'unsafe\u0001' }]]) rejects(() => api.normalizeCampaignTranslations(value))
check(api.normalizeCampaignTranslations([{ languageCode: 'en', title: null, body: 'line\n\ttext' }])[0].body, 'line\n\ttext')
check(api.campaignPreviewText('AZ title', 'AZ body', translations, 'en'), { title: 'English title', description: 'AZ body' })
check(api.campaignPreviewText('AZ title', 'AZ body', translations, 'ru'), { title: 'AZ title', description: 'Русский текст' })
check(api.campaignPreviewText('AZ title', 'AZ body', [], 'en'), { title: 'AZ title', description: 'AZ body' })
const storage = new Map(); globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
const key = api.campaignIntentKey('42', 'session-one', 1)
api.storeCampaignIntent(key, body); check(api.readCampaignIntent(key).requestId, uuid); check(Object.hasOwn(api.readCampaignIntent(key), 'translations'), false)
for (const other of [api.campaignIntentKey('43', 'session-one', 1), api.campaignIntentKey('42', 'session-two', 1), api.campaignIntentKey('42', 'session-one', 2)]) check(api.readCampaignIntent(other), null)
rejects(() => api.storeCampaignIntent(key, { ...body, title: 'Different' }))
api.clearCampaignIntent(key, crypto.randomUUID()); check(api.readCampaignIntent(key).requestId, uuid); api.clearCampaignIntent(key, uuid); check(api.readCampaignIntent(key), null)
api.storeCampaignIntent(key, { ...body, translations: rawTranslations })
api.storeCampaignIntent(key, { ...body, translations })
check(api.readCampaignIntent(key).translations, translations)
rejects(() => api.storeCampaignIntent(key, { ...body, translations: [{ ...translations[0], title: 'Changed' }] }))
api.clearCampaignIntent(key, uuid)
const signal = new AbortController().signal
result = page; await api.campaignApi.list(1, false, undefined, signal); check(calls.at(-1)[0], '/restaurants/1/campaigns')
result = { items: [publicCard], hasMore: false, nextBeforeId: null }; await api.campaignApi.list(1, true, 10, signal); check(calls.at(-1)[0], '/public/restaurants/1/campaigns?beforeId=10')
result = manager; await api.campaignApi.create(1, body, signal); check(JSON.parse(calls.at(-1)[1].body), api.parseCampaignRequest(body))
result = { ...manager, translations }; await api.campaignApi.create(1, { ...body, translations: rawTranslations }, signal)
check(JSON.parse(calls.at(-1)[1].body).translations, translations)
result = manager; await assert.rejects(api.campaignApi.create(1, { ...body, translations }, signal)); checks++
const withTranslations = { ...manager, translations }
result = { ...withTranslations, version: 2 }; await api.campaignApi.edit(1, withTranslations, { title: body.title, body: body.body, imageFileId: null }, signal)
check(Object.hasOwn(JSON.parse(calls.at(-1)[1].body), 'translations'), false)
await api.campaignApi.edit(1, withTranslations, { title: body.title, body: body.body, imageFileId: null, translations: null }, signal)
check(JSON.parse(calls.at(-1)[1].body).translations, null)
result = { ...manager, version: 2 }; await api.campaignApi.edit(1, withTranslations, { title: body.title, body: body.body, imageFileId: null, translations: [] }, signal)
check(JSON.parse(calls.at(-1)[1].body).translations, [])
result = withTranslations
await api.campaignApi.lookup(1, uuid, signal); check(calls.at(-1)[0], '/restaurants/1/campaigns/by-request/' + uuid)
result = { ...manager, version: 2, isPublished: true, publishedAt: now }; await api.campaignApi.publish(1, manager, true, signal)
check(calls.at(-1)[0], '/restaurants/1/campaigns/9/publish'); check(JSON.parse(calls.at(-1)[1].body), { expectedVersion: 1 })
result = { id: 72 }
check(await api.campaignApi.upload(new File(['synthetic'], 'qa.png', { type: 'image/png' }), signal), 72)
check(api.endpoints.files.upload, '/file/upload')
check(calls.at(-1)[0], api.endpoints.files.upload)
check(calls.at(-1)[1].method, 'POST'); check(calls.at(-1)[1].body.get('File').name, 'qa.png')
for (const [, options] of calls) { check(options.signal, signal); check(options.cache, 'no-store'); check(options.skipAuthRefresh, true); check(options.sessionEffects, 'none') }
const rules = { titleMaxLength: 120, descriptionMaxLength: 600, translationLanguages: ['az', 'en', 'ru'], imageMaxBytes: 10 * 1024 * 1024, imageMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/avif'] }
const draft = { title: 'a', description: 'b', imageFile: null, imageUrl: null, removeImage: false }
check(api.validateCampaignDraft(draft, rules), null)
check(api.validateCampaignDraft({ ...draft, title: ' ' }, rules), { language: 'az', field: 'title' })
check(api.validateCampaignDraft({ ...draft, description: 'x'.repeat(601) }, rules), { language: 'az', field: 'description' })
check(api.validateCampaignDraft({ ...draft, title: 'x'.repeat(120), description: 'x'.repeat(600) }, rules), null)
for (const imageFile of [{ type: 'image/svg+xml', size: 1 }, { type: 'image/png', size: rules.imageMaxBytes + 1 }]) check(api.validateCampaignDraft({ ...draft, imageFile }, rules), { language: null, field: 'image' })
check(api.validateCampaignDraft({ ...draft, translations: [{ languageCode: 'en', title: 'x'.repeat(121), body: null }] }, rules), { language: 'en', field: 'title' })
check(api.validateCampaignDraft({ ...draft, translations: [{ languageCode: 'ru', title: null, body: 'x'.repeat(601) }] }, rules), { language: 'ru', field: 'description' })
check(api.validateCampaignDraft({ ...draft, translations: [{ languageCode: 'en', title: '', body: 'Partial only' }] }, rules), null)
const handoff = JSON.parse(fs.readFileSync('docs/restaurant-campaigns-ui-messages.json'))
for (const language of ['az', 'en', 'ru']) { const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json')); for (const [key, value] of Object.entries(handoff[language])) check(catalog[key], value) }
console.log(`PASS ${checks} campaign contract/validation/owner-scoped recovery and locale assertions`)
