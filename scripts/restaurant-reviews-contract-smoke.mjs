import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export {mapRestaurant} from './src/shared/api/mappers'" }, bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
const { mapRestaurant } = module.exports
let checks = 0
for (const rating of [undefined, null, 0, -1, 6, NaN, Infinity, true, false, [4], { value: 4 }, '4.8', 'invalid']) {
  assert.equal(mapRestaurant({ id: 1, name: 'QA', rating }).rating, null); checks++
}
for (const rating of [1, 2.5, 4.3, 5]) {
  assert.equal(mapRestaurant({ id: 1, name: 'QA', rating }).rating, rating); checks++
}
assert.equal(mapRestaurant({ id: 1, ratingAverage: 4.2 }).rating, 4.2); checks++
assert.equal(mapRestaurant({ id: 1, rating: 0, ratingAverage: 4.2 }).rating, null); checks++
console.log(`PASS ${checks} rating mapper checks; no invented 4.8/zero rating and no API claim`)
