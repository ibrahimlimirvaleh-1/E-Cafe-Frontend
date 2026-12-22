import assert from 'node:assert/strict'
import fs from 'node:fs'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
const result = buildSync({ stdin: { contents: "export * from './src/features/tablePanorama/panoramaApi'; export * from './src/features/tablePanorama/panoramaSessionIdentity'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' } }).outputFiles[0].text
const mod = { exports: {} }; new Function('module', 'exports', 'require', result)(mod, mod.exports, createRequire(import.meta.url))
const api = mod.exports
let checks = 0
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++ }
const reject = fn => { assert.throws(fn); checks++ }
const scope = { audience: 'public', restaurantId: 1, key: 'scope', viewKey: 'view', current: () => true }
const item = { tableId: 2, version: 1, imageUrl: '/api/v1/restaurants/1/tables/2/panorama/1', width: 2048, height: 1024 }
check(api.parsePanoramaItems({ restaurantId: 1, items: [item] }, scope), [item])
for (const patch of [{ tableId: 0 }, { tableId: '2' }, { version: -1 }, { version: 0 }, { width: 2000 }, { height: 0 }, { imageUrl: 'https://evil.invalid/panorama' }, { imageUrl: '/api/v1/restaurants/2/tables/2/panorama/1' }, { imageUrl: item.imageUrl + '?token=x' }]) reject(() => api.parsePanoramaItems({ restaurantId: 1, items: [{ ...item, ...patch }] }, scope))
reject(() => api.parsePanoramaItems({ restaurantId: 2, items: [item] }, scope)); reject(() => api.parsePanoramaItems({ restaurantId: 1, items: [item, item] }, scope))
const admin = { ...scope, audience: 'admin' }, manager = { ...scope, audience: 'manager' }
const policy = { fileTypeId: 9, maxBytes: 10485760, maxDimension: 12000, maxPixels: 24000000, projection: 'equirectangular', extensions: ['.jpg'], mimeTypes: ['image/jpeg'] }
const context = { restaurantId: 1, restaurantName: 'Actual server restaurant', enabled: false, settingVersion: 1, canManage: true, uploadPolicy: policy, tables: [{ tableId: 2, tableNo: 7, name: null, isActive: true, version: 0, hasPanorama: false, imageUrl: null, width: null, height: null }] }
check(api.parsePanoramaContext(context, admin), context)
check(api.parsePanoramaContext({ ...context, canManage: false, uploadPolicy: null }, manager).canManage, false)
for (const patch of [{ restaurantId: 2 }, { restaurantName: '' }, { settingVersion: 0 }, { enabled: null }, { canManage: 'true' }, { tables: [...context.tables, ...context.tables] }]) reject(() => api.parsePanoramaContext({ ...context, ...patch }, admin))
for (const patch of [{ fileTypeId: 8 }, { maxBytes: 0 }, { projection: 'cubemap' }, { extensions: ['.svg'] }, { mimeTypes: ['image/svg+xml'] }, { maxPixels: NaN }]) reject(() => api.parsePanoramaContext({ ...context, uploadPolicy: { ...policy, ...patch } }, admin))
reject(() => api.parsePanoramaContext(context, manager)); reject(() => api.parsePanoramaContext(context, scope))
const intent = { kind: 'save', requestId: '8d31aaf7-dcb4-4370-84ac-e0a62dc12d17', expectedVersion: 0, tableId: 2, imageFileId: 90 }
check(api.validPanoramaIntent(intent), true)
for (const patch of [{ requestId: 'invalid' }, { tableId: 0 }, { imageFileId: null }, { expectedVersion: -1 }, { kind: 'upload' }]) check(api.validPanoramaIntent({ ...intent, ...patch }), false)
const receipt = { requestId: intent.requestId, kind: 'save', restaurantId: 1, tableId: 2, version: 1, enabled: null, hasPanorama: true }
check(api.parsePanoramaReceipt(receipt, admin, intent), receipt)
for (const patch of [{ restaurantId: 2 }, { tableId: 3 }, { requestId: 'other' }, { kind: 'delete' }, { hasPanorama: false }, { enabled: false }, { version: -1 }]) reject(() => api.parsePanoramaReceipt({ ...receipt, ...patch }, admin, intent))
const emptyDelete = { kind: 'delete', requestId: intent.requestId, tableId: 2, expectedVersion: 0 }
check(api.parsePanoramaReceipt({ ...receipt, kind: 'delete', hasPanorama: false, version: 0 }, admin, emptyDelete).version, 0)
const setting = { kind: 'setting', requestId: intent.requestId, expectedVersion: 1, enabled: false }
check(api.parsePanoramaReceipt({ ...receipt, kind: 'setting', tableId: null, hasPanorama: null, enabled: false, version: 1 }, admin, setting).version, 1)
check(api.validPanoramaIntent({ ...intent, unexpected: true }), false)
const sessionClaims = { userId: 42, roleId: '1', sessionId: 'session-a', sessionVersion: 1, permissions: ['36', 'ViewRestaurantInfo'], restaurantRoles: ['1:3', '2:3'], exp: 1, jti: 'credential-a' }
const token = (patch = {}) => 'synthetic.' + Buffer.from(JSON.stringify({ ...sessionClaims, ...patch })).toString('base64url') + '.synthetic'
const sessionIdentity = api.panoramaSessionIdentity(token())
check(api.panoramaSessionIdentity(token({ exp: 99999, iat: 5, jti: 'credential-b' })), sessionIdentity)
check(api.panoramaSessionIdentity(token({ permissions: ['ViewRestaurantInfo', '36'], restaurantRoles: ['2:3', '1:3'], sessionVersion: '1' })), sessionIdentity)
for (const patch of [{ userId: 43 }, { roleId: '3' }, { sessionId: 'session-b' }, { sessionVersion: 2 }, { permissions: [] }, { restaurantRoles: ['2:3'] }]) check(api.panoramaSessionIdentity(token(patch)) === sessionIdentity, false)
check(api.panoramaSessionIdentity('') === sessionIdentity, false)
check(api.panoramaSessionIdentity('invalid'), null)
for (const filename of ['nginx.conf', 'nginx.prod.conf']) {
  const csp = fs.readFileSync(filename, 'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1]
  check(typeof csp, 'string')
  const directives = Object.fromEntries(csp.split(';').map(part => part.trim().split(/\s+/)).filter(parts => parts[0]).map(([name, ...sources]) => [name, sources]))
  check(directives['connect-src'].includes('blob:'), true)
  check(directives['connect-src'].includes("'self'"), true)
  check(directives['connect-src'].some(value => /^(?:\*|https?:|wss?:|data:)$/.test(value)), false)
  check(directives['script-src'], ["'self'"])
  check(directives['object-src'], ["'none'"])
  check(directives['frame-ancestors'], ["'none'"])
}
console.log(`PASS ${checks} panorama contract checks; pure client parsing, not real backend proof`)
