import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

if (!process.argv.includes('--mock')) throw new Error('Synthetic preview requires --mock; no upstream API exists.')
const port = Number(process.env.PORT || 5260), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Build first and use a valid local port.')
const profile = { userId: '42', name: 'Demo', surname: 'Manager', roleId: 3, restaurantId: 1, isActive: true, profiles: [{ restaurantId: 1, restaurantName: 'Local preselection preview', roleId: 3, roleName: 'Manager', isActive: true }], permissions: ['EditRestaurantInfo', 'ViewRestaurantInfo'] }
const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile, roleId: '3', restaurantRoles: ['1:3'], sessionId: 'synthetic-preselection-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
const setting = { restaurantId: 1, enabled: false, version: 1, ready: false, canEnable: false, canCreateSelection: false, existingSelectionSupported: false, unavailableReasonCode: 'PreselectionFlowNotReady', blockers: ['selectionStorage', 'selectionRevisionAndHistory', 'arrivalConsentAndOrderConversion'] }
let language = 'az'
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200, code = 'NotFound') => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Local synthetic preview only' } : { data })) }
  try {
    const p = new URL(req.url, `http://127.0.0.1:${port}`).pathname
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 10000) return json(null, 413) }
    const body = raw ? JSON.parse(raw) : null
    if (p.startsWith('/api/')) {
      if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: token() })
      if (p.includes('/user/logout')) { res.writeHead(204); res.end(); return }
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/preference')) { language = body?.language || language; return json({ language }) }
      if (p.includes('/localization/dictionaries/')) return json({ language: p.split('/').at(-1), version: 'mock', fallbackLanguage: 'az', messages: {} })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 3, restaurantId: 1, items: [], hasMore: false })
      if (p.endsWith('/notifications/paged')) return json({ items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasNextPage: false, hasPreviousPage: false })
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p === '/api/v1/restaurants/1/reservation-preselection') {
        if (req.method === 'GET') return json(setting)
        if (req.method === 'PUT') {
          if (typeof body?.enabled !== 'boolean' || body.expectedVersion !== 1 || Object.keys(body).some(k => !['enabled', 'expectedVersion'].includes(k))) return json(null, 400, 'InvalidRequest')
          return body.enabled ? json(null, 409, 'PreselectionFlowNotReady') : json(setting)
        }
      }
      return json(null, 404)
    }
    if (p.startsWith('/hubs')) return json(null, 404)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`Synthetic preselection preview: http://127.0.0.1:${port}/admin/restaurants/1/reservation-settings`))
