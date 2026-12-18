import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
const compiled = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: "export * from './src/features/restaurantReviews/reviewContracts'; export * from './src/features/restaurantReviews/reviewAccess'; export * from './src/features/restaurantReviews/reviewIntentStorage'; export * from './src/features/restaurantReviews/reviewRating'" }, bundle: true, write: false, platform: 'node', format: 'cjs' }).outputFiles[0].text
const module = { exports: {} }
new Function('module', 'exports', 'require', compiled)(module, module.exports, createRequire(import.meta.url))
const c = module.exports
let checks = 0
const pass = (a, b) => { assert.deepEqual(a, b); checks++ }, rejects = fn => { assert.throws(fn); checks++ }
const time = '2026-12-17T10:00:00.1234567+00:00', uuid = '12345678-1234-1234-1234-123456789abc'
const review = { id: 9, authorName: 'QA', rating: 4, comment: '<script>text</script>', createdAt: time, editedAt: null, likeCount: 3, reply: null }
const reaction = { reviewId: 9, liked: false, version: 0, likeCount: 3, isOwn: false }
pass(c.reviewReactions([reaction], [9]), [{ ...reaction, canLike: false, capabilityKnown: false }])
pass(c.reviewReactions([{ ...reaction, canLike: true }], [9]), [{ ...reaction, canLike: true, capabilityKnown: true }])
pass(c.reviewReactions([{ ...reaction, canLike: false }], [9])[0].capabilityKnown, true)
pass(c.reviewReactions([{ ...reaction, canLike: true, isOwn: true }], [9])[0].canLike, false)
for (const canLike of [null, 'true', 1]) rejects(() => c.reviewReactions([{ ...reaction, canLike }], [9]))
rejects(() => c.reviewReactions([reaction, reaction], [9]))
rejects(() => c.reviewReactions([reaction], [10]))
pass(c.publicReview({ ...review, customerId: 5, phone: 'private', visitId: 100, visibility: 'hidden' }), review)
pass(c.reviewSummary({ average: null, count: 0 }), { average: null, count: 0 })
for (const summary of [{ average: 0, count: 0 }, { average: null, count: 3 }, { average: 4, count: 0 }, { average: '4', count: 2 }, { average: 6, count: 1 }]) rejects(() => c.reviewSummary(summary))
for (const patch of [{ id: '9' }, { likeCount: -1 }, { rating: 0 }, { rating: 1.55 }, { authorName: '' }, { reply: {} }, { editedAt: 'invalid' }]) rejects(() => c.publicReview({ ...review, ...patch }))
pass(c.publicReviewPage({ items: [review], nextBeforeId: 9, summary: { average: 4.5, count: 230 } }).summary.count, 230)
for (const items of [[review, review], [{ ...review, id: 8 }, review], Array(21).fill(review)]) rejects(() => c.reviewPage({ items, nextBeforeId: null }, c.publicReview, r => r.id))
rejects(() => c.publicReviewPage({ items: [review], nextBeforeId: 8, summary: { average: 4, count: 1 } }))
rejects(() => c.publicReviewPage({ items: [review], nextBeforeId: null, summary: { average: 4, count: 1 } }, 9))
for (const id of ['9007199254740993', '9223372036854775807']) pass(c.reviewLongId(id), id)
for (const id of [9007199254740993, '01', '-1', '9223372036854775808', '0', '1e3']) rejects(() => c.reviewLongId(id))
const history = { items: [{ id: '9007199254740993', isRestricted: true, reason: 'Plain reason', at: time, actorUserId: 1 }], nextBeforeId: '9007199254740993' }
pass(c.reviewHistory(history).nextBeforeId, '9007199254740993'); rejects(() => c.reviewHistory(history, '9007199254740993'))
for (const id of ['', '00000000-0000-0000-0000-000000000000', 'notuuid']) rejects(() => c.reviewUuid(id))
const intents = [
  { kind: 'create', targetId: 100, expectedVersion: 0, rating: 5, comment: '  hi  ' },
  { kind: 'edit', targetId: 9, expectedVersion: 3, rating: 2, comment: '   ' },
  { kind: 'delete', targetId: 9, expectedVersion: 3 },
  { kind: 'like', targetId: 9, expectedVersion: 0, liked: false },
  { kind: 'reply', targetId: 9, expectedVersion: 2, body: ' Thanks ' },
  { kind: 'deleteReply', targetId: 9, expectedVersion: 2 },
  { kind: 'report', targetId: 9, reason: ' reason ' },
  { kind: 'moderate', targetId: 100, expectedVersion: 2, reason: ' reason ', restricted: true },
].map(r => c.parseReviewIntent({ requestId: uuid, restaurantId: 1, ...r }))
for (const intent of intents) {
  const body = c.reviewRequestBody(intent)
  pass(body.requestId, uuid); pass('targetId' in body, false); pass('restaurantId' in body, false)
  const receipt = { requestId: uuid, kind: intent.kind, restaurantId: 1, visitId: 100, reviewId: 9, appliedAt: time }
  pass(c.reviewReceipt(receipt, intent).kind, intent.kind)
  for (const patch of [{ requestId: '22345678-1234-1234-1234-123456789abc' }, { restaurantId: 2 }, { kind: 'other' }]) rejects(() => c.reviewReceipt({ ...receipt, ...patch }, intent))
}
pass(c.reviewRequestBody(intents[0]).comment, 'hi'); pass(c.reviewRequestBody(intents[1]).comment, null)
pass(c.reviewRequestBody(intents[3]).liked, false); pass(c.reviewRequestBody(intents[6]), { requestId: uuid, reason: 'reason' })
const user = { roleId: '1', restaurantId: undefined, permissions: [], profiles: [] }
pass(c.moderationReviewAccess(user, '1'), false); pass(c.moderationReviewAccess({ ...user, permissions: ['33'] }, '1'), true)
for (const roleId of ['2', '3', '4', '5', '6']) pass(c.moderationReviewAccess({ ...user, roleId, permissions: ['33'] }, roleId), false)
pass(c.moderationReviewAccess({ ...user, permissions: ['33'] }, '3'), false)
pass(c.managerReviewAccess({ ...user, roleId: '3', restaurantId: '1', permissions: ['EditRestaurantInfo'] }, 1), true)
pass(c.managerReviewAccess({ ...user, roleId: '3', restaurantId: '2', permissions: ['EditRestaurantInfo'] }, 1), false)
pass(c.customerReviewAccess({ ...user, roleId: '5' }, '5'), true); pass(c.customerReviewAccess({ ...user, roleId: '5' }, '1'), false)
const data = new Map(); globalThis.sessionStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) }
pass(c.saveReviewIntent('owner', intents[0]), intents[0]); pass(c.readReviewIntent('other-owner'), null)
rejects(() => c.saveReviewIntent('owner', intents[1])); c.clearReviewIntent('owner', 'different'); pass(c.readReviewIntent('owner'), intents[0])
c.clearReviewIntent('owner', uuid); pass(c.readReviewIntent('owner'), null)
data.set('bad', '{}'); rejects(() => c.readReviewIntent('bad'))
for (let tenth = 10; tenth <= 50; tenth++) {
  const rating = tenth / 10
  pass(c.reviewRating(rating), rating)
  pass(c.publicReview({ ...review, rating }).rating, rating)
  pass(c.parseReviewRatingInput(rating.toFixed(1)), rating)
  pass(c.parseReviewRatingInput(rating.toFixed(1).replace('.', ',')), rating)
  const intent = { ...intents[0], rating }
  pass(c.reviewRequestBody(intent).rating, rating)
  pass(c.saveReviewIntent('decimal', intent).rating, rating); pass(c.readReviewIntent('decimal').rating, rating); c.clearReviewIntent('decimal', uuid)
}
for (const rating of [0.9, 5.1, 3.45, 3.49, 4.01, 3.4000000000000004, '3.4', null, true, NaN, Infinity]) rejects(() => c.reviewRating(rating))
for (const input of ['', ' ', '0', '0.9', '5.1', '5.01', '3.45', '3,45', '3e0', '3.', '3,', 'NaN', '-3.4', '1,2.3', '3.400000000000000000000001']) pass(c.parseReviewRatingInput(input), null)
for (const input of ['3.40', '3,40', ' 3,400 ', '03.40']) pass(c.parseReviewRatingInput(input), 3.4)
pass(c.reviewRequestBody({ ...intents[0], rating: 4.0 }), c.reviewRequestBody({ ...intents[0], rating: 4 }))
pass(JSON.stringify(c.reviewRequestBody({ ...intents[0], rating: 4.0 })), JSON.stringify(c.reviewRequestBody({ ...intents[0], rating: 4 })))
rejects(() => c.reviewInteger(3.4)); rejects(() => c.reviewInteger(3.4, 0))
const own = c.customerReviews({ canInteract: true, maxCommentLength: 1000, visits: { items: [{ visitId: 100, openedAt: time, closedAt: time, eligibilityCode: 'AlreadyReviewed', canCreate: false, version: 2, awaitingAdminReview: false, review: { id: 9, rating: 3.4, comment: 'unchanged', createdAt: time, editedAt: null, visibility: 'Public' } }], nextBeforeId: null } })
pass(own.visits.items[0].review.rating, 3.4)
pass(c.managerReviews({ items: [{ review: { ...review, rating: 3.7 }, replyVersion: 2, canReply: true }], nextBeforeId: null }).items[0].review.rating, 3.7)
pass(c.moderationReviews({ items: [{ visitId: 100, restaurantId: 1, version: 2, isRestricted: false, isDeleted: false, review: { ...review, rating: 3.4 }, reportCount: 0 }], nextBeforeId: null }).items[0].review.rating, 3.4)
console.log(`PASS ${checks} decimal rating, safe projection, receipt, payload, role, storage and Int64 cursor contract checks; no backend E2E claim`)
