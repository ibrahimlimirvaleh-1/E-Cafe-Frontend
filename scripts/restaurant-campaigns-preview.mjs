import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { campaignFixtureState, campaignFixtureRead, campaignFixtureMutation, campaignFixtureProfile, campaignFixtureToken, fixtureRestaurant } from './restaurant-campaigns-fixtures.mjs'

if (!process.argv.includes('--mock')) throw Error('Only --mock is supported. No upstream API exists.')
const port = Number(process.env.PORT || 5285), dist = path.resolve('dist'), state = campaignFixtureState()
state.records[0].translations = [{ languageCode: 'en', title: 'QA English news title', body: null }, { languageCode: 'ru', title: null, body: 'Синтетическое описание для локального просмотра.' }]
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and select a valid port.')
const photo = () => fs.readFileSync(process.env.CAMPAIGN_PREVIEW_PHOTO || path.join(dist, 'ecafe-icon.png'))
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname
  const language = req.headers['accept-language']?.split(',')[0]?.split('-')[0] || 'az'
  const role = req.headers.cookie?.includes('campaignPreviewRole=3') ? 3 : 5
  const json = (data, status = 200, code = 'CampaignInvalid') => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Synthetic preview response' } : { data })) }
  const binary = (bytes, type) => { res.writeHead(200, { 'Content-Type': type }); res.end(bytes) }
  try {
    if (p === '/__preview/manager' || p === '/__preview/customer') { res.writeHead(302, { 'Set-Cookie': `campaignPreviewRole=${p.endsWith('manager') ? 3 : 5}; HttpOnly; SameSite=Lax; Path=/`, Location: p.endsWith('manager') ? '/admin/restaurants/1/campaigns' : '/restaurants/1' }); res.end(); return }
    if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: campaignFixtureToken(role, '42', 'campaign-preview-' + role) })
    if (p.endsWith('/profile')) return json(campaignFixtureProfile(role))
    if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', messages: {} })
    if (p.includes('/localization/preference')) return json({ language })
    if (p.endsWith('/announcements/pending')) return json({ roleId: role, restaurantId: role === 3 ? 1 : null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json({ items: [], pageIndex: 1, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json({ count: 0 })
    if (p === '/api/v1/file/upload' && role === 3 && req.headers.authorization) { for await (const _ of req) { /* Discard local preview bytes. */ } return json({ id: state.nextFileId++, fileName: 'Synthetic upload' }) }
    const match = p.match(/^\/api\/v1\/(public\/)?restaurants\/(\d+)\/campaigns(?:\/(.*))?$/)
    if (match) {
      const publicRead = Boolean(match[1]), rid = Number(match[2]), suffix = match[3] || ''
      if (rid !== 1 || !publicRead && (role !== 3 || !req.headers.authorization)) return json(null, 403, 'AccessDenied')
      if (suffix.endsWith('/image')) { const row = state.records.find(r => r.id === Number(suffix.split('/')[0])); return row?.imageFileId && (!publicRead || row.isPublished) ? binary(photo(), 'image/jpeg') : json(null, 404, 'CampaignNotFound') }
      if (publicRead && suffix) return json(null, 404, 'CampaignNotFound')
      if (req.method === 'GET' && !suffix) return json(campaignFixtureRead(state, publicRead, Number(url.searchParams.get('beforeId') || Infinity), rid, language))
      if (req.method === 'GET' && suffix.startsWith('by-request/')) { const receipt = state.receipts.get(suffix.split('/').at(-1)); return receipt ? json(state.records.find(r => r.id === receipt.id)) : json(null, 404, 'CampaignNotFound') }
      if (req.method === 'GET') { const row = state.records.find(r => r.id === Number(suffix)); return row ? json(row) : json(null, 404, 'CampaignNotFound') }
      if (publicRead) return json(null, 405)
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) return json(null, 413) }
      const result = campaignFixtureMutation(state, req.method, suffix, JSON.parse(raw))
      return result.status ? json(null, result.status, result.code) : json(result.data)
    }
    if (p === '/api/v1/public/restaurants/1' || p === '/api/v1/restaurants/1') return json(fixtureRestaurant)
    if (p.endsWith('/restaurants/1/menu') || p.endsWith('/restaurants/1/tables')) return json([])
    if (p.startsWith('/api/') || p.startsWith('/hubs')) return json(null, 404)
    if (req.method !== 'GET') return json(null, 405)
    if (p === '/fixture-restaurant.png') return binary(fs.readFileSync(process.env.CAMPAIGN_PREVIEW_RESTAURANT_PHOTO || path.join(dist, 'ecafe-icon.png')), 'image/png')
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`MOCK ONLY: http://127.0.0.1:${port}/restaurants/1 ; manager: /__preview/manager`))
