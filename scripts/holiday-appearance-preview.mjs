import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { holidayFixtureState, holidayResponse } from './holiday-appearance-fixtures.mjs'
if (!process.argv.includes('--mock')) throw Error('Only synthetic --mock preview is supported')
const state = holidayFixtureState(), dist = path.resolve('dist'), port = Number(process.env.PORT || 5291)
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first')
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (p === '/__preview/admin' || p === '/__preview/customer') { state.role = p.endsWith('admin') ? 1 : 5; res.writeHead(302, { Location: state.role === 1 ? '/admin/appearance/holiday' : '/' }); res.end(); return }
    if (p.startsWith('/hubs/')) { res.writeHead(404); res.end(); return }
    if (p.startsWith('/api/')) {
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw Error('Body too large') }
      const result = holidayResponse(state, url, req.method, raw ? JSON.parse(raw) : null, req.headers)
      res.writeHead(result.status, { 'Content-Type': result.image ? 'image/png' : 'application/json' })
      res.end(result.status === 204 ? undefined : result.image ? fs.readFileSync(path.join(dist, 'ecafe-icon.png')) : JSON.stringify(result.status >= 400 ? { code: result.code, message: 'Synthetic local response' } : { data: result.data })); return
    }
    const photo = p === '/fixture-restaurant.png' || p.startsWith('/__catalog_photos__/')
    const file = photo ? path.join(dist, 'ecafe-icon.png') : path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || req.method !== 'GET') { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
}).listen(port, '127.0.0.1', () => console.log(`MOCK ONLY http://127.0.0.1:${port}/admin/appearance/holiday ; / ; default OFF, synthetic admin save only`))
