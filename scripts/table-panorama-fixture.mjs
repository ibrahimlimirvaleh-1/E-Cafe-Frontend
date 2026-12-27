import fs from 'node:fs'
import { feedbackFixture } from './feedback-fixture.mjs'

// Isolated synthetic API. No application imports this fixture or its CC0 test image.
export function panoramaFixture(role = 5, language = 'en') {
  const base = feedbackFixture(role || 5, language)
  const state = { role, requests: [], enabled: true, settingVersion: 1, media: new Map([[1, 1]]), versions: new Map([[1, 1], [2, 0]]), receipts: new Map(), drop: null, fail: null, denied: false, failImage: false, failContext: false, uploadFailure: false, empty: false, uploadId: 90 }
  const policy = { fileTypeId: 9, maxBytes: 10485760, extensions: ['.jpg', '.jpeg', '.png', '.webp'], mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxDimension: 12000, maxPixels: 24000000, projection: 'equirectangular' }
  const permissions = ['ViewRestaurantInfo', 'ManageTables', ...(role === 1 ? ['ManageTablePanoramas', '36'] : [])]
  let tokenGeneration = 0
  const profile = () => ({ ...base.profile(), roleId: role, permissions })
  const jwt = () => 'synthetic.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(role), restaurantId: profile().profiles[0]?.restaurantId, restaurantIds: profile().profiles.map(p => String(p.restaurantId)), restaurantRoles: profile().profiles.map(p => `${p.restaurantId}:${p.roleId}`), sessionId: 'panorama-fixture-session', sessionVersion: 1, jti: String(++tokenGeneration), exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
  const json = (data, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: status, message: '', data }) })
  const fail = (code, status) => ({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic failure' }) })
  const panorama = fs.readFileSync('scripts/fixtures/table-panorama/restaurant-panorama.jpg')
  const ordinary = fs.readFileSync('public/holiday-themes/national.jpg')
  const tables = () => state.empty ? [] : [1, 2].map(id => ({ id, restaurantId: 1, tableNo: id, name: state.longName || `Window table ${id}`, capacity: 4, isActive: true, isPublic: true, status: 'Available', fileUrl: id === 1 ? '/fixture-ordinary.jpg' : null }))
  const mediaPath = (audience, rid, id, version) => audience === 'public' ? `/api/v1/restaurants/${rid}/tables/${id}/panorama/${version}` : `/api/v1/${audience}/restaurants/${rid}/table-panoramas/${id}/${version}/image`
  const item = (audience, rid, id) => ({ tableId: id, version: state.versions.get(id) || 0, imageUrl: mediaPath(audience, rid, id, state.versions.get(id)), width: 2048, height: 1024 })
  async function respond(request) {
    const { url, method = 'GET', body = '', headers = {} } = request, u = new URL(url), p = u.pathname
    if (p.startsWith('/api/')) state.requests.push({ path: p, method, body, headers })
    if (p === '/fixture-ordinary.jpg') return { status: 200, contentType: 'image/jpeg', body: ordinary }
    if (!p.startsWith('/api/')) return null
    if (/\/user\/(refresh|login)$/.test(p)) return state.role ? json({ accessToken: jwt() }) : fail('SessionInvalid', 401)
    if (p === '/api/v1/profile') { if (state.profile401) { state.profile401 = false; return fail('SessionInvalid', 401) }; return json(profile()) }
    if (p === '/api/v1/user/mfa/status') return json({ enabled: true, required: true, recoveryCodesRemaining: 10 })
    if (/^\/api\/v1\/public\/restaurants\/\d+$/.test(p)) return json({ id: Number(p.split('/').at(-1)), name: 'Synthetic restaurant', isActive: true, hasActiveContract: true, fileUrl: '/fixture-ordinary.jpg', workingHours: [], campaigns: { activeCount: 0, latest: null }, rating: null, ratingCount: 0 })
    if (p === '/api/v1/restaurants/getAll') return json([{ id: 1, name: 'Synthetic restaurant', isActive: true, hasActiveContract: true }])
    if (state.booking && p.endsWith('/reservation-preselection')) return json({ restaurantId: 1, enabled: false, ready: true, canCreateSelection: false, existingSelectionSupported: true, unavailableReasonCode: null })
    if (p.endsWith('/tables/availability')) {
      const available = state.booking?.tables ?? tables()
      return json({ reservedAt: '2027-01-10T14:00:00Z', depositAmount: state.booking ? 0 : 10, isRestaurantOpen: true, hasAvailableTable: true, availableCount: available.length, tables: available, message: state.booking?.message })
    }
    if (/\/restaurants\/1\/tables$/.test(p)) return json(tables())
    if (p === '/api/v1/file/upload') { if (state.uploadFailure) return { abort: true }; return json({ id: ++state.uploadId }) }
    const route = p.match(/^\/api\/v1\/(?:(admin|manager)\/)?restaurants\/(\d+)\/table-panoramas(.*)$/)
    const pubImage = p.match(/^\/api\/v1\/restaurants\/(\d+)\/tables\/(\d+)\/panorama\/(\d+)$/)
    if (route || pubImage) {
      const audience = route?.[1] || 'public', rid = Number(route?.[2] || pubImage?.[1]), suffix = route?.[3] || ''
      if (state.denied || audience === 'admin' && role !== 1 || audience === 'manager' && (role !== 3 || rid !== 1)) return fail('AccessDenied', 403)
      if (pubImage || suffix.endsWith('/image')) {
        const parts = suffix.split('/'), id = Number(pubImage?.[2] || parts[1]), version = Number(pubImage?.[3] || parts[2])
        return state.failImage || !state.media.has(id) || state.versions.get(id) !== version || audience === 'public' && !state.enabled ? fail('TablePanoramaNotFound', 404) : { status: 200, contentType: 'image/jpeg', body: panorama }
      }
      if (!suffix && method === 'GET') {
        if (state.failContext) return fail('AccessDenied', 403)
        if (audience === 'public') return json({ restaurantId: rid, items: rid === 1 && state.enabled ? [...state.media.keys()].map(id => item(audience, rid, id)) : [] })
        return json({ restaurantId: rid, restaurantName: 'Synthetic restaurant', enabled: state.enabled, settingVersion: state.settingVersion, canManage: role === 1, uploadPolicy: role === 1 ? policy : null, tables: tables().map(t => ({ tableId: t.id, tableNo: t.tableNo, name: t.name, isActive: t.isActive, version: state.versions.get(t.id), hasPanorama: state.media.has(t.id), imageUrl: state.media.has(t.id) ? mediaPath(audience, rid, t.id, state.versions.get(t.id)) : null, width: state.media.has(t.id) ? 2048 : null, height: state.media.has(t.id) ? 1024 : null })) })
      }
      if (suffix.startsWith('/operations/')) return state.receipts.has(suffix.split('/').at(-1)) ? json(state.receipts.get(suffix.split('/').at(-1))) : fail('TablePanoramaRequestNotFound', 404)
      if (role !== 1) return fail('AccessDenied', 403)
      const input = JSON.parse(body), existing = state.receipts.get(input.requestId)
      if (existing) return json(existing)
      if (state.drop === 'before') { state.drop = null; return { abort: true } }
      if (state.fail) { const code = state.fail; state.fail = null; return fail(code, 409) }
      const kind = suffix === '/setting' ? 'setting' : method === 'DELETE' ? 'delete' : 'save', id = kind === 'setting' ? null : Number(suffix.slice(1))
      if (input.expectedVersion !== (kind === 'setting' ? state.settingVersion : state.versions.get(id))) return fail('TablePanoramaChanged', 409)
      const version = input.expectedVersion + 1
      if (kind === 'setting') { state.enabled = input.enabled; state.settingVersion = version }
      else { state.versions.set(id, version); if (kind === 'save') state.media.set(id, input.imageFileId); else state.media.delete(id) }
      const receipt = { requestId: input.requestId, kind, restaurantId: rid, tableId: id, version, enabled: kind === 'setting' ? input.enabled : null, hasPanorama: kind === 'setting' ? null : kind === 'save' }
      state.receipts.set(input.requestId, receipt)
      if (state.drop === 'after') { state.drop = null; return { abort: true } }
      return json(receipt)
    }
    if (!p.startsWith('/api/')) return null
    return base.respond(request)
  }
  return { state, policy, respond, jwt, profile }
}
