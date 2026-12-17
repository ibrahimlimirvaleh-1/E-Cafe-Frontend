import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

if (!process.argv.includes('--mock')) throw Error('Only a local mock preview is supported; no upstream API exists.')
const port = Number(process.env.PORT || 5288), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and select a valid port.')
http.createServer((req, res) => {
  const p = new URL(req.url, `http://127.0.0.1:${port}`).pathname
  res.setHeader('Cache-Control', 'no-store')
  if (p === '/api/v1/user/refresh') {
    res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: 'Unavailable' })); return
  }
  if (p.startsWith('/api/') || p.startsWith('/hubs') || req.method !== 'GET') { res.writeHead(404); res.end(); return }
  const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(port, '127.0.0.1', () => console.log(`MOCK ONLY, transient restore error: http://127.0.0.1:${port}/login`))
