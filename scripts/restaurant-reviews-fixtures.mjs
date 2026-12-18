// Synthetic, loopback-only QA state. Never imported by application source.
import { discoveryFixtureState, discoveryResponse } from './campaign-discovery-fixtures.mjs'
import { campaignFixtureProfile } from './restaurant-campaigns-fixtures.mjs'
export const reviewTime = '2026-12-17T10:00:00.123456+00:00'
export function reviewFixtureState(role = 5) {
  const state = discoveryFixtureState(); Object.assign(state, { role, noCampaigns: true, records: [], notifications: false, receipts: new Map(), reviewCalls: [], nextReview: 41, failNext: 0, dropNext: false, dropBeforeSave: false, adminPermission: true })
  state.visits = [{ visitId: 300, openedAt: reviewTime, closedAt: reviewTime, eligibilityCode: 'Eligible', canCreate: true, version: 0, awaitingAdminReview: false, review: null }, { visitId: 299, openedAt: reviewTime, closedAt: null, eligibilityCode: 'AccountOpen', canCreate: false, version: 0, awaitingAdminReview: false, review: null }, { visitId: 298, openedAt: reviewTime, closedAt: reviewTime, eligibilityCode: 'ServiceNotReceived', canCreate: false, version: 0, awaitingAdminReview: false, review: null }]
  state.reviews = Array.from({ length: 40 }, (_, i) => ({ id: 40 - i, rid: 1, visitId: 1040 - i, owner: 'other', authorName: i === 0 ? 'Aysel' : 'QA', rating: i % 5 + 1, comment: i === 2 ? null : i === 0 ? 'Yeməklər və xidmət xoşuma gəldi. <script>plain text</script>' : 'Synthetic review ' + (40 - i), createdAt: reviewTime, editedAt: null, likeCount: 2, reply: i === 0 ? { body: 'Ziyarətiniz üçün təşəkkür edirik.', updatedAt: reviewTime, isEdited: false } : null, replyVersion: i === 0 ? 1 : 0, canReply: true, restricted: false, deleted: false, version: 1 }))
  state.reviews[0].rating = 3.4; state.reviews[1].rating = 3.7
  const own = state.reviews.find(r => r.id === 20); own.owner = '42'; own.visitId = 297; own.rating = 4
  state.visits.push({ visitId: 297, openedAt: reviewTime, closedAt: reviewTime, eligibilityCode: 'AlreadyReviewed', canCreate: false, version: 1, awaitingAdminReview: false, review: ownReview(own) })
  state.reactions = new Map(); state.reports = []; state.history = []
  return state
}
const visible = row => !row.restricted && !row.deleted
const ownReview = r => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, editedAt: r.editedAt, visibility: r.restricted ? 'Hidden' : 'Public' })
export const publicReview = r => ({ id: r.id, authorName: r.authorName, rating: r.rating, comment: r.comment, createdAt: r.createdAt, editedAt: r.editedAt, likeCount: r.likeCount, reply: r.reply })
export function fixtureSummary(state, rid) { const rows = state.reviews.filter(r => r.rid === rid && visible(r)); return { average: rows.length ? Math.round(rows.reduce((a, r) => a + r.rating, 0) / rows.length * 10) / 10 : null, count: rows.length } }
const page = (items, cursor, id) => { const rows = items.filter(r => BigInt(id(r)) < BigInt(cursor || '9223372036854775807')).sort((a, b) => BigInt(id(a)) > BigInt(id(b)) ? -1 : 1); return { items: structuredClone(rows.slice(0, 20)), nextBeforeId: rows.length > 20 ? id(rows[19]) : null } }
export function reviewFixtureResponse(state, url, method, body, headers = {}) {
  const p = url.pathname, ok = data => ({ status: 200, data }), fail = (status, code) => ({ status, code })
  const profile = () => ({ ...campaignFixtureProfile(state.role, state.userId), ...([4, 6].includes(state.role) ? { restaurantId: 1, profiles: [{ restaurantId: 1, restaurantName: 'QA Restaurant', roleId: state.role, isActive: true }] } : {}), ...(state.role === 1 ? { permissions: state.adminPermission ? ['ModerateRestaurantReviews'] : [] } : {}) })
  if (/\/user\/(refresh|login)$/.test(p)) return state.role ? ok({ accessToken: 'synthetic.' + Buffer.from(JSON.stringify({ ...profile(), sessionId: state.sessionId, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic' }) : fail(401, 'SessionInvalid')
  if (p === '/api/v1/profile') return ok(profile())
  const route = p.match(/^\/api\/v1\/(public\/)?restaurants\/(\d+)\/reviews(?:\/(.*))?$/), admin = p.match(/^\/api\/v1\/platform\/restaurant-reviews(?:\/(.*))?$/)
  if (!route && !admin) {
    const result = discoveryResponse(state, url, method, body, headers)
    if (/\/restaurants(?:\/\d+)?$/.test(p) && result.status === 200) {
      const enrich = row => { const summary = fixtureSummary(state, Number(row.id)); return { ...row, ratingAverage: summary.average, ratingCount: summary.count } }
      if (result.data.items) result.data.items = result.data.items.map(enrich); else result.data = enrich(result.data)
    }
    return result
  }
  state.reviewCalls.push({ path: p, method, body: structuredClone(body), query: url.search })
  const rid = route ? Number(route[2]) : 0, suffix = route?.[3] || '', isPublic = Boolean(route?.[1]), rows = state.reviews.filter(r => r.rid === rid)
  const affiliated = (state.affiliatedRestaurantIds ?? ([2, 3, 4, 6].includes(state.role) ? [1] : [])).includes(rid)
  if (!isPublic && (!state.role || admin && state.role !== 1)) return fail(state.role ? 403 : 401, 'AccessDenied')
  if (admin && !state.adminPermission) return fail(403, 'AccessDenied')
  const lookup = (suffix.match(/operations\/([\w-]+)/) || admin?.[1]?.match(/\d+\/operations\/([\w-]+)/))?.[1]
  if (lookup && method === 'GET') {
    if (state.receiptReadStatus) return fail(state.receiptReadStatus, 'AccessDenied')
    const receipt = state.receipts.get(lookup)?.receipt
    return receipt && (receipt.kind === 'like') === suffix.startsWith('reactions/operations/') ? ok(receipt) : fail(404, 'ReviewRequestNotFound')
  }
  if (method === 'GET') {
    if (isPublic && !suffix) return ok({ ...page(rows.filter(visible).map(publicReview), url.searchParams.get('beforeId'), r => r.id), summary: fixtureSummary(state, rid) })
    if (suffix === 'me') return state.customerReadStatus ? fail(state.customerReadStatus, 'AccessDenied') : state.role === 5 ? ok({ canInteract: true, maxCommentLength: 1000, visits: page(rid === 1 ? state.visits : [], url.searchParams.get('beforeVisitId'), r => r.visitId) }) : fail(403, 'AccessDenied')
    if (suffix === 'reactions') {
      if (state.reactionReadStatus) return fail(state.reactionReadStatus, 'AccessDenied')
      return ok(url.searchParams.getAll('reviewIds').map(Number).map(id => rows.find(r => r.id === id && visible(r))).filter(Boolean).map(r => ({
        reviewId: r.id, liked: state.reactions.get(r.id)?.liked ?? false, version: state.reactions.get(r.id)?.version ?? 0, likeCount: r.likeCount, isOwn: r.owner === state.userId,
        ...(state.legacyReactionResponse ? {} : { canLike: !affiliated && r.owner !== state.userId }),
      })))
    }
    if (suffix === 'management') return state.managerReadStatus ? fail(state.managerReadStatus, 'AccessDenied') : state.role === 3 && rid === 1 ? ok(page(rows.filter(visible).map(r => ({ review: publicReview(r), replyVersion: r.replyVersion, canReply: r.canReply })), url.searchParams.get('beforeId'), r => r.review.id)) : fail(403, 'AccessDenied')
    if (admin) {
      const parts = (admin[1] || '').split('/'), visitId = Number(parts[0])
      if (parts[1] === 'reports') return ok(page(state.reports.filter(r => r.visitId === visitId).map(({ visitId, ...r }) => r), url.searchParams.get('beforeId'), r => r.id))
      if (parts[1] === 'history') return ok(page(state.history.filter(r => r.visitId === visitId).map(({ visitId, ...r }) => r), url.searchParams.get('beforeId'), r => r.id))
      const filter = Number(url.searchParams.get('restaurantId') || 0)
      return ok(page(state.reviews.filter(r => !filter || r.rid === filter).map(r => ({ visitId: r.visitId, restaurantId: r.rid, version: r.version, isRestricted: r.restricted, isDeleted: r.deleted, review: publicReview(r), reportCount: state.reports.filter(v => v.visitId === r.visitId).length })), url.searchParams.get('beforeVisitId'), r => r.visitId))
    }
    return fail(404, 'ReviewNotFound')
  }
  if (state.failNext) { const status = state.failNext; state.failNext = 0; return fail(status, status === 409 ? 'ReviewChanged' : status === 401 ? 'SessionInvalid' : 'ReviewInvalid') }
  if (state.dropBeforeSave) { state.dropBeforeSave = false; return { status: 0, drop: true } }
  if (!body?.requestId) return fail(400, 'ReviewInvalid')
  if (state.receipts.has(body.requestId)) { const old = state.receipts.get(body.requestId); return old.signature === JSON.stringify({ p, body }) ? ok(old.receipt) : fail(409, 'ReviewRequestConflict') }
  let row, visit, kind, target
  if (admin) { const parts = admin[1].split('/'); target = Number(parts[1]); row = state.reviews.find(r => r.rid === Number(parts[0]) && r.visitId === target); kind = 'moderate' }
  else if (!suffix && method === 'POST') { kind = 'create'; visit = state.visits.find(v => v.visitId === body.visitId); target = body.visitId }
  else { const parts = suffix.split('/'), management = parts[0] === 'management'; target = Number(parts[management ? 1 : 0]); row = rows.find(r => r.id === target); kind = management ? parts[2] === 'report' ? 'report' : parts[3] === 'delete' ? 'deleteReply' : 'reply' : parts[1] === 'like' ? 'like' : parts[1] === 'delete' ? 'delete' : 'edit'; visit = state.visits.find(v => v.visitId === row?.visitId) }
  if (['create', 'edit', 'delete'].includes(kind) && state.role !== 5 || ['reply', 'deleteReply', 'report'].includes(kind) && (state.role !== 3 || rid !== 1)) return fail(403, 'AccessDenied')
  if (kind === 'create') {
    if (rid !== 1 || !visit || !visit.canCreate) return fail(409, 'ReviewVisitIneligible')
    if (visit.version !== body.expectedVersion) return fail(409, 'ReviewChanged')
    row = { id: state.nextReview++, rid, visitId: visit.visitId, owner: state.userId, authorName: 'QA', rating: body.rating, comment: body.comment?.trim() || null, createdAt: reviewTime, editedAt: null, likeCount: 0, reply: null, replyVersion: 0, canReply: true, restricted: visit.awaitingAdminReview, deleted: false, version: visit.version + 1 }; state.reviews.push(row)
    Object.assign(visit, { version: row.version, canCreate: false, eligibilityCode: 'AlreadyReviewed', review: ownReview(row) })
  } else {
    if (!row) return fail(404, 'ReviewNotFound')
    const reaction = state.reactions.get(row.id) || { liked: false, version: 0 }
    const expected = kind === 'like' ? reaction.version : ['reply', 'deleteReply'].includes(kind) ? row.replyVersion : kind === 'moderate' ? row.version : visit?.version
    if (kind !== 'report' && expected !== body.expectedVersion) return fail(409, 'ReviewChanged')
    if (['edit', 'delete'].includes(kind) && row.owner !== state.userId) return fail(403, 'AccessDenied')
    if (kind === 'edit') { Object.assign(row, { rating: body.rating, comment: body.comment?.trim() || null, editedAt: reviewTime }); row.version++; Object.assign(visit, { version: row.version, review: ownReview(row) }) }
    if (kind === 'delete') { row.deleted = true; row.version++; Object.assign(visit, { version: row.version, canCreate: true, review: null, eligibilityCode: 'Eligible' }) }
    if (kind === 'like') { if (!visible(row)) return fail(404, 'ReviewNotFound'); if (row.owner === state.userId) return fail(409, 'ReviewSelfReaction'); if (affiliated) return fail(403, 'AccessDenied'); row.likeCount += Number(body.liked) - Number(reaction.liked); state.reactions.set(row.id, { liked: body.liked, version: reaction.version + 1 }) }
    if (['reply', 'deleteReply'].includes(kind)) { if (!row.canReply) return fail(403, 'AccessDenied'); row.replyVersion++; row.reply = kind === 'reply' ? { body: body.body.trim(), updatedAt: reviewTime, isEdited: row.reply !== null } : null }
    if (kind === 'report') state.reports.push({ id: state.reports.length + 1, visitId: row.visitId, reviewId: row.id, reportedByUserId: 42, reason: body.reason, createdAt: reviewTime })
    if (kind === 'moderate') { row.restricted = body.restricted; row.version++; const own = state.visits.find(v => v.visitId === row.visitId); if (own) { own.version = row.version; own.awaitingAdminReview = row.restricted; if (own.review) own.review.visibility = row.restricted ? 'Hidden' : 'Public' } state.history.push({ id: String(9007199254740993n + BigInt(state.history.length)), visitId: row.visitId, isRestricted: row.restricted, reason: body.reason, at: reviewTime, actorUserId: 42 }) }
  }
  const receipt = { requestId: body.requestId, kind, restaurantId: row.rid, visitId: row.visitId, reviewId: row.id, appliedAt: reviewTime }
  state.receipts.set(body.requestId, { signature: JSON.stringify({ p, body }), receipt })
  if (state.dropNext) { state.dropNext = false; return { status: 0, drop: true } }
  return ok(receipt)
}
