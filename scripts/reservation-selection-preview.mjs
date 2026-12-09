import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

if (!process.argv.includes('--mock')) throw Error('Use --mock. This preview has no upstream API.')
const port = Number(process.env.PORT || 5262), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and select a valid local port.')
const profile = { userId: '42', name: 'Demo', surname: 'Customer', roleId: 5, restaurantId: null, isActive: true, profiles: [], permissions: ['ViewRestaurantInfo'] }
const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile, roleId: '5', sessionId: 'synthetic-selection-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
const selection = { reservationId: 208, restaurantId: 1, revision: 3, active: true, mode: 'reduceOnly', readOnlyReasonCode: null, storageSupported: true, canCreateSelection: false, canConvertToOrder: false, maxNoteLength: 500, items: [{ itemId: 1, name: 'Latte', initialUnitPrice: 7.5, quantity: 3, note: 'Az şəkərli', excluded: false, lineAmount: 22.5 }, { itemId: 2, name: 'San Sebastian', initialUnitPrice: 9, quantity: 1, note: 'Bir qaşıq əlavə edin', excluded: true, lineAmount: null }], calculableTotal: 22.5, updatedAt: new Date().toISOString() }
const history = [{ revision: 3, requestId: '42f570e0-2fae-4cc2-8a13-975dc3851e17', changedAt: selection.updatedAt, items: selection.items.map(({ itemId, name, initialUnitPrice, quantity, note }) => ({ itemId, name, initialUnitPrice, quantity, note })) }]
const receipts = new Map()
let language = 'az'
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200, code = 'InvalidRequest') => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Synthetic preview only' } : { data })) }
  try {
    const p = new URL(req.url, `http://127.0.0.1:${port}`).pathname
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) return json(null, 413) }
    const body = raw ? JSON.parse(raw) : null
    if (p.startsWith('/api/')) {
      if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: token() })
      if (p.includes('/user/logout')) { res.writeHead(204); res.end(); return }
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/preference')) { language = body?.language || language; return json({ language }) }
      if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', fallbackLanguage: 'az', messages: {} })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 5, restaurantId: null, items: [], hasMore: false })
      if (p.endsWith('/notifications/paged')) return json({ items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasNextPage: false, hasPreviousPage: false })
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p.endsWith('/late-arrival')) return json({ canRequest: false, arrivalChoices: [], offer: null, timeZone: 'Asia/Baku' })
      if (p === '/api/v1/public/reservations/208') return json({ id: 208, restaurantId: 1, tableId: 1, restaurantName: 'Local selection preview', tableName: 'Masa-1', reservedAt: '2026-12-10T14:00:00Z', noShowDeadlineAt: '2026-12-10T14:15:00Z', timeZone: 'Asia/Baku', peopleCount: 2, status: 'Confirmed', statusId: 1004, depositAmount: 10 })
      if (p === '/api/v1/reservations/208/preselection/history') return json({ items: history, pageIndex: 1, totalPages: 1, totalCount: history.length, hasNextPage: false, hasPreviousPage: false })
      if (p.startsWith('/api/v1/reservations/208/preselection/requests/')) { const record = receipts.get(p.split('/').at(-1)); return record ? json({ ...record.reply, selection }) : json(null, 404, 'PreselectionRequestNotFound') }
      if (p === '/api/v1/reservations/208/preselection') {
        if (req.method === 'GET') return json(selection)
        if (req.method !== 'PUT' || !body || !Array.isArray(body.items) || !/^[\da-f-]{36}$/i.test(body.requestId) || Object.keys(body).some(k => !['requestId', 'expectedRevision', 'items'].includes(k))) return json(null, 400)
        const canonical = JSON.stringify(body), prior = receipts.get(body.requestId)
        if (prior) return prior.canonical === canonical ? json({ ...prior.reply, selection }) : json(null, 409, 'PreselectionRequestConflict')
        if (body.expectedRevision !== selection.revision) return json(null, 409, 'PreselectionRevisionConflict')
        if (new Set(body.items.map(i => i.itemId)).size !== body.items.length || body.items.some(i => {
          const saved = selection.items.find(l => l.itemId === i.itemId)
          return !saved || !Number.isSafeInteger(i.quantity) || i.quantity <= 0 || i.quantity > saved.quantity || i.note !== saved.note || saved.excluded && i.quantity !== saved.quantity
        })) return json(null, 409, 'PreselectionDisabled')
        selection.items = body.items.map(i => { const saved = selection.items.find(l => l.itemId === i.itemId); return { ...saved, quantity: i.quantity, lineAmount: saved.excluded ? null : saved.initialUnitPrice * i.quantity } })
        selection.revision++; selection.updatedAt = new Date().toISOString(); selection.calculableTotal = selection.items.reduce((n, i) => n + (i.lineAmount ?? 0), 0)
        history.unshift({ revision: selection.revision, requestId: body.requestId, changedAt: selection.updatedAt, items: selection.items.map(({ itemId, name, initialUnitPrice, quantity, note }) => ({ itemId, name, initialUnitPrice, quantity, note })) })
        const reply = { requestId: body.requestId, appliedRevision: selection.revision, selection: structuredClone(selection) }; receipts.set(body.requestId, { canonical, reply }); return json(reply)
      }
      if (p.endsWith('/history')) return json({ items: [] })
      return json(null)
    }
    if (p.startsWith('/hubs')) return json(null, 404)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`Synthetic selection preview: http://127.0.0.1:${port}/confirmation?reservationId=208`))
