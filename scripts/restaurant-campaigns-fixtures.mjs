// Local-only synthetic business state. Never imported by application source.
export const campaignTime = '2026-12-15T12:00:00Z'
export function campaignFixtureState() {
  const row = (id, title, body, imageFileId = null) => ({ id, restaurantId: 1, title, body, translations: [], imageFileId, imageUrl: imageFileId ? `/api/v1/restaurants/1/campaigns/${id}/image` : null, isPublished: true, version: 1, createdAt: campaignTime, updatedAt: null, publishedAt: campaignTime })
  return { records: [row(2, 'QA restaurant news', 'Synthetic text-only restaurant news. No menu price, deposit or reservation is changed.'), row(1, 'QA breakfast campaign', 'Synthetic campaign content for local visual tests. '.repeat(7), 71)], receipts: new Map(), nextId: 3, nextFileId: 72 }
}
export function campaignFixtureRead(state, publicRead, beforeId = Infinity, rid = 1, language = 'az') {
  const visible = state.records.filter(r => r.restaurantId === rid && (!publicRead || r.isPublished) && r.id < beforeId).sort((a, b) => b.id - a.id)
  const items = visible.slice(0, 30).map(row => {
    const translation = row.translations.find(row => row.languageCode === language)
    return publicRead ? { id: row.id, restaurantId: row.restaurantId, title: translation?.title || row.title, body: translation?.body || row.body, imageUrl: row.imageFileId ? `/api/v1/public/restaurants/${rid}/campaigns/${row.id}/image` : null, publishedAt: row.publishedAt } : structuredClone(row)
  })
  const hasMore = visible.length > items.length
  return { items, hasMore, nextBeforeId: hasMore ? items.at(-1).id : null, ...(!publicRead ? { limits: { titleMaxLength: 120, bodyMaxLength: 600, translationLanguages: ['az', 'en', 'ru'], defaultLanguageCode: 'az' } } : {}) }
}
const extra = rows => (rows || []).map(row => ({ languageCode: row.languageCode, title: row.title?.trim() || null, body: row.body?.trim() || null })).filter(row => row.title || row.body).sort((a, b) => a.languageCode.localeCompare(b.languageCode))
export function campaignFixtureMutation(state, method, suffix, body) {
  const error = (status, code) => ({ status, code })
  if (!suffix && method === 'POST') {
    const translations = extra(body.translations)
    const canonical = JSON.stringify({ title: body.title.trim(), body: body.body.trim(), imageFileId: body.imageFileId, ...(translations.length ? { translations } : {}) })
    const old = state.receipts.get(body.requestId)
    if (old) return old.canonical === canonical ? { data: state.records.find(r => r.id === old.id) } : error(409, 'CampaignRequestConflict')
    const id = state.nextId++, row = { id, restaurantId: 1, title: body.title.trim(), body: body.body.trim(), translations, imageFileId: body.imageFileId, imageUrl: body.imageFileId ? `/api/v1/restaurants/1/campaigns/${id}/image` : null, isPublished: false, version: 1, createdAt: campaignTime, updatedAt: null, publishedAt: null }
    state.records.push(row); state.receipts.set(body.requestId, { canonical, id }); return { data: row }
  }
  const [id, action] = suffix.split('/'), row = state.records.find(r => r.id === Number(id))
  if (!row) return error(404, 'CampaignNotFound')
  if (body.expectedVersion !== row.version) return error(409, 'CampaignChanged')
  if (method === 'PUT') { Object.assign(row, { title: body.title.trim(), body: body.body.trim(), ...(body.translations != null ? { translations: extra(body.translations) } : {}), imageFileId: body.imageFileId, imageUrl: body.imageFileId ? `/api/v1/restaurants/1/campaigns/${row.id}/image` : null, updatedAt: campaignTime }); row.version++ }
  else if (['publish', 'unpublish'].includes(action)) { const enabled = action === 'publish'; if (row.isPublished !== enabled) { row.isPublished = enabled; row.version++; row.updatedAt = campaignTime; row.publishedAt = enabled ? campaignTime : null } }
  else return error(400, 'CampaignInvalid')
  return { data: row }
}
export const fixtureRestaurant = { id: 1, name: 'QA Restaurant', location: 'Synthetic address', phone: '+994 00 000 00 00', restaurantGroupName: 'QA Group', imageUrls: ['/fixture-restaurant.png'], timeZone: 'Asia/Baku', isOpen: true, hasActiveContract: true, ratingAverage: 0, workingHours: [], todayWorkingHours: null }
export function campaignFixtureProfile(role = 3, userId = '42') {
  return { userId, name: 'QA', surname: 'User', email: 'qa@example.invalid', roleId: role, restaurantId: [2, 3].includes(role) ? 1 : null, isActive: true, profiles: [2, 3].includes(role) ? [{ restaurantId: 1, restaurantName: 'QA Restaurant', roleId: role, isActive: true }] : [], permissions: [2, 3].includes(role) ? ['EditRestaurantInfo', 'ViewRestaurantInfo'] : [] }
}
export function campaignFixtureToken(role = 3, userId = '42', sessionId = 'campaign-qa-session') { return 'synthetic.' + Buffer.from(JSON.stringify({ ...campaignFixtureProfile(role, userId), sessionId, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic' }
