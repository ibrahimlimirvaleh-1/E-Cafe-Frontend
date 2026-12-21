import fs from 'node:fs'
import path from 'node:path'

export const fixtureTime = '2026-12-20T12:00:00Z'
export function feedbackFixture(role = 5, language = 'en') {
  const profiles = [1, 5].includes(role) ? [] : [1, 2].map(restaurantId => ({ restaurantId, roleId: role, restaurantName: `Fixture restaurant ${restaurantId}`, isActive: true }))
  const state = { role, language, requests: [], threads: [1, 2].map(id => ({ id, destination: id === 1 ? 'restaurant' : 'support', restaurantId: id === 1 ? 1 : null, restaurantName: id === 1 ? 'Fixture restaurant 1' : null, status: 'new', version: 1, createdAtUtc: fixtureTime, updatedAtUtc: fixtureTime, recordKind: null, recordId: null, entries: [{ id: id * 100, sequence: 1, kind: 'message', authorKind: 'customer', body: `Private fixture request ${id}`, image: false, createdAtUtc: fixtureTime }] })), receipts: new Map(), drop: null, fail: null, denied: false, imageFailure: false, capabilitiesFailure: false, imageEnabled: true, requestBytes: 16384 }
  const policy = { fileTypeId: 8, maximumBytes: 10485760, extensions: ['.jpg', '.jpeg', '.png', '.webp', '.avif'], contentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] }
  const permissions = role === 1 ? ['35', 'ManagePlatformFeedback'] : role === 3 ? ['34', 'ManageCustomerFeedback'] : []
  const profile = () => ({ userId: '42', name: 'Fixture', surname: 'Customer', email: 'fixture@example.invalid', roleId: role, isActive: true, profiles })
  const jwt = () => `header.${Buffer.from(JSON.stringify({ ...profile(), roleId: String(role), restaurantId: profiles[0]?.restaurantId, restaurantIds: profiles.map(p => String(p.restaurantId)), restaurantRoles: profiles.map(p => `${p.restaurantId}:${p.roleId}`), permissions, sessionId: 'feedback-fixture-session', sessionVersion: 1 })).toString('base64url')}.signature`
  const image = fs.readFileSync(path.resolve('public/holiday-themes/national.jpg'))
  const json = (data, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: status, message: '', data }) })
  const problem = (code, status) => ({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Fixture failure' }) })
  async function respond({ url, method = 'GET', headers = {}, body = '' }) {
    const parsed = new URL(url, 'http://fixture.invalid'), p = parsed.pathname
    if (!p.startsWith('/api/v1/')) return null
    const selectedRole = Number(headers['x-active-role-id'] || role), selectedRestaurant = Number(headers['x-active-restaurant-id'] || profiles[0]?.restaurantId || 0)
    const record = { path: p, method, body, headers, url: parsed.toString() }; state.requests.push(record)
    if (p === '/api/v1/user/refresh') return json({ accessToken: jwt() })
    if (p === '/api/v1/profile') return json(profile())
    if (p.includes('/localization/dictionaries')) return json({ language, version: 'fixture', fallbackLanguage: 'az', messages: {} })
    if (p.includes('/localization/preference')) return json({ language })
    if (p === '/api/v1/announcements/pending') return json({ roleId: selectedRole, restaurantId: [1, 5].includes(selectedRole) ? null : selectedRestaurant, items: [], hasMore: false })
    if (p.endsWith('/unread-count')) return json({ count: 0 })
    if (p.includes('/notifications/paged')) return json({ items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasPreviousPage: false, hasNextPage: false })
    if (p.includes('/notifications')) return json([])
    if (/^\/api\/v1\/public\/restaurants\/\d+$/.test(p)) { const id = Number(p.split('/').at(-1)); return json({ id, name: `Fixture restaurant ${id}`, address: 'Synthetic fixture address', isActive: true, hasActiveContract: true, workingHours: [], campaigns: { activeCount: 0, latest: null }, rating: null, ratingCount: 0, fileUrl: '/fixture-restaurant.jpg' }) }
    if (p === '/api/v1/file/upload') return state.imageFailure ? problem('UploadFailed', 400) : json({ id: 91 })
    if (p.includes('/feedback')) {
      if (state.denied) return problem('AccessDenied', 403)
      let audience, rid = null, root
      const manager = p.match(/^\/api\/v1\/restaurants\/(\d+)\/feedback/)
      if (manager) { audience = 'manager'; rid = Number(manager[1]); root = manager[0] }
      else if (p.startsWith('/api/v1/admin/feedback/support')) { audience = 'support'; root = '/api/v1/admin/feedback/support' }
      else if (p.startsWith('/api/v1/admin/feedback/oversight')) { audience = 'oversight'; root = '/api/v1/admin/feedback/oversight' }
      else { audience = 'customer'; root = '/api/v1/feedback' }
      if (audience === 'customer' && selectedRole !== 5 || audience === 'manager' && (selectedRole !== 3 || rid !== selectedRestaurant) || ['support', 'oversight'].includes(audience) && selectedRole !== 1) return problem('AccessDenied', 403)
      const suffix = p.slice(root.length), readable = row => audience === 'customer' || audience === 'support' ? audience === 'customer' || row.destination === 'support' : row.destination === 'restaurant' && (audience === 'oversight' || row.restaurantId === rid)
      const readMarks = state.readMarks ??= new Map(), reader = `${audience}:${selectedRestaurant}`
      const unread = row => audience === 'oversight' ? 0 : row.entries.filter(entry => (audience === 'customer' ? entry.authorKind !== 'customer' : entry.authorKind === 'customer') && entry.sequence > (readMarks.get(`${reader}:${row.id}`) ?? 0)).length
      const info = row => ({ ...Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'entries')), lastSequence: row.entries.at(-1).sequence, unreadCount: unread(row), capabilities: { canReply: audience !== 'oversight' && row.status !== 'resolved', canResolve: ['manager', 'support'].includes(audience) && row.status !== 'resolved', canReopen: audience === 'customer' && row.status === 'resolved', canMarkRead: audience !== 'oversight' } })
      if (suffix === '/capabilities') return state.capabilitiesFailure ? problem('AccessDenied', 403) : json({ audience, restaurantId: rid, canCreate: audience === 'customer', canRead: true, maximumRequestBytes: state.requestBytes, pageSize: 20, image: state.imageEnabled ? policy : null })
      if (suffix === '/restaurants') {
        const all = Array.from({ length: state.restaurantCount ?? 2 }, (_, index) => ({ id: index + 1, name: `Fixture restaurant ${index + 1}` })).filter(row => row.id > Number(parsed.searchParams.get('afterId') || 0) && (!parsed.searchParams.get('search') || row.name.includes(parsed.searchParams.get('search'))))
        const items = all.slice(0, 20), hasMore = all.length > items.length
        return json({ items, hasMore, nextAfterId: hasMore ? items.at(-1).id : null })
      }
      if (suffix === '/records') return json({ items: [{ kind: parsed.searchParams.get('kind'), id: 31, restaurantId: Number(parsed.searchParams.get('restaurantId') || 1), createdAtUtc: fixtureTime }], hasMore: false, nextBeforeId: null })
      if (suffix.startsWith('/operations/')) { const receipt = state.receipts.get(suffix.split('/').at(-1)); return receipt && receipt.scope === audience && receipt.scopeRestaurantId === rid ? json(receipt) : problem('FeedbackRequestNotFound', 404) }
      if (!suffix && method === 'GET') {
        if (state.failList) return problem('AccessDenied', 403)
        const all = state.threads.filter(row => readable(row) && (!parsed.searchParams.get('status') || row.status === parsed.searchParams.get('status')) && (!parsed.searchParams.get('restaurantId') || row.restaurantId === Number(parsed.searchParams.get('restaurantId'))) && (parsed.searchParams.get('unreadOnly') !== 'true' || unread(row) > 0)).sort((a, b) => b.id - a.id)
        const offset = Number(parsed.searchParams.get('cursor')?.replace('fixture:', '') || 0), rows = all.slice(offset, offset + 20), hasMore = offset + rows.length < all.length
        return json({ items: rows.map(row => ({ ...info(row), preview: row.entries.at(-1).body })), hasMore, nextCursor: hasMore ? `fixture:${offset + rows.length}` : null })
      }
      const match = suffix.match(/^\/(\d+)(.*)$/), thread = state.threads.find(row => row.id === Number(match?.[1])), action = match?.[2] ?? ''
      if (match && (!thread || !readable(thread))) return problem('FeedbackNotFound', 404)
      if (match && !action && method === 'GET') return state.failDetail ? problem('AccessDenied', 403) : json(info(thread))
      if (action === '/entries' && method === 'GET') {
        if (state.failEntries) return problem('AccessDenied', state.failEntries)
        const remaining = thread.entries.filter(entry => entry.sequence > Number(parsed.searchParams.get('afterSequence') || 0)), rows = remaining.slice(0, 20), hasMore = remaining.length > rows.length
        return json({ items: rows.map(({ image, ...entry }) => ({ ...entry, isMine: audience === 'customer' ? entry.authorKind === 'customer' : entry.authorKind === audience, imageUrl: image ? `${root}/${thread.id}/entries/${entry.id}/image` : null })), hasMore, nextAfterSequence: hasMore ? rows.at(-1).sequence : null })
      }
      if (/^\/entries\/\d+\/image$/.test(action)) return state.imageFailure ? problem('FeedbackNotFound', 404) : { status: 200, contentType: 'image/jpeg', body: image }
      if (action === '/read') {
        if (audience === 'oversight') return problem('AccessDenied', 403)
        const value = JSON.parse(body).upToSequence; readMarks.set(`${reader}:${thread.id}`, Math.max(value, readMarks.get(`${reader}:${thread.id}`) ?? 0)); return { status: 204, body: '' }
      }
      if (method === 'POST') {
        if (audience === 'oversight') return problem('AccessDenied', 403)
        const payload = JSON.parse(body), existing = state.receipts.get(payload.requestId)
        if (existing) return json(existing)
        if (state.drop === 'before') { state.drop = null; return { abort: true } }
        if (state.fail) { const failure = state.fail; state.fail = null; return problem(failure.code, failure.status) }
        if (thread && payload.expectedVersion !== thread.version) return problem('FeedbackChanged', 409)
        const kind = !suffix ? 'create' : action === '/messages' ? 'message' : action === '/resolve' ? 'resolve' : 'reopen'
        if (kind === 'message' && thread.status === 'resolved') return problem('FeedbackResolved', 409)
        if (kind === 'resolve' && !['manager', 'support'].includes(audience) || kind === 'reopen' && audience !== 'customer' || kind === 'create' && audience !== 'customer') return problem('AccessDenied', 403)
        const row = kind === 'create' ? { id: state.threads.length + 10, destination: payload.destination, restaurantId: payload.restaurantId, restaurantName: payload.restaurantId ? `Fixture restaurant ${payload.restaurantId}` : null, status: 'new', version: 1, recordKind: payload.recordKind, recordId: payload.recordId, createdAtUtc: fixtureTime, updatedAtUtc: fixtureTime, entries: [] } : thread
        if (kind === 'create') state.threads.unshift(row); else row.version++
        if (kind === 'resolve') row.status = 'resolved'
        else if (kind === 'reopen' || audience !== 'customer') row.status = 'active'
        const entry = { id: row.id * 100 + row.entries.length + 1, sequence: row.entries.length + 1, kind: kind === 'resolve' ? 'resolution' : kind === 'reopen' ? 'reopen' : 'message', authorKind: audience, body: payload.body ?? payload.reason, image: Boolean(payload.imageFileId), createdAtUtc: fixtureTime }; row.entries.push(entry)
        const receipt = { requestId: payload.requestId, kind, scope: audience, scopeRestaurantId: rid, threadId: row.id, entryId: entry.id, version: row.version, appliedAtUtc: fixtureTime }; state.receipts.set(payload.requestId, receipt)
        if (state.drop === 'after') { state.drop = null; return { abort: true } }
        return json(receipt)
      }
      return problem('FeedbackNotFound', 404)
    }
    return json({})
  }
  return { state, respond, jwt, profile, policy }
}
