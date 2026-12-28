// Synthetic state for local browser checks; application code never imports this file.
import { reviewFixtureResponse, reviewFixtureState, reviewTime, publicReview } from './restaurant-reviews-fixtures.mjs'

export const visitId = 300
export const menuItems = [
  { id: 11, name: 'Nar souslu toyuq', price: 13 },
  { id: 12, name: 'Göbələk risottosu', price: 11 },
  { id: 13, name: 'Təqdim edilməyən yemək', price: 12 },
]
export function visitFixtureState(role) {
  const base = reviewFixtureState(role)
  const createRow = (id, itemId, comment) => ({
    id, itemId, visitId: 500 + id, targetId: 5000 + id, comment, authorName: 'Aysel', createdAt: reviewTime,
    rating: id === 32 ? 4.27 : 4, editedAt: null, likeCount: 1, reply: null, version: 1, restricted: false, deleted: false, liked: false, reactionVersion: 0,
  })
  return { base, role, rows: [createRow(33, 12, 'Risotto only'), createRow(32, 11, 'Chicken only'), createRow(31, null, 'Service only')],
    receipts: new Map(), reports: [], history: [], writes: [], reads: [], versions: new Map(), restrictedTargets: new Set(), nextId: 100,
    dropNext: false, dropUnapplied: false, rejectNext: false, lockedVisit: false, extraServedFoods: [], failFoodCursorOnce: null }
}
const page = items => ({ items, nextBeforeId: null })
const paged = items => ({ items, pageIndex: 1, totalPages: 1, totalCount: items.length, hasPreviousPage: false, hasNextPage: false })
const ok = data => ({ status: 200, data })
const error = (status, code) => ({ status, code })
const own = row => ({ ...publicReview(row), visibility: row.restricted ? 'AwaitingAdminReview' : 'Published' })
const visible = row => !row.deleted && !row.restricted
const publicFeed = rows => ({ ...page(rows.map(publicReview)), summary: {
  count: rows.length,
  average: rows.length ? Math.round(rows.reduce((sum, row) => sum + row.rating, 0) * 10 / rows.length) / 10 : null,
} })

export function visitFixtureResponse(state, url, method, body, headers) {
  const path = url.pathname
  const session = { id: visitId, statusId: state.lockedVisit ? 7001 : 7002, restaurantId: 1, restaurantName: 'Sahil Mətbəxi',
    tableId: 7, tableName: 'Masa 7', reservationId: null, openedAt: reviewTime, closedAt: state.lockedVisit ? null : reviewTime, timeZone: 'Asia/Baku', canCreateOrder: false }
  if (path === '/api/v1/public/table-sessions/my') return ok(paged([session]))
  if (path === `/api/v1/public/table-sessions/${visitId}`) return ok(session)
  if (path === `/api/v1/public/table-sessions/${visitId}/orders`) return ok(paged([]))
  if (path === `/api/v1/table-sessions/${visitId}/bill`) return ok({ tableSessionId: visitId, restaurantId: 1, reservationId: null,
    currencyCode: 'AZN', totalAmount: 24, depositCreditAmount: 0, paidAmount: 24, remainingAmount: 0,
    hasUnservedOrders: false, isOpen: state.lockedVisit, enabled: false, isTest: false, canPay: false, canClose: false, latestPayment: null })
  if (path === '/api/v1/public/restaurants/1/menu') return ok([{ id: 1, name: 'Əsas yeməklər', restaurantId: 1, items: menuItems }])
  if (!path.includes('/visit-reviews')) return reviewFixtureResponse(state.base, url, method, body, headers)
  if (method === 'GET') state.reads.push({ path, query: url.search })
  else state.writes.push({ path, method, body })
  if (path.startsWith('/api/v1/public/')) {
    const item = path.includes('/items/') ? Number(path.split('/items/')[1].split('/')[0]) : null
    return ok(publicFeed(state.rows.filter(row => row.itemId === item && visible(row))))
  }
  if (path.includes('/restaurants/2/')) return error(403, 'AccessDenied')
  const restaurant = '/api/v1/restaurants/1/visit-reviews'
  const customerVisit = `/api/v1/restaurants/1/visits/${visitId}/visit-reviews`
  const platform = '/api/v1/platform/visit-reviews'
  const role = state.role
  if (path.startsWith(platform) && role !== 1 || path.includes('/management') && role !== 3) return error(403, 'AccessDenied')
  const targetKey = item => item ?? 'service'
  const option = (itemId, itemName = null) => {
    const review = state.rows.find(x => x.visitId === visitId && x.itemId === itemId && !x.deleted)
    const key = targetKey(itemId)
    return { itemId, itemName, version: state.versions.get(key) || 0, canCreate: !review && !state.lockedVisit,
      awaitingAdminReview: state.restrictedTargets.has(key), review: review ? own(review) : null }
  }
  const lookup = path.match(/\/operations\/([a-z0-9-]+)$/)
  if (lookup) {
    const row = state.receipts.get(lookup[1])
    return row ? ok(row.receipt) : error(404, 'ReviewRequestNotFound')
  }
  const kindFilter = url.searchParams.get('kind')
  const matchesKind = r => !kindFilter || (r.itemId === null ? 'service' : 'food') === kindFilter
  if (method === 'GET') {
    if (path === customerVisit && role === 5) {
      const beforeItemId = Number(url.searchParams.get('beforeItemId') ?? Infinity)
      if (beforeItemId === state.failFoodCursorOnce) {
        state.failFoodCursorOnce = null
        return error(503, 'ReviewUnavailable')
      }
      const matching = [...menuItems.slice(0, 2), ...state.extraServedFoods].filter(item => item.id < beforeItemId).sort((a, b) => b.id - a.id)
      return ok({ visitId, eligibilityCode: state.lockedVisit ? 'AccountOpen' : 'Eligible', service: option(null), foods: {
        items: matching.slice(0, 20).map(item => option(item.id, item.name)), nextBeforeId: matching.length > 20 ? matching[19].id : null,
      } })
    }
    if (path === restaurant + '/reactions' && role === 5) {
      const ids = url.searchParams.getAll('reviewIds').map(Number)
      return ok(state.rows.filter(row => visible(row) && ids.includes(row.id)).map(row => ({ reviewId: row.id,
        canLike: row.visitId !== visitId, isOwn: row.visitId === visitId, liked: row.liked, version: row.reactionVersion, likeCount: row.likeCount })))
    }
    if (path === restaurant + '/management') {
      const beforeId = Number(url.searchParams.get('beforeId') ?? Infinity)
      const matching = state.rows.filter(row => visible(row) && matchesKind(row) && row.id < beforeId).sort((a, b) => b.id - a.id)
      return ok({ items: matching.slice(0, 20).map(row => ({ itemId: row.itemId, review: publicReview(row), canReply: !row.reply })),
        nextBeforeId: matching.length > 20 ? matching[19].id : null })
    }
    if (path === platform) return ok(page(state.rows.filter(matchesKind).map(row => ({ targetId: row.targetId, restaurantId: 1,
      visitId: row.visitId, itemId: row.itemId, version: row.version, isRestricted: row.restricted, isDeleted: row.deleted,
      review: publicReview(row), reportCount: state.reports.filter(r => r.targetId === row.targetId).length }))))
    if (path.endsWith('/reports') && path.startsWith(platform)) return ok(page(state.reports.filter(row => path === `${platform}/1/${row.targetId}/reports`).map(({ targetId, ...row }) => row)))
    if (path.endsWith('/history') && path.startsWith(platform)) return ok(page(state.history.filter(row => path === `${platform}/1/${row.targetId}/history`).map(({ targetId, ...row }) => row)))
    return error(404, 'ReviewNotFound')
  }
  if (!body?.requestId) return error(400, 'ReviewInvalid')
  if (state.rejectNext) { state.rejectNext = false; return error(400, 'ReviewInvalid') }
  if (state.dropUnapplied) { state.dropUnapplied = false; return { status: 0, drop: true } }
  const saved = state.receipts.get(body.requestId)
  const signature = JSON.stringify({ path, method, body })
  if (saved) return saved.signature === signature ? ok(saved.receipt) : error(409, 'ReviewRequestConflict')
  const parts = path.split('/')
  let row, kind
  if (path === customerVisit && role === 5) {
    const key = targetKey(body.itemId)
    if (state.lockedVisit || ![null, 11, 12].includes(body.itemId) || !option(body.itemId, '').canCreate) return error(409, 'ReviewVisitIneligible')
    if ((state.versions.get(key) || 0) !== body.expectedVersion) return error(409, 'ReviewChanged')
    const id = state.nextId++
    row = { id, itemId: body.itemId, visitId, targetId: 100 + (body.itemId || 0), authorName: 'Test', rating: body.rating, comment: body.comment,
      createdAt: reviewTime, editedAt: null, likeCount: 0, reply: null, version: body.expectedVersion + 1,
      restricted: state.restrictedTargets.has(key), liked: false, reactionVersion: 0, deleted: false }
    state.versions.set(key, row.version)
    state.rows.unshift(row); kind = 'create'
  } else if (path.endsWith('/visibility')) {
    row = state.rows.find(r => r.targetId === Number(parts.at(-2)))
    if (!row || body.expectedVersion !== row.version) return error(409, 'ReviewChanged')
    row.restricted = body.restricted; row.version++; kind = 'moderate'
    state.history.unshift({ id: String(state.history.length + 1), targetId: row.targetId,
      isRestricted: row.restricted, reason: body.reason, at: reviewTime, actorUserId: 1 })
  } else {
    const tail = parts.at(-1)
    row = state.rows.find(r => r.id === Number(tail === 'delete' || ['like', 'reply', 'report'].includes(tail) ? parts.at(-2) : tail))
    if (!row) return error(404, 'ReviewNotFound')
    kind = ['delete', 'like', 'reply', 'report'].includes(tail) ? tail : 'edit'
    if (kind === 'like') { row.likeCount += Number(body.liked) - Number(row.liked); row.liked = body.liked; row.reactionVersion++ }
    if (kind === 'reply') row.reply = { body: body.body, updatedAt: reviewTime, isEdited: false }
    if (kind === 'report') state.reports.push({ id: 1 + state.reports.length, targetId: row.targetId, reviewId: row.id, reportedByUserId: 4, reason: body.reason, createdAt: reviewTime })
    if (kind === 'edit' || kind === 'delete') {
      if (row.visitId !== visitId || row.version !== body.expectedVersion) return error(409, 'ReviewChanged')
      if (kind === 'edit') Object.assign(row, { rating: body.rating, comment: body.comment, editedAt: reviewTime })
      else row.deleted = true
      row.version++; state.versions.set(targetKey(row.itemId), row.version)
    }
  }
  const receipt = { requestId: body.requestId, kind, restaurantId: 1, visitId: row.visitId, itemId: row.itemId, reviewId: row.id, targetId: row.targetId, appliedAt: reviewTime }
  state.receipts.set(body.requestId, { signature, receipt })
  if (state.dropNext) { state.dropNext = false; return { status: 0, drop: true } }
  return ok(receipt)
}
