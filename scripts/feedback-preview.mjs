import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { feedbackFixture } from './feedback-fixture.mjs'

if (!process.argv.includes('--mock')) throw Error('This server requires explicit --mock and never forwards API requests')
const port = Number(process.env.PORT || 5308), dist = path.resolve('dist'), sessions = new Map()
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and choose a valid local port')
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host)) { res.writeHead(403); res.end(); return }
    const url = new URL(req.url, `http://127.0.0.1:${port}`), mode = url.pathname.match(/^\/__preview\/(customer|manager|support|oversight)$/)?.[1]
    let key = req.headers.cookie?.match(/(?:^|;\s*)ecafeFeedbackQA=([a-f0-9-]+)/)?.[1]
    if (mode || !sessions.has(key)) {
      key = randomUUID(); sessions.set(key, feedbackFixture(mode === 'manager' ? 3 : mode === 'support' || mode === 'oversight' ? 1 : 5, 'az'))
      res.setHeader('Set-Cookie', `ecafeFeedbackQA=${key}; HttpOnly; SameSite=Strict; Path=/`)
      if (sessions.size > 30) sessions.delete(sessions.keys().next().value)
      if (mode) {
        const target = mode === 'manager' ? '/admin/customer-requests?restaurantId=1&threadId=1' : mode === 'support' ? '/admin/support-requests?threadId=2' : mode === 'oversight' ? '/admin/restaurant-requests?threadId=1' : '/requests?threadId=1'
        res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(`<!doctype html><meta charset="utf-8"><script>localStorage.removeItem('ecafe.manualLogoutAt');localStorage.removeItem('ecafe.browserLogout');localStorage.removeItem('ecafe.browserSession');localStorage.setItem('ecafe.activeProfile.42',${JSON.stringify(mode === 'manager' ? '1:3' : '')});localStorage.setItem('ecafe.language','az');location.replace(${JSON.stringify(target)})</script>`); return
      }
    }
    if (url.pathname === '/hubs/user-events/negotiate') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ negotiateVersion: 1, connectionId: 'feedback-preview', connectionToken: 'feedback-preview', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] })); return }
    if (url.pathname.startsWith('/api/')) {
      let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 16 * 1024 * 1024) throw Error('Fixture transport bound') }
      const result = await sessions.get(key).respond({ url: url.href, method: req.method, headers: req.headers, body })
      if (result?.abort) { req.socket.destroy(); return }
      if (!result) { res.writeHead(404); res.end(); return }
      res.writeHead(result.status, result.contentType ? { 'Content-Type': result.contentType } : {}); res.end(result.body); return
    }
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || req.method !== 'GET') { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
})
const { Server } = createRequire(import.meta.url)('ws')
const socketServer = new Server({ server, path: '/hubs/user-events' })
socketServer.on('connection', socket => { socket.on('message', message => { if (String(message).includes('"protocol"')) socket.send('{}\x1e') }) })
const ping = setInterval(() => { for (const socket of socketServer.clients) if (socket.readyState === 1) socket.send('{"type":6}\x1e') }, 5000)
server.on('close', () => { clearInterval(ping); socketServer.close() })
server.listen(port, '127.0.0.1', () => console.log(`MOCK ONLY http://127.0.0.1:${port}/__preview/customer ; /__preview/manager ; /__preview/support ; /__preview/oversight`))
