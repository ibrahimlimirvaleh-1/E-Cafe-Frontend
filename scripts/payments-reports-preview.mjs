import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { paymentFixture } from './payments-reports-fixture.mjs'
import { paymentReportFixture } from './payments-reports-report-fixture.mjs'

if (!process.argv.includes('--mock')) throw Error('Explicit --mock required; no real API is ever forwarded')
const port = Number(process.env.PORT || 5319), dist = path.resolve('dist'), sessions = new Map()
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build and valid local port required')
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { res.writeHead(403); res.end(); return }
    const url = new URL(req.url, `http://127.0.0.1:${port}`), mode = url.pathname.match(/^\/__preview\/(waiter|manager|owner|platform)$/)?.[1]
    let key = req.headers.cookie?.match(/(?:^|;\s*)ecafePaymentQA=([a-f0-9-]+)/)?.[1]
    if (mode || !sessions.has(key)) {
      key = randomUUID(); const role = mode === 'platform' ? 1 : mode === 'owner' ? 2 : mode === 'manager' ? 3 : 4
      sessions.set(key, [1, 2].includes(role) ? paymentReportFixture(role, 'az') : paymentFixture(role, 'az'))
      if (sessions.size > 30) sessions.delete(sessions.keys().next().value)
      res.setHeader('Set-Cookie', `ecafePaymentQA=${key}; HttpOnly; SameSite=Strict; Path=/`)
      if (mode) {
        const target = role === 4 ? '/waiter/restaurants/1/sessions/21/orders?tab=bill' : role === 3 ? '/admin/reservations' : '/admin?view=reports'
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><meta charset="utf-8"><script>for(const key of Object.keys(localStorage))if(key.startsWith('ecafe.'))localStorage.removeItem(key);sessionStorage.clear();localStorage.setItem('ecafe.language','az');localStorage.setItem('ecafe.activeProfile.42',${JSON.stringify(role === 1 ? '' : `1:${role}`)});location.replace(${JSON.stringify(target)})</script>`); return
      }
    }
    if (url.pathname === '/hubs/user-events/negotiate') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ negotiateVersion: 1, connectionId: 'payment-preview', connectionToken: 'payment-preview', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] })); return }
    if (url.pathname.startsWith('/api/')) {
      const chunks = []; let length = 0
      for await (const chunk of req) { length += chunk.length; if (length > 65536) throw Error('Fixture request bound'); chunks.push(chunk) }
      const result = await sessions.get(key).respond({ url: url.href, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() })
      if (result?.abort) { req.socket.destroy(); return }
      if (!result) { res.writeHead(404); res.end(); return }
      res.writeHead(result.status, result.contentType ? { 'Content-Type': result.contentType } : {}); res.end(result.body); return
    }
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile() || req.method !== 'GET') { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
})
const { Server } = createRequire(import.meta.url)('ws'), sockets = new Server({ server, path: '/hubs/user-events' })
sockets.on('connection', socket => socket.on('message', message => { if (String(message).includes('"protocol"')) socket.send('{}\x1e') }))
const ping = setInterval(() => { for (const socket of sockets.clients) if (socket.readyState === 1) socket.send('{"type":6}\x1e') }, 5000)
server.on('close', () => { clearInterval(ping); sockets.close() })
server.listen(port, '127.0.0.1', () => console.log(`MOCK ONLY: http://127.0.0.1:${port}/__preview/waiter ; /__preview/manager ; /__preview/owner ; /__preview/platform`))
