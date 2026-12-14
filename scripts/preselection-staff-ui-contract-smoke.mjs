import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let value, last, checks = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }
globalThis.__photoHttp = async (url, init) => { last = { url, init }; return { data: value } }
const bundle = await build({ stdin: { contents: `export {ecafeApi} from './src/shared/api/ecafeApi';export {productPhotoUrls} from './src/features/productPhotos/productPhotoUrls'`, resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'local-http', setup(b) { b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' })); b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export class ApiError extends Error{};export const httpClient=(...args)=>globalThis.__photoHttp(...args);export const fetchProtectedBlob=()=>{};export const getApiOrigin=()=>"https://photo.test";' })) } }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
globalThis.window = { location: { origin: 'https://photo.test' } }
value = [{ id: 9, name: 'Current catalog, not accepted terms', items: [{ id: 1, name: 'Changed catalog name', basePrice: 999, fileUrl: '/api/v1/files/12' }, { id: 2, name: 'No photo', basePrice: 10 }, { id: 3, restaurantId: 2, fileUrl: '/other.png' }, { id: 4, fileUrl: 'javascript:alert(1)' }] }]
const controller = new AbortController()
const catalog = await api.ecafeApi.menu.publicMenuStrict('1', { signal: controller.signal, photosOnly: true })
check(last.url, '/public/restaurants/1/menu')
check(last.init.signal, controller.signal)
check(last.init.skipAuthRefresh, true)
check(last.init.sessionEffects, 'none')
check(last.init.method, undefined)
check(catalog.items[1].image, '')
check(api.productPhotoUrls(catalog.items, 1), { 1: 'https://photo.test/api/v1/files/12' })
const photos = api.productPhotoUrls(catalog.items, 1)
check(Object.keys(photos), ['1']); check(typeof photos[1], 'string'); check(JSON.stringify(photos).includes('Changed catalog name'), false)
for (const image of ['data:text/html,secret', 'javascript:alert(1)', 'file:///C:/secret', 'https://user:password@photo.test/x']) check(api.productPhotoUrls([{ ...catalog.items[0], image }], 1), {})
const ordinary = await api.ecafeApi.menu.publicMenuStrict('1')
check(ordinary.items[1].image.includes('images.unsplash.com'), true, 'Existing ordinary menu default is unchanged')
check(last.init.sessionEffects, undefined)
for (const l of ['az', 'en', 'ru']) {
  const handoff = JSON.parse(fs.readFileSync('docs/preselection-staff-ui-messages.json'))
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${l}.json`))
  for (const [key, text] of Object.entries(handoff)) check(catalog[key], text[l])
  check(/\b[ABC]\b/.test(catalog['ui.orderConversion.consentStage']), false)
}
check(fs.readFileSync('src/features/orderConversion/ConversionPanel.tsx', 'utf8').includes('!dispatchOrderIds.includes(order!.id)'), true)
check(fs.readFileSync('src/features/orders/OrderLineQuantity.tsx', 'utf8').includes('cancelledCount'), true, 'Audit/waiter/customer quantity history remains')
console.log(`PASS ${checks} staff presentation/photo contracts`)
