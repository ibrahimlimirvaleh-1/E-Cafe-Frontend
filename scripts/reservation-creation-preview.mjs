import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
if (!process.argv.includes('--mock')) throw Error('This preview requires --mock and has no upstream API.')
const port = Number(process.env.PORT || 5265), dist = path.resolve('dist'), now = () => new Date().toISOString()
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and choose a local port.')
const profile = { userId: '42', name: 'Demo', surname: 'Customer', roleId: 5, restaurantId: null, isActive: true, profiles: [], permissions: [] }
const token = () => 'test.' + Buffer.from(JSON.stringify({ ...profile, sessionId: 'synthetic-d-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.test'
const products = [{ id: 1, name: 'Latte', basePrice: 6, description: '', fileUrl: null }, { id: 2, name: 'Sandviç', basePrice: 9, description: '', fileUrl: null }]
const reservations = new Map(), requests = new Map(), writes = new Map()
let language = 'az'
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200, code = 'NotFound') => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Synthetic local preview only' } : { data })) }
  try {
    const u = new URL(req.url, `http://127.0.0.1:${port}`), p = u.pathname
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 50000) return json(null, 413) }
    const body = raw ? JSON.parse(raw) : null
    if (p.startsWith('/api/')) {
      if (/\/user\/(refresh|login)$/.test(p)) return json({ accessToken: token() })
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/preference')) { language = ['az', 'en', 'ru'].includes(body?.language) ? body.language : language; return json({ language }) }
      if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', messages: {} })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 5, restaurantId: null, items: [], hasMore: false })
      if (p.endsWith('/notifications/paged')) return json({ items: [], totalCount: 0, totalPages: 0, pageIndex: 1, hasNextPage: false, hasPreviousPage: false })
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p.endsWith('/reservation-preselection')) return json({ restaurantId: 1, enabled: true, ready: true, canCreateSelection: true, existingSelectionSupported: true, unavailableReasonCode: null })
      if (p.endsWith('/restaurants/1/menu')) return json([{ id: 1, name: 'Menyu', items: products }])
      if (p.endsWith('/tables/availability')) return json({ reservedAt: u.searchParams.get('reservedAt'), restaurantTimeZone: 'Asia/Baku', isRestaurantOpen: true, isReservationArrivalAllowed: true, hasAvailableTable: true, depositAmount: 0, tables: [{ id: 7, name: 'Masa 7', capacity: 4, isAvailable: true, mustVacateAt: null }] })
      if (p === '/api/v1/restaurants/1/reservations' && req.method === 'POST') {
        if (!body?.preselectionItems?.length || !/^[a-f\d-]{36}$/i.test(body.preselectionRequestId)) return json(null, 400, 'PreselectionRequestInvalid')
        const signature = JSON.stringify(body), previous = requests.get(body.preselectionRequestId)
        if (previous) return previous.signature === signature ? json(reservations.get(previous.id).reservation) : json(null, 409, 'PreselectionRequestConflict')
        const id = 208 + reservations.size
        const items = body.preselectionItems.map(l => { const product = products.find(p => p.id === l.itemId); if (!product || !Number.isSafeInteger(l.quantity) || l.quantity <= 0 || (l.note?.length || 0) > 500) throw Error('Invalid draft'); return { itemId: product.id, name: product.name, initialUnitPrice: product.basePrice, quantity: l.quantity, note: l.note, excluded: false, lineAmount: product.basePrice * l.quantity } })
        const reservation = { id, restaurantId: 1, tableId: 7, tableName: 'Masa 7', restaurantName: 'Local D preview', reservedAt: body.reservedAt, peopleCount: body.peopleCount, noShowDeadlineAt: body.reservedAt, statusId: 1004, status: 'Confirmed', depositAmount: 0, timeZone: 'Asia/Baku', preselectionRequestId: body.preselectionRequestId, preselectionRevision: 1 }
        const selection = { reservationId: id, restaurantId: 1, revision: 1, active: true, mode: 'edit', storageSupported: true, canCreateSelection: true, canConvertToOrder: false, maxNoteLength: 500, readOnlyReasonCode: null, updatedAt: now(), calculableTotal: items.reduce((n, l) => n + l.lineAmount, 0), items }
        reservations.set(id, { reservation, selection }); requests.set(body.preselectionRequestId, { id, signature }); return json(reservation)
      }
      if (p.includes('/preselection-requests/')) { const entry = requests.get(p.split('/').at(-1)); return entry ? json({ reservationId: entry.id, restaurantId: 1, revision: reservations.get(entry.id).selection.revision, requestId: p.split('/').at(-1) }) : json(null, 404, 'PreselectionRequestNotFound') }
      const match = p.match(/\/reservations\/(\d+)(.*)$/), saved = match && reservations.get(Number(match[1]))
      if (saved) {
        if (!match[2]) return json(saved.reservation)
        if (match[2] === '/preselection') {
          if (req.method === 'GET') return json(saved.selection)
          if (req.method === 'PUT') {
            if (writes.has(body.requestId)) return json(writes.get(body.requestId))
            if (body.expectedRevision !== saved.selection.revision) return json(null, 409, 'PreselectionRevisionConflict')
            const items = body.items.map(l => { const old = saved.selection.items.find(p => p.itemId === l.itemId), product = products.find(p => p.id === l.itemId); if (!product || !Number.isSafeInteger(l.quantity) || l.quantity <= 0) throw Error('Invalid selection'); const price = old?.initialUnitPrice ?? product.basePrice; return { itemId: l.itemId, name: old?.name || product.name, quantity: l.quantity, note: l.note, initialUnitPrice: price, excluded: false, lineAmount: price * l.quantity } })
            Object.assign(saved.selection, { items, calculableTotal: items.reduce((n, l) => n + l.lineAmount, 0), revision: saved.selection.revision + 1, updatedAt: now() })
            const receipt = { requestId: body.requestId, appliedRevision: saved.selection.revision, selection: structuredClone(saved.selection) }; writes.set(body.requestId, receipt); return json(receipt)
          }
        }
        if (match[2].startsWith('/preselection/requests/')) return writes.has(p.split('/').at(-1)) ? json(writes.get(p.split('/').at(-1))) : json(null, 404)
        if (match[2].includes('/arrival-offer') || match[2].includes('/order-conversion') || match[2] === '/late-arrival') return json(null, 404)
        if (match[2].endsWith('/history')) return json({ items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
      }
      return json(null, 404)
    }
    if (p.startsWith('/hubs') || req.method !== 'GET') return json(null, 404)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`Mock-only D preview: http://127.0.0.1:${port}/restaurants/1/menu?tableId=7&peopleCount=2&reservedAt=${encodeURIComponent(new Date(Date.now() + 3600000).toISOString())}`))
