import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0, calls = [], response
const check = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
globalThis.__catalogHttp = async (...args) => { calls.push(args); return { data: response } }
const bundled = await build({ stdin: { contents: "export * from './src/features/restaurantCatalog/catalogFilters';export * from './src/features/restaurantCatalog/catalogApi';export * from './src/features/restaurantCatalog/catalogLocation'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'mock' }))
  b.onResolve({ filter: /\/mappers$/ }, () => ({ path: 'mappers', namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: path === 'http' ? 'export const httpClient=(...a)=>globalThis.__catalogHttp(...a)' : 'export const mapRestaurant=r=>({...r,id:String(r.id),image:r.imageUrls?.[0]||"synthetic-fallback"})' }))
} }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'))
for (const [raw, expected] of [['', ''], ['  ', ''], ['0', '0'], ['000,000', '0'], ['12,001', '12.001'], ['0012.3000', '12.3'], ['12.010000000000000000000000000000000', '12.01'], ['0.0000000000000000000000000001', '0.0000000000000000000000000001'], ['79228162514264337593543950335', '79228162514264337593543950335']]) check(api.canonicalDeposit(raw), expected)
for (const raw of ['1.00000000000000000000000000001', '79228162514264337593543950335.1', '-1', '-0', 'NaN', 'Infinity', '1e3', '1,2.3', '1,2,3', '12.', '.5', 'abc', '79228162514264337593543950336', '0.00000000000000000000000000001']) check(api.canonicalDeposit(raw), null)
for (const date of ['2026-12-14', '2024-02-29', '9999-12-31']) check(api.catalogDate(date), true)
for (const date of ['', '2026-02-29', '2026-13-01', '0000-01-01', '2026-2-01', '2026-12-14T00:00:00Z']) check(api.catalogDate(date), false)
const empty = api.emptyCatalogFilters
check(api.catalogQuery(empty, 1, 10), '?PageNumber=1&PageSize=10')
check(api.validateCatalogFilters({ ...empty, maximum: '-1' }), null)
const all = { ...empty, search: '  QA cafe  ', openNow: true, minimumRating: '4.5', depositMode: 'maximum', maximum: '12,001', groupId: '99' }
check(Object.fromEntries(new URLSearchParams(api.catalogQuery(all, 2, 20))), { PageNumber: '2', PageSize: '20', Search: 'QA cafe', OpenNow: 'true', MinimumRating: '4.5', MaxDepositAmount: '12.001', RestaurantGroupId: '99' })
check(api.catalogQuery({ ...empty, depositMode: 'free', maximum: '3' }, 1, 10), '?PageNumber=1&PageSize=10&DepositFreeOnly=true')
check(api.catalogQuery({ ...empty, depositMode: 'maximum', maximum: '0' }, 1, 10), '?PageNumber=1&PageSize=10&MaxDepositAmount=0')
check(api.catalogQuery({ ...empty, depositMode: 'maximum', maximum: '' }, 1, 10), api.catalogQuery(empty, 1, 10))
for (const groupId of ['0', '-1', '2147483648', '1.2', 'x']) rejects(() => api.catalogQuery({ ...empty, groupId }, 1, 10))
rejects(() => api.catalogQuery({ ...empty, depositMode: 'maximum', maximum: '-1' }, 1, 10))
for (const minimumRating of ['3', '4', '4.5']) check(new URLSearchParams(api.catalogQuery({ ...empty, minimumRating }, 1, 10)).get('MinimumRating'), minimumRating)
for (const minimumRating of ['0', '2', '4.49', '4,5', '4.0', '5', 'NaN', 'Infinity', '4e0', null, undefined]) rejects(() => api.catalogQuery({ ...empty, minimumRating }, 1, 10))
check(new URLSearchParams(api.catalogQuery({ ...empty, reservationDate: '2026-12-20' }, 1, 10)).has('ReservationDate'), false)
check(api.stripLegacyCatalogDate('?ReservationDate=2026-12-20'), '')
check(api.stripLegacyCatalogDate('?reservationDate=&ReservationDate=2026-01-01&Search=Coffee&x=1'), '?Search=Coffee&x=1')
check(api.stripLegacyCatalogDate('?Search=Coffee&reservationDateRange=keep'), null)
const group = { id: 99, name: '<script>Group</script>' }
check(api.parseCatalogGroups([group]), [group]); check(api.parseCatalogGroups([]), [])
for (const raw of [null, {}, [group, group], [{ ...group, id: '99' }], [{ ...group, id: 0 }], [{ ...group, name: '' }]]) rejects(() => api.parseCatalogGroups(raw))
const restaurant = { id: 1, name: 'QA', depositDate: '2026-12-14', depositAmount: 0, isOpen: false, imageUrls: [] }
const page = { items: [restaurant], pageIndex: 1, totalCount: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false }
check(api.parseCatalogPage(page, 1, 10).items[0].image, '')
check(api.parseCatalogPage({ ...page, items: [{ ...restaurant, imageUrls: ['/photo.png'] }] }, 1, 10).items[0].image, '/photo.png')
for (const patch of [{ pageIndex: 2 }, { totalCount: -1 }, { totalPages: 2 }, { hasNextPage: true }, { hasPreviousPage: true }, { totalCount: 20 }, { items: [] }]) rejects(() => api.parseCatalogPage({ ...page, ...patch }, 1, 10))
for (const patch of [{ id: 0 }, { depositAmount: null }, { depositAmount: -1 }, { depositDate: undefined }, { depositDate: '2026-02-29' }, { isOpen: 'true' }]) rejects(() => api.parseCatalogPage({ ...page, items: [{ ...restaurant, ...patch }] }, 1, 10))
rejects(() => api.parseCatalogPage(page, 1, 10, '2026-12-15'))
rejects(() => api.parseCatalogPage({ ...page, totalCount: 2, items: [restaurant, restaurant] }, 1, 10))
check(api.parseCatalogPage({ ...page, items: [], totalCount: 0, totalPages: 0 }, 1, 10).totalCount, 0)
check(api.parseCatalogPage({ ...page, items: [], pageIndex: 4, hasPreviousPage: true }, 4, 10).pageIndex, 4)
const signal = new AbortController().signal
response = [group]; await api.catalogApi.groups(signal); check(calls.at(-1)[0], '/public/restaurants/groups')
response = page; await api.catalogApi.page('?PageNumber=1&PageSize=10', 1, 10, '', signal); check(calls.at(-1)[0], '/public/restaurants?PageNumber=1&PageSize=10')
await api.catalogApi.page('?PageNumber=1&PageSize=10&MinimumRating=4.5', 1, 10, '', signal); check(calls.at(-1)[0], '/public/restaurants?PageNumber=1&PageSize=10&MinimumRating=4.5')
await api.catalogApi.page('?PageNumber=1&PageSize=10&ReservationDate=2026-12-14', 1, 10, '2026-12-14', signal); check(calls.at(-1)[0].includes('ReservationDate=2026-12-14'), true)
for (const [, init] of calls) { check(init.signal, signal); check(init.cache, 'no-store'); check(init.skipAuthRefresh, true); check(init.sessionEffects, 'none') }
const handoff = JSON.parse(fs.readFileSync('docs/catalog-filters-143-ui-messages.json'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json'))
  check(Object.keys(handoff[language]).length, 37)
  for (const [key, value] of Object.entries(handoff[language])) check(catalog[key], value)
}
const ratingHandoff = JSON.parse(fs.readFileSync('docs/catalog-rating-filter-ui-messages.json'))
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + language + '.json'))
  check(Object.keys(ratingHandoff[language]).length, 5)
  for (const [key, value] of Object.entries(ratingHandoff[language])) check(catalog[key], value)
}
console.log(`PASS ${checks} catalog filters, exact decimal, pagination, strict API and locale checks`)
