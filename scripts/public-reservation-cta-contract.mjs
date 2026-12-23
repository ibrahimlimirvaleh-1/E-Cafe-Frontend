import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const source = buildSync({ entryPoints: ['src/shared/auth/reservationReturnPath.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text
const module = { exports: {} }; new Function('module', 'exports', source)(module, module.exports)
const { reservationReturnPath: target } = module.exports
let checks = 0
const check = (value, expected) => { assert.equal(target(value), expected); checks++ }
check('/restaurants/1/reserve', '/restaurants/1/reserve')
check('/restaurants/2147483647/reserve', '/restaurants/2147483647/reserve')
check('/restaurants/7/reserve?reservationDate=2028-02-29', '/restaurants/7/reserve?reservationDate=2028-02-29')
check({ pathname: '/restaurants/1/reserve', search: '?reservationDate=2027-01-10', hash: '' }, '/restaurants/1/reserve?reservationDate=2027-01-10')
check({ pathname: '/restaurants/1/reserve' }, '/restaurants/1/reserve')
for (const value of [null, undefined, {}, 1, '/restaurants/0/reserve', '/restaurants/2147483648/reserve', '/restaurants/01/reserve', '/admin', '//evil.invalid/restaurants/1/reserve', 'https://evil.invalid/restaurants/1/reserve', '/restaurants/1/../reserve', '/restaurants/1/reserve#evil', '/restaurants/1/reserve?next=https://evil.invalid', '/restaurants/1/reserve?reservationDate=2027-02-29', '/restaurants/1/reserve?reservationDate=2027-01-10&reservationDate=2027-01-11', '/restaurants/1/reserve?reservationDate=', { pathname: '/restaurants/1/reserve', search: 'not-query' }, { pathname: '//evil.invalid/restaurants/1/reserve' }]) check(value, null)
console.log(`PASS ${checks} bounded reservation login-return checks; no general redirect/auth bypass`)
