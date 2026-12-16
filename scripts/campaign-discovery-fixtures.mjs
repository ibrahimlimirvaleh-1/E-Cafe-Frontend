// Synthetic local QA only. No provider, real user or upstream API is reachable.
import { campaignFixtureState, campaignFixtureRead, campaignFixtureMutation, campaignFixtureProfile, campaignFixtureToken, fixtureRestaurant, campaignTime } from './restaurant-campaigns-fixtures.mjs'
import { catalogFixturePage, catalogGroups } from './catalog-filters-fixtures.mjs'
export function discoveryFixtureState() {
  const state = campaignFixtureState()
  const template = state.records[0]
  state.records = Array.from({ length: 40 }, (_, i) => ({ ...structuredClone(template), id: i + 1, title: `QA campaign ${i + 1}`, body: 'Synthetic restaurant news for local testing.', translations: [{ languageCode: 'en', title: `QA English campaign ${i + 1}`, body: null }, { languageCode: 'ru', title: `Тестовая акция ${i + 1}`, body: null }] }))
  Object.assign(state, { nextId: 41, role: 5, userId: '42', sessionId: 'discovery-test', email: { emailEnabled: true, version: 0 }, calls: [], failedPreference: 0, failedUnsubscribe: 0, unsubscribeCount: 0, failPublic: false, noCampaigns: false, notifications: true, preference: 'az', publications: 0 })
  return state
}
export function discoveryResponse(state, url, method, body, headers) {
  const p = url.pathname, language = headers['accept-language']?.split(',')[0]?.split('-')[0] || state.preference
  state.calls.push({ path: p, query: url.search, method, body, language, authorization: Boolean(headers.authorization) })
  const ok = data => ({ status: 200, data }), fail = (status, code) => ({ status, code })
  const summary = rid => {
    if (rid !== 1 || state.noCampaigns) return { activeCount: 0, latest: null }
    const page = campaignFixtureRead(state, true, Infinity, rid, language)
    return { activeCount: state.records.filter(r => r.isPublished && r.restaurantId === rid).length, latest: page.items[0] || null }
  }
  if (/\/user\/(refresh|login)$/.test(p)) return state.role ? ok({ accessToken: campaignFixtureToken(state.role, state.userId, state.sessionId) }) : fail(401, 'SessionInvalid')
  if (p === '/api/v1/profile') return ok(campaignFixtureProfile(state.role, state.userId))
  if (p === '/api/v1/user/sessions') return ok([])
  if (p.includes('/localization/dictionaries/')) return ok({ language, version: 'mock', messages: {} })
  if (p.includes('/localization/preference')) { if (method !== 'GET') state.preference = body.language; return ok({ language: state.preference }) }
  if (p.endsWith('/announcements/pending')) return ok({ roleId: state.role, restaurantId: state.role === 3 ? 1 : null, items: [], hasMore: false })
  if (p.endsWith('/notifications/unread-count')) return ok({ count: state.notifications ? 1 : 0 })
  if (p.endsWith('/notifications/paged')) return ok({ items: state.notifications ? [{ id: 900, title: 'QA campaign publication', message: 'Synthetic inbox message', typeId: 39, typeName: 'RestaurantCampaignPublished', restaurantId: 1, relatedEntityType: 'CampaignPublication', relatedEntityId: 700, payloadJson: JSON.stringify({ restaurantId: 1, campaignId: 1, publicationId: 700 }), isRead: false, createdAt: campaignTime }] : [], pageIndex: 1, totalCount: state.notifications ? 1 : 0, totalPages: state.notifications ? 1 : 0, hasPreviousPage: false, hasNextPage: false })
  if (/\/notifications\/900\/read$/.test(p)) return ok(null)
  if (p === '/api/v1/customers/me/campaign-email-preference') {
    if (state.role !== 5) return fail(403, 'AccessDenied')
    if (state.failedPreference) return fail(state.failedPreference, state.failedPreference === 409 ? 'CampaignChanged' : 'SessionInvalid')
    if (method === 'PUT') {
      if (body.expectedVersion !== state.email.version) return fail(409, 'CampaignChanged')
      if (body.emailEnabled !== state.email.emailEnabled) state.email = { emailEnabled: body.emailEnabled, version: state.email.version + 1 }
    }
    return ok({ ...state.email })
  }
  if (p === '/api/v1/public/campaign-email/unsubscribe') {
    if (method !== 'POST') return fail(405, 'MethodNotAllowed')
    state.unsubscribeCount++
    return state.failedUnsubscribe ? fail(state.failedUnsubscribe, 'CampaignInvalid') : { status: 204 }
  }
  if (p === '/api/v1/public/restaurants/groups') return ok(catalogGroups)
  if (p === '/api/v1/public/restaurants') {
    const page = catalogFixturePage(url.searchParams)
    return ok({ ...page, items: page.items.map(r => ({ ...r, campaigns: summary(r.id) })) })
  }
  if (/^\/api\/v1\/(public\/)?restaurants\/[12]$/.test(p)) {
    const rid = Number(p.split('/').at(-1))
    return ok({ ...fixtureRestaurant, id: rid, name: rid === 1 ? 'QA Restaurant' : 'QA Second Restaurant', campaigns: summary(rid) })
  }
  const match = p.match(/^\/api\/v1\/(public\/)?restaurants\/(\d+)\/campaigns(?:\/(.*))?$/)
  if (match) {
    const publicRead = Boolean(match[1]), rid = Number(match[2]), suffix = match[3] || ''
    if (!publicRead && state.role !== 3) return fail(403, 'AccessDenied')
    if (suffix.endsWith('/image')) return { status: 200, image: true }
    if (publicRead && suffix) return fail(404, 'CampaignNotFound')
    if (method === 'GET' && !suffix) return state.failPublic && publicRead ? fail(503, 'Unavailable') : ok(campaignFixtureRead(state, publicRead, Number(url.searchParams.get('beforeId') || Infinity), rid, language))
    if (method !== 'GET' && !publicRead) {
      const previous = state.records.find(r => r.id === Number(suffix.split('/')[0]))?.isPublished
      const result = campaignFixtureMutation(state, method, suffix, body)
      if (!result.status && suffix.endsWith('/publish') && previous === false) state.publications++
      return result.status ? result : ok(result.data)
    }
    return fail(404, 'CampaignNotFound')
  }
  if (/\/(menu|tables)$/.test(p)) return ok([])
  return fail(404, 'FixtureRouteMissing')
}
