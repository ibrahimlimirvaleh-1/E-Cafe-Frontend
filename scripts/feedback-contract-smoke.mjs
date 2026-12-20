import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
import { feedbackFixture } from './feedback-fixture.mjs'

const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export * from './src/features/customerFeedback/feedbackAudienceStrategies'; export * from './src/features/customerFeedback/feedbackThreadTitle'; export * from './src/features/customerFeedback/feedbackApi'; export * from './src/features/customerFeedback/feedbackIntentStorage'; export * from './src/features/customerFeedback/feedbackRoutes'; export * from './src/features/customerFeedback/feedbackAccess'; export * from './src/features/customerFeedback/feedbackImagePolicy'; export * from './src/shared/notifications/notificationTarget'" }, bundle: true, platform: 'node', format: 'cjs', write: false, define: { 'import.meta.env': '{}' } }).outputFiles[0].text
const module = { exports: {} }; new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
const c = module.exports, now = '2026-12-20T12:00:00Z', scope = (audience, restaurantId = null) => ({ audience, restaurantId, key: `${audience}:${restaurantId}`, current: () => true })
let checks = 0
const yes = fn => { fn(); checks++ }
const customer = scope('customer'), manager = scope('manager', 12), support = scope('support'), oversight = scope('oversight', 12)
const thread = { id: 1, destination: 'restaurant', restaurantId: 12, restaurantName: 'Fixture restaurant', status: 'new', version: 1, lastSequence: 1, preview: 'Private text', createdAtUtc: now, updatedAtUtc: now, unreadCount: 1, recordKind: null, recordId: null, capabilities: { canReply: true, canResolve: false, canReopen: false, canMarkRead: true } }
for (const s of [customer, manager]) yes(() => assert.equal(c.parseFeedbackThread(thread, 1, s).id, 1))
const historical = { ...thread, restaurantName: null }
const titleCopy = key => key === 'ui.feedback.restaurant' ? 'Localized restaurant' : 'Localized support'
yes(() => assert.equal(c.feedbackThreadTitle(historical, titleCopy), 'Localized restaurant #12'))
yes(() => assert.equal(c.feedbackThreadTitle(thread, titleCopy), 'Fixture restaurant'))
yes(() => assert.equal(c.feedbackThreadTitle({ ...thread, restaurantName: '<Private name>' }, titleCopy), '<Private name>'))
yes(() => assert.equal(c.feedbackThreadTitle({ destination: 'support', restaurantId: null, restaurantName: null }, titleCopy), 'Localized support'))
for (const s of [customer, manager]) {
  yes(() => assert.equal(c.parseFeedbackSummary(historical, s).restaurantId, 12))
  yes(() => assert.equal(c.parseFeedbackThread(historical, 1, s).restaurantName, null))
}
const historicalOversight = { ...historical, unreadCount: 0, capabilities: { canReply: false, canResolve: false, canReopen: false, canMarkRead: false } }
yes(() => assert.equal(c.parseFeedbackThread(historicalOversight, 1, oversight).restaurantId, 12))
yes(() => assert.equal(c.parseFeedbackSummary(historicalOversight, oversight).restaurantName, null))
for (const restaurantName of ['', undefined, 7, {}]) yes(() => assert.throws(() => c.parseFeedbackSummary({ ...historical, restaurantName }, customer)))
for (const restaurantId of [null, 0, -1, '12']) yes(() => assert.throws(() => c.parseFeedbackSummary({ ...historical, restaurantId }, customer)))
yes(() => assert.throws(() => c.parseFeedbackThread({ ...historical, restaurantId: 13 }, 1, manager)))
yes(() => assert.throws(() => c.parseFeedbackSummary(historical, support)))
yes(() => assert.throws(() => c.parseFeedbackSummary({ ...historical, destination: 'support' }, customer)))
for (const invalid of [{ id: 2 }, { restaurantId: 13 }, { status: 'archived' }, { version: 0 }, { lastSequence: -1 }, { recordKind: 'order', recordId: null }, { capabilities: { ...thread.capabilities, canReopen: true } }, { status: 'resolved' }]) yes(() => assert.throws(() => c.parseFeedbackThread({ ...thread, ...invalid }, 1, manager), JSON.stringify(invalid)))
yes(() => assert.throws(() => c.parseFeedbackThread({ ...thread, capabilities: { ...thread.capabilities, canResolve: true } }, 1, customer)))
yes(() => assert.throws(() => c.parseFeedbackThread(thread, 1, support)))
yes(() => assert.throws(() => c.parseFeedbackThread(thread, 1, oversight)))
yes(() => assert.equal(c.parseFeedbackThread({ ...thread, unreadCount: 0, capabilities: { canReply: false, canResolve: false, canReopen: false, canMarkRead: false } }, 1, oversight).capabilities.canReply, false))
for (const audience of ['customer', 'manager', 'support', 'oversight']) yes(() => assert.ok(c.feedbackRoot(scope(audience, audience === 'manager' ? 12 : null)).startsWith('/')))
for (const bad of [scope('manager'), scope('customer', 12), scope('support', 12)]) yes(() => assert.throws(() => c.feedbackRoot(bad)))
const image = { fileTypeId: 8, maximumBytes: 100, extensions: ['.jpg'], contentTypes: ['image/jpeg'] }, caps = { audience: 'customer', restaurantId: null, canCreate: true, canRead: true, maximumRequestBytes: 16384, pageSize: 20, image }
yes(() => assert.equal(c.parseFeedbackCapabilities(caps, customer).image.maximumBytes, 100))
const fixture = feedbackFixture()
const fixtureCaps = JSON.parse((await fixture.respond({ url: 'http://fixture.invalid/api/v1/feedback/capabilities' })).body).data
yes(() => assert.ok(c.parseFeedbackCapabilities(fixtureCaps, customer)))
for (const bad of [{ audience: 'manager' }, { canRead: false }, { maximumRequestBytes: 0 }, { image: { ...image, contentTypes: ['image/svg+xml'] } }, { image: { ...image, extensions: ['.pdf'] } }]) yes(() => assert.throws(() => c.parseFeedbackCapabilities({ ...caps, ...bad }, customer)))
yes(() => assert.equal(c.parseFeedbackCapabilities({ ...caps, image: null }, customer).image, null))
for (const file of [{ name: 'x.jpg', type: 'image/jpeg', size: 101 }, { name: 'x.svg', type: 'image/jpeg', size: 2 }, { name: 'x.jpg', type: 'image/svg+xml', size: 2 }, { name: 'x.jpg', type: 'image/jpeg', size: 0 }]) yes(() => assert.equal(c.validFeedbackImage(file, image), false))
yes(() => assert.equal(c.validFeedbackImage({ name: 'X.JPG', type: 'image/jpeg', size: 100 }, image), true))
const user = { roleId: '3', restaurantId: '12', profiles: [{ roleId: '3', restaurantId: '12', isActive: true }], permissions: ['34'] }
yes(() => assert.equal(c.managerFeedbackAccess(user, 12), true))
for (const patch of [{ roleId: '2' }, { roleId: '1' }, { restaurantId: '13' }, { permissions: [] }, { profiles: [{ ...user.profiles[0], isActive: false }] }]) yes(() => assert.equal(c.managerFeedbackAccess({ ...user, ...patch }, 12), false))
yes(() => assert.equal(c.platformFeedbackAccess({ ...user, roleId: '1', permissions: ['35'] }, '1'), true))
yes(() => assert.equal(c.platformFeedbackAccess({ ...user, roleId: '1', permissions: ['35'] }, '3'), false))
for (const audience of ['unknown', 'constructor', 'toString', '__proto__']) yes(() => assert.equal(c.getFeedbackAudienceStrategy(audience), null))
const customerProfile = { ...user, roleId: '5' }, platformProfile = { ...user, roleId: '1', permissions: ['35'] }
for (const [audience, actor, globalRole, rid, expected] of [
  ['customer', customerProfile, '5', null, true], ['customer', customerProfile, '2', null, false],
  ['customer', customerProfile, '5', 12, false], ['customer', user, '5', null, false],
  ['manager', user, '3', 12, true], ['manager', user, '2', 12, true],
  ['manager', user, '1', 12, false], ['manager', user, '3', 13, false],
  ['manager', { ...user, permissions: [] }, '3', 12, false], ['manager', user, '3', null, false],
  ['support', platformProfile, '1', null, true], ['support', platformProfile, '1', 12, false],
  ['support', platformProfile, '3', null, false], ['support', user, '1', null, false],
  ['oversight', platformProfile, '1', null, true], ['oversight', platformProfile, '1', 12, true],
  ['oversight', platformProfile, '3', null, false], ['oversight', customerProfile, '5', null, false],
]) yes(() => assert.equal(c.getFeedbackAudienceStrategy(audience).canAccess(actor, globalRole, rid), expected))
for (const bad of [scope('oversight', 0), scope('oversight', -1), scope('manager', '12')]) yes(() => assert.throws(() => c.feedbackRoot(bad)))
const map = new Map(); globalThis.sessionStorage = { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) }
const requestId = '11111111-1111-4111-8111-111111111111', create = { requestId, kind: 'create', threadId: null, body: { requestId, destination: 'restaurant', restaurantId: 12, body: 'Private', imageFileId: 91, recordKind: 'order', recordId: 2 } }
yes(() => assert.deepEqual(c.storeFeedbackIntent(customer, create), create))
yes(() => assert.throws(() => c.storeFeedbackIntent(customer, create)))
yes(() => assert.equal(c.readFeedbackIntent(manager), null))
yes(() => assert.throws(() => c.parseFeedbackIntent(create, manager)))
for (const body of [{ ...create.body, requestId: 'different' }, { ...create.body, restaurantId: null }, { ...create.body, recordId: null }, { ...create.body, body: ' ' }, { ...create.body, imageFileId: -1 }]) yes(() => assert.throws(() => c.parseFeedbackIntent({ ...create, body }, customer)))
const newer = { ...create, requestId: '22222222-2222-4222-8222-222222222222', body: { ...create.body, requestId: '22222222-2222-4222-8222-222222222222' } }
map.set(customer.key, JSON.stringify(newer)); yes(() => assert.throws(() => c.removeFeedbackIntent(customer, create))); yes(() => assert.deepEqual(c.readFeedbackIntent(customer), newer))
yes(() => c.removeFeedbackIntent(customer, newer))
const receipt = { requestId, kind: 'create', scope: 'customer', scopeRestaurantId: null, threadId: 9, entryId: 1, version: 1, appliedAtUtc: now }
yes(() => assert.equal(c.parseFeedbackReceipt(receipt, customer, create).threadId, 9))
for (const patch of [{ requestId: newer.requestId }, { scope: 'manager' }, { scopeRestaurantId: 12 }, { kind: 'message' }, { version: 0 }, { entryId: null }]) yes(() => assert.throws(() => c.parseFeedbackReceipt({ ...receipt, ...patch }, customer, create)))
const notification = { typeId: 40, relatedEntityType: 'FeedbackThread', relatedEntityId: '9', payloadJson: JSON.stringify({ feedbackTarget: 'customer', threadId: 9, restaurantId: 12 }) }
yes(() => assert.equal(c.getNotificationTarget(notification, { ...user, roleId: '5' }), '/requests?threadId=9'))
for (const payload of [{ feedbackTarget: 'customer', threadId: '9', restaurantId: 12 }, { feedbackTarget: 'customer', threadId: 10, restaurantId: 12 }, { feedbackTarget: 'oversight', threadId: 9, restaurantId: 12 }]) yes(() => assert.equal(c.getNotificationTarget({ ...notification, payloadJson: JSON.stringify(payload) }, { ...user, roleId: '5' }), ''))
yes(() => assert.equal(c.getNotificationTarget({ ...notification, payloadJson: JSON.stringify({ feedbackTarget: 'manager', threadId: 9, restaurantId: 12 }) }, user), '/admin/customer-requests?restaurantId=12&threadId=9'))
yes(() => assert.equal(c.getNotificationTarget(notification, { ...user, roleId: '2' }), ''))
const handoff = JSON.parse(fs.readFileSync('docs/customer-feedback-ui-messages.json', 'utf8'))
for (const lang of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`, 'utf8'))
  yes(() => assert.deepEqual(handoff[lang], Object.fromEntries(Object.entries(catalog).filter(([key]) => key.startsWith('ui.feedback.')))))
}
console.log(`${checks} feedback contract/access/intent/notification/copy checks passed`)
