import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
const load = async options => {
  const result = await build({ bundle: true, write: false, platform: 'node', format: 'esm', ...options })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const { availableMovementQuantity, isStockDecrease } = await load({ entryPoints: ['src/shared/lib/inventoryStock.ts'] })
const units = ['kg', 'g', 'l', 'ml', 'pcs'].map((code, i) => ({ id: i + 1, code, name: code }))
let cases = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); cases++ }
const stock = { id: 22, restaurantId: 1, name: 'Tomato', unitId: 2, unitCode: 'g', quantityOnHand: 1200, quantityReserved: 200, quantityAvailable: 1000, lowStockThreshold: 10, isLowStock: false, isActive: true }
for (const [source, target, value, expected] of [[2,1,1000,1],[1,2,1.234567,1234.567],[4,3,500,0.5],[3,4,0.25,250],[5,5,3,3],[2,1,0.000001,0],[1,1,-1,0],[1,4,100,undefined],[1,99,100,undefined]]) {
  check(availableMovementQuantity({ ...stock, unitId: source, unitCode: units[source-1].code, quantityAvailable: value }, target, units), expected)
}
for (const [code, id, expected] of [['ManualDecrease',3,true],['OrderConsumption',4,true],['Waste',5,true],['Purchase',1,false],['ManualIncrease',2,false],['StockReturn',6,false],['Correction',7,false],['Unknown',3,false]]) check(isStockDecrease({ code },id),expected)
check(isStockDecrease(undefined,3),true)
check(isStockDecrease(undefined,1),false)

let value, request
globalThis.__stockHttp = async (url, init) => { request = { url, init }; return { data: value } }
const { ecafeApi } = await load({ entryPoints: ['src/shared/api/ecafeApi.ts'], plugins: [{ name: 'stock-http-fixture', setup(builder) {
  builder.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' }))
  builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export class ApiError extends Error{};export const httpClient=(...args)=>globalThis.__stockHttp(...args);export const fetchProtectedBlob=()=>{};export const getApiOrigin=()=>"";' }))
} }] })
for (const fields of [{}, { quantityReserved: null, quantityAvailable: null }, { quantityReserved: 200 }, { quantityReserved: 200, quantityAvailable: 975 }]) {
  value = { ...stock, quantityReserved: undefined, quantityAvailable: undefined, ...fields }
  const result = await ecafeApi.inventory.detail('1','22')
  check(result.quantityOnHand,1200)
  check(result.quantityReserved, fields.quantityReserved ?? 0)
  check(result.quantityAvailable, fields.quantityAvailable ?? 1200 - (fields.quantityReserved ?? 0))
  check(result.isLowStock,false)
}
value = { items: [{ ...stock, quantityAvailable: 0, quantityReserved: 1200 }], pageIndex: 1, totalPages: 1, totalCount: 1 }
check((await ecafeApi.inventory.list('1'))[0].quantityAvailable,0)
check((await ecafeApi.inventory.listPaginated('1',{onlyLowStock:true})).items[0].isLowStock,false)
assert.match(request.url,/OnlyLowStock=true/i); cases++
await ecafeApi.inventory.createMovement('1','22',{ quantity: 1, unitId: 1, movementTypeId: 3, reason: null })
check(JSON.parse(request.init.body),{ quantity: 1, unitId: 1, movementTypeId: 3, reason: null })

const messages = JSON.parse(fs.readFileSync('docs/order-stock-reservation-ui-messages.json','utf8'))
const { httpClient, i18n } = await load({ stdin: { contents: "export {httpClient} from './src/shared/api/httpClient';export {i18n} from './src/shared/i18n/i18n'", resolveDir: process.cwd() }, define: { 'import.meta.env': '{}' } })
for (const language of ['az','en','ru']) {
  await i18n.changeLanguage(language)
  check(Object.keys(messages[language]).length,16)
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`,'utf8'))
  for (const [key,text] of Object.entries(messages[language])) check(catalog[key],text)
  for (const code of ['InventoryStockReserved',5124,'KitchenOrderStockInsufficient',5107,'KitchenOrderRecipeInvalid',5106]) {
    globalThis.fetch = async () => new Response(JSON.stringify({ code, errors: { Ingredient: ['Tomato'], Available: ['1'] } }),{status:409,headers:{'Content-Type':'application/json'}})
    const key = ['InventoryStockReserved',5124].includes(code) ? 'stockReserved' : ['KitchenOrderStockInsufficient',5107].includes(code) ? 'insufficient' : 'recipeInvalid'
    await assert.rejects(httpClient('/fixture',{sessionEffects:'none'}), error => error.statusCode===409 && error.message===messages[language][`ui.stockReservation.${key}`] && error.details.length===2)
    cases++
  }
}
console.log(`PASS ${cases} order stock reservation contract cases: legacy/additive mapping, physical low-stock semantics, compatible unit limits, request payload, localized named/numeric errors and detail preservation`)
