import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { catalogGroups, catalogFixturePage } from './catalog-filters-fixtures.mjs'

if (!process.argv.includes('--mock')) throw Error('Local synthetic preview requires --mock; no upstream is supported.')
const port = Number(process.env.PORT || 5283), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and choose a local port.')
http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname
  res.setHeader('Cache-Control', 'no-store')
  const json = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ data })) }
  if (p === '/api/v1/public/restaurants/groups') return json(catalogGroups)
  if (p === '/api/v1/public/restaurants') return json(catalogFixturePage(url.searchParams))
  if (p.endsWith('/user/refresh') || p.endsWith('/profile')) return json(null, 401)
  if (p.includes('/localization/dictionaries/')) return json({ language: 'az', version: 'mock', messages: {} })
  if (p.includes('/localization/preference')) return json({ language: 'az' })
  if (p.startsWith('/api/') || p.startsWith('/hubs')) return json(null, 404)
  let file
  if (/^\/__catalog_photos__\/table-(07|08|11)\.jpg$/.test(p)) file = path.join(process.env.CATALOG_PREVIEW_PHOTOS_DIR || path.resolve('scripts/fixtures/catalog-rating'), path.basename(p))
  else file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
  if (!p.startsWith('/__catalog_photos__/') && !file.startsWith(dist + path.sep)) return json(null, 404)
  if (!file || !fs.existsSync(file)) file = path.join(dist, 'ecafe-icon.png')
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(port, '127.0.0.1', () => console.log(`MOCK ONLY: http://127.0.0.1:${port}/`))
