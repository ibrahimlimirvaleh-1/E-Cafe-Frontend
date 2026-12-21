import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { buildSync } = createRequire(import.meta.url)('esbuild')
const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export * from './src/shared/notifications/notificationTarget'" }, bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
const target = module.exports.getNotificationTarget
let checks = 0
const check = (actual, expected, message) => { assert.equal(actual, expected, message); checks++ }
const user = (roleId, permissions = []) => ({ userId: '42', roleId, restaurantId: '', permissions, profiles: [], restaurantRoles: [] })
const discovery = { id: '100', typeId: 41, typeName: 'RestaurantDiscovered', restaurantId: '12', relatedEntityType: 'RestaurantDiscovery', relatedEntityId: '12', payloadJson: JSON.stringify({ restaurantId: 12 }) }
check(target(discovery, user('5')), '/restaurants/12')
check(target({ ...discovery, restaurantId: undefined }, user('5')), '/restaurants/12', 'Global notification row supports public restaurant destination')
for (const role of ['1', '2', '3', '4', '5', '6']) check(target(discovery, user(role)), '/restaurants/12', 'A received notification links only to an existing public route, never changes role')
for (const id of [0, -1, 1.5, 2147483648, '12', null, false, {}, [], 'https://outside.invalid']) check(target({ ...discovery, payloadJson: JSON.stringify({ restaurantId: id }) }, user('5')), '')
for (const payloadJson of ['{', 'null', '[]', '"text"', '123', '{}']) check(target({ ...discovery, payloadJson }, user('5')), '')
for (const patch of [{ relatedEntityType: 'Restaurant' }, { relatedEntityType: 'FeedbackThread' }, { relatedEntityType: undefined }, { relatedEntityId: '13' }, { relatedEntityId: undefined }, { restaurantId: '13' }]) check(target({ ...discovery, ...patch }, user('5')), '')
for (const id of [1, 2147483647]) check(target({ ...discovery, restaurantId: String(id), relatedEntityId: String(id), payloadJson: JSON.stringify({ restaurantId: id }) }, user('5')), `/restaurants/${id}`)
for (const patch of [{ typeId: 0 }, { typeId: 0, typeName: 'Unknown' }, { typeName: 'Unknown' }]) check(target({ ...discovery, ...patch }, user('5')), '/restaurants/12', 'Existing notification name/entity compatibility convention')
for (const url of ['https://outside.invalid', '//outside.invalid', 'javascript:alert(1)', '/admin/users', '/restaurants/99']) check(target({ ...discovery, payloadJson: JSON.stringify({ restaurantId: 12, url, targetPath: url }) }, user('5')), '/restaurants/12', 'Payload URLs never control navigation')

const support = { id: '101', typeId: 40, typeName: 'FeedbackUpdated', relatedEntityType: 'FeedbackThread', relatedEntityId: '9', payloadJson: JSON.stringify({ feedbackTarget: 'support', threadId: 9, restaurantId: null }) }
for (const permission of ['ManagePlatformFeedback', '35']) check(target(support, user('1', [permission])), '/admin/support-requests?threadId=9')
for (const role of ['2', '3', '4', '5', '6']) check(target(support, user(role, ['35', 'ManagePlatformFeedback'])), '')
check(target(support, user('1')), '')
check(target(support, null), '')
for (const payload of [{ feedbackTarget: 'support', threadId: '9', restaurantId: null }, { feedbackTarget: 'support', threadId: 10, restaurantId: null }, { feedbackTarget: 'support', threadId: 9, restaurantId: 1 }, { feedbackTarget: 'oversight', threadId: 9, restaurantId: null }]) check(target({ ...support, payloadJson: JSON.stringify(payload) }, user('1', ['35'])), '')
check(target({ ...support, restaurantId: '1' }, user('1', ['35'])), '')
check(target({ ...support, payloadJson: JSON.stringify({ feedbackTarget: 'support', threadId: 9, restaurantId: null, url: 'https://outside.invalid', body: 'Do not display private fixture text' }) }, user('1', ['35'])), '/admin/support-requests?threadId=9')
const customer = { ...support, payloadJson: JSON.stringify({ feedbackTarget: 'customer', threadId: 9, restaurantId: null }) }
check(target(customer, user('5')), '/requests?threadId=9')
check(target(customer, user('1', ['35'])), '')
const manager = { ...support, restaurantId: '12', payloadJson: JSON.stringify({ feedbackTarget: 'manager', threadId: 9, restaurantId: 12 }) }
const ownManager = { ...user('3', ['34']), restaurantId: '12', profiles: [{ restaurantId: '12', roleId: '3', isActive: true }] }
check(target(manager, ownManager), '/admin/customer-requests?restaurantId=12&threadId=9')
check(target(manager, { ...ownManager, profiles: [] }), '')
const campaign = { id: '102', typeId: 39, typeName: 'RestaurantCampaignPublished', restaurantId: '12', relatedEntityType: 'CampaignPublication', relatedEntityId: '7', payloadJson: JSON.stringify({ restaurantId: 12, campaignId: 5, publicationId: 7 }) }
check(target(campaign, user('5')), '/restaurants/12#campaign-5')
console.log(`PASS ${checks} notification channel target contract checks; no provider or live API calls`)
