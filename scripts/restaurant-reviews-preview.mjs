import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { reviewFixtureState, reviewFixtureResponse } from './restaurant-reviews-fixtures.mjs'
export function startReviewPreview({ mock = false, port = 5296, dist = path.resolve('dist') } = {}) {
if (!mock) throw Error('Only an explicit local mock preview is supported')
const sessions = new Map()
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first; use a valid local port')
return http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { res.writeHead(403); res.end(); return }
    const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname
    const role = { customer: 5, guest: 0, manager: 3, admin: 1 }[p.split('/')[2]]
    let key = req.headers.cookie?.match(/(?:^|;\s*)ecafeReviewQA=([a-f0-9-]+)/)?.[1]
    if (p.startsWith('/__preview/') && role !== undefined || !sessions.has(key)) {
      key = randomUUID(); sessions.set(key, reviewFixtureState(role ?? 5)); res.setHeader('Set-Cookie', `ecafeReviewQA=${key}; HttpOnly; SameSite=Strict; Path=/`)
      if (sessions.size > 30) sessions.delete(sessions.keys().next().value)
      if (role !== undefined) { res.writeHead(302, { Location: role === 3 ? '/admin/restaurants/1/reviews?reviewId=40' : role === 1 ? '/admin/restaurant-reviews?restaurantId=1&visitId=1040' : '/restaurants/1#restaurant-reviews' }); res.end(); return }
    }
    const state = sessions.get(key)
    if (p.startsWith('/hubs/')) { res.writeHead(404); res.end(); return }
    if (p.startsWith('/api/')) {
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 65536) throw Error('Body too large') }
      const result = reviewFixtureResponse(state, url, req.method, raw ? JSON.parse(raw) : null, req.headers)
      res.writeHead(result.status || 400, { 'Content-Type': 'application/json' }); res.end(result.status === 204 ? undefined : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic local response' } : result.data)); return
    }
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || req.method !== 'GET') { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
}).listen(port, '127.0.0.1', () => console.log(`MOCK ONLY http://127.0.0.1:${port}/__preview/customer ; /__preview/guest ; /__preview/manager ; /__preview/admin`))
}
if (typeof process !== 'undefined' && process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) startReviewPreview({ mock: process.argv.includes('--mock'), port: Number(process.env.PORT || 5296) })
