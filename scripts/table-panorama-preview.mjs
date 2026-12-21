import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'

if (!process.argv.includes('--mock')) throw Error('Explicit --mock is required; this server never forwards requests')
const port = Number(process.env.PORT || 5316), dist = path.resolve('dist'), sessions = new Map()
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and choose a valid local port')
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { res.writeHead(403); res.end(); return }
    const url = new URL(req.url, `http://127.0.0.1:${port}`), mode = url.pathname.match(/^\/__preview\/(customer|admin|manager|guest)$/)?.[1]
    let key = req.headers.cookie?.match(/(?:^|;\s*)ecafePanoramaQA=([a-f0-9-]+)/)?.[1]
    if (mode || !sessions.has(key)) {
      key = randomUUID(); const role = mode === 'admin' ? 1 : mode === 'manager' ? 3 : mode === 'guest' ? 0 : 5
      sessions.set(key, panoramaFixture(role, 'az')); if (sessions.size > 30) sessions.delete(sessions.keys().next().value)
      res.setHeader('Set-Cookie', `ecafePanoramaQA=${key}; HttpOnly; SameSite=Strict; Path=/`)
      if (mode) {
        const target = [1, 3].includes(role) ? '/admin/tables?restaurantId=1' : '/restaurants/1'
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><meta charset="utf-8"><script>for(const k of Object.keys(localStorage))if(k.startsWith('ecafe.'))localStorage.removeItem(k);localStorage.setItem('ecafe.activeProfile.42',${JSON.stringify(role === 3 ? '1:3' : '')});localStorage.setItem('ecafe.language','az');location.replace(${JSON.stringify(target)})</script>`); return
      }
    }
    if (url.pathname === '/hubs/user-events/negotiate') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ negotiateVersion: 1, connectionId: 'panorama', connectionToken: 'panorama', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] })); return }
    if (url.pathname.startsWith('/api/') || url.pathname === '/fixture-ordinary.jpg') {
      const chunks = []; let size = 0; for await (const chunk of req) { chunks.push(chunk); size += chunk.length; if (size > 16 * 1024 * 1024) throw Error('Fixture transport bound') }
      const result = await sessions.get(key).respond({ url: url.href, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() })
      if (result?.abort) { req.socket.destroy(); return }
      if (!result) { res.writeHead(404); res.end(); return }
      res.writeHead(result.status, result.contentType ? { 'Content-Type': result.contentType } : {}); res.end(result.body); return
    }
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile() || req.method !== 'GET') { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
})
const { Server } = createRequire(import.meta.url)('ws'), sockets = new Server({ server, path: '/hubs/user-events' })
sockets.on('connection', socket => socket.on('message', message => { if (String(message).includes('"protocol"')) socket.send('{}\x1e') }))
const timer = setInterval(() => { for (const socket of sockets.clients) if (socket.readyState === 1) socket.send('{"type":6}\x1e') }, 5000)
server.on('close', () => { clearInterval(timer); sockets.close() })
server.listen(port, '127.0.0.1', () => console.log(`MOCK ONLY: http://127.0.0.1:${port}/__preview/customer ; /__preview/admin ; /__preview/manager ; /__preview/guest`))
