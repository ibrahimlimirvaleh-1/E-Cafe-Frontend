import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
if (!process.argv.includes('--mock')) throw Error('Use --mock. This preview has no upstream API.')
const port = Number(process.env.PORT || 5264), dist = path.resolve('dist'), stockReady = process.argv.includes('--stock-ready')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and select a valid local port.')
const timestamp = () => new Date().toISOString(), profile = { userId: '42', name: 'Demo', surname: 'Waiter', roleId: 4, restaurantId: 1, isActive: true, profiles: [{ restaurantId: 1, restaurantName: 'Local C preview', roleId: 4, isActive: true }], permissions: ['ViewRestaurantInfo', 'ManageOrders', 'ViewAssignedReservations'] }
const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile, roleId: '4', restaurantRoles: ['1:4'], sessionId: 'synthetic-conversion-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
const accepted = { id: 21, requestId: '77f570e0-2fae-4cc2-8a13-975dc3851e17', offerId: 11, offerRevision: 2, selectionRevision: 3, acceptedAt: timestamp(), actorUserId: 84, total: 29, items: [{ itemId: 1, name: 'Latte', quantity: 2, note: 'Az sekerli', unitPrice: 7, lineAmount: 14 }, { itemId: 2, name: 'Toyuqlu sendvic', quantity: 1, note: 'Sogansiz', unitPrice: 10, lineAmount: 10 }, { itemId: 4, name: 'Americano', quantity: 1, note: null, unitPrice: 5, lineAmount: 5 }] }
const session = { id: 55, restaurantId: 1, tableId: 7, tableNo: 7, tableName: 'Masa-7', reservationId: 208, waiterUserId: 42, customerName: 'Demo customer', peopleCount: 2, statusId: 7001, openedAt: timestamp(), closedAt: null, timeZone: 'Asia/Baku' }
const page = items => ({ items, pageIndex: 1, totalPages: items.length ? 1 : 0, totalCount: items.length, hasPreviousPage: false, hasNextPage: false })
let binding = null, canonical = null, language = 'az'
const current = () => ({ restaurantId: 1, reservationId: 208, tableSessionId: 55, canConvert: !binding, unavailableReasonCode: binding ? 'ConversionAlreadyExists' : null, candidateConsent: binding ? null : accepted, conversion: binding, canSendToKitchen: Boolean(binding && !binding.order.sentToKitchenAt) })
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200, code = 'ConversionRequestInvalid', details = []) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Synthetic local preview only', details } : { data })) }
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname, get = req.method === 'GET'
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) return json(null, 413) }
    const body = raw ? JSON.parse(raw) : null, base = '/api/v1/restaurants/1/service/reservations/208/order-conversion', send = '/api/v1/restaurants/1/table-sessions/55/orders/1048/send-to-kitchen'
    if (p.startsWith('/api/')) {
      if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: token() })
      if (p.includes('/user/logout')) { res.writeHead(204); res.end(); return }
      if (p.includes('/localization/preference')) { language = ['az', 'en', 'ru'].includes(body?.language) ? body.language : language; return json({ language }) }
      if (!get && ![base, send].includes(p)) return json(null, 405)
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', fallbackLanguage: 'az', messages: {} })
      if (p.endsWith('/notifications/paged')) return json(page([]))
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 4, restaurantId: 1, items: [], hasMore: false })
      if (p === '/api/v1/restaurants/1/table-sessions/mine/55') return json(session)
      if (p === '/api/v1/restaurants/1/table-sessions/55/orders') return json(page(binding ? [binding.order] : []))
      if (p === '/api/v1/restaurants/1/table-sessions/55/orders/1048') return binding ? json(binding.order) : json(null, 404)
      if (p.startsWith(base + '/requests/')) return binding?.requestId === p.split('/').at(-1) ? json({ requestId: binding.requestId, isReplay: true, context: current() }) : json(null, 404, 'ConversionRequestNotFound')
      if (p === base) {
        if (get) return json(current())
        const keys = ['requestId', 'expectedTableSessionId', 'expectedSelectionRevision', 'offerId', 'expectedOfferRevision', 'consentId']
        if (!body || Object.keys(body).length !== keys.length || Object.keys(body).some(k => !keys.includes(k)) || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(body.requestId) || keys.slice(1).some(k => !Number.isSafeInteger(body[k]) || body[k] <= 0)) return json(null, 400)
        if (binding?.requestId === body.requestId && canonical !== JSON.stringify(body)) return json(null, 409, 'ConversionRequestConflict')
        const isReplay = Boolean(binding)
        if (!binding) {
          if (body.expectedTableSessionId !== 55 || body.expectedSelectionRevision !== accepted.selectionRevision || body.offerId !== accepted.offerId || body.expectedOfferRevision !== accepted.offerRevision || body.consentId !== accepted.id) return json(null, 409, 'ConversionConsentChanged')
          const order = { id: 1048, restaurantId: 1, tableId: 7, tableSessionId: 55, reservationId: 208, waiterUserId: 42, sourceId: 2, statusId: 2001, openedAt: timestamp(), sentToKitchenAt: null, cancelledAt: null, subtotal: accepted.total, items: accepted.items.map((l, i) => ({ id: i + 101, ...l, cancelledQuantity: 0, lineTotal: l.lineAmount })), canCancel: false, canMarkServed: false, canRequestCancellation: false, canForwardCancellationRequest: false, cancellationRequest: null, cancellationReason: null, servedAt: null, note: null }
          binding = { id: 31, reservationId: 208, requestId: body.requestId, createdAt: timestamp(), actorUserId: 42, tableSessionId: 55, accepted: structuredClone(accepted), order }; canonical = JSON.stringify(body)
        }
        return json({ requestId: body.requestId, isReplay, context: current() })
      }
      if (p === send) {
        if (get || !binding || body !== null) return json(null, 400)
        if (!stockReady) return json(null, 409, 'KitchenOrderStockInsufficient', [{ field: 'Ingredient', message: 'Milk' }, { field: 'Required', message: '400' }, { field: 'Available', message: '100' }, { field: 'Unit', message: 'ml' }])
        binding.order.sentToKitchenAt ||= timestamp(); return json(binding.order)
      }
      if (p.includes('/arrival-offer') || p.endsWith('/preselection')) return json(null, 404)
      if (p.endsWith('/history')) return json({ items: [] })
      return json(null)
    }
    if (p.startsWith('/hubs')) return json(null, 404)
    if (!get) return json(null, 405)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`Synthetic C preview: http://127.0.0.1:${port}/waiter/restaurants/1/sessions/55/orders (stock-ready=${stockReady})`))
