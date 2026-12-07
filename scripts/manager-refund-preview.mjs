import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { contextData, operation, quote, workspaceDetail } from './manager-refund-fixtures.mjs'

if (!process.argv.includes('--mock')) throw new Error('Local synthetic preview requires --mock; no upstream API is supported.')
const port = Number(process.env.PORT || 5252), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Build the app and choose a valid local port.')
const profile = { userId: '42', name: 'Demo', surname: 'Manager', roleId: 3, restaurantId: 1, isActive: true, profiles: [{ restaurantId: 1, restaurantName: 'Local refund preview', roleId: 3, roleName: 'Manager', isActive: true }], permissions: ['ViewReports', 'ManagePayments'] }
const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile, roleId: '3', restaurantRoles: ['1:3'], sessionId: 'synthetic-local-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
let current = null, language = 'az'
function previewQuote(body) {
  const payment = contextData().payments[0]
  if (body?.sourcePaymentId !== 51 || !Array.isArray(body.items) || !body.items.length || new Set(body.items.map(i => i.orderItemId)).size !== body.items.length) throw new Error('Invalid synthetic selection')
  const items = body.items.map(i => { const line = payment.lines.find(l => l.orderItemId === i.orderItemId); if (!line || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > line.paidQuantity) throw new Error('Invalid synthetic quantity'); return { orderItemId: i.orderItemId, name: line.name, quantity: i.quantity, amount: line.paidUnitAmount * i.quantity } })
  return { ...quote(), items, amount: items.reduce((sum, i) => sum + i.amount, 0) }
}
function previewOperation(status, body) {
  const priced = previewQuote(body), completed = status === 'succeeded' ? priced.amount : 0, reserved = ['pending', 'unknown'].includes(status) ? priced.amount : 0
  return { ...operation(status, body), ...priced, summary: { originalAmount: 40, completedRefundAmount: completed, reservedRefundAmount: reserved, netAmount: 40 - completed, availableAmount: 40 - completed - reserved } }
}
function previewContext() {
  const c = contextData(current)
  if (current) { Object.assign(c.payments[0], current.summary); for (const line of c.payments[0].lines) { const quantity = current.items.find(i => i.orderItemId === line.orderItemId)?.quantity || 0; line.refundedQuantity = current.status === 'succeeded' ? quantity : 0; line.reservedQuantity = ['pending', 'unknown'].includes(current.status) ? quantity : 0; line.refundableQuantity = line.paidQuantity - line.refundedQuantity - line.reservedQuantity } }
  return c
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code: 'OrderRefundNotFound', message: 'Local mock only' } : { data })) }
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) { json(null, 413); return } }
    const body = raw ? JSON.parse(raw) : null
    if (p.startsWith('/api/')) {
      if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: token() })
      if (p.includes('/user/logout')) { res.writeHead(204); res.end(); return }
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/preference')) { language = body?.language || language; return json({ language }) }
      if (p.includes('/localization/dictionaries/')) return json({ language: p.split('/').at(-1), version: 'mock', fallbackLanguage: 'az', messages: {} })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 3, restaurantId: 1, items: [], hasMore: false })
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p.endsWith('/notifications/paged')) return json({ items: [], pageIndex: 1, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
      if (p.endsWith('/orders/workspace/restaurants')) return json({ items: [{ id: 1, name: 'Local refund preview', branchName: 'Synthetic data', timeZone: 'Asia/Baku' }], pageIndex: 1, totalCount: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false })
      if (p.endsWith('/orders/workspace/1048')) return json(workspaceDetail())
      const base = '/api/v1/restaurants/1/orders/1048/refunds'
      if (p === base && req.method === 'GET') return json(previewContext())
      if (p === base + '/quote' && req.method === 'POST') return json(previewQuote(body))
      if (p === base && req.method === 'POST') { if (current && current.requestId !== body?.requestId) return json(null, 409); if (!current) current = previewOperation('pending', body); return json(current) }
      if (p === base + '/90/simulate' && req.method === 'POST' && current && ['pending', 'unknown', 'succeeded', 'failed'].includes(body?.status)) { current = previewOperation(body.status, current); return json(current) }
      if (current && (p === base + '/90' || p === base + '/90/refresh' || p === base + '/by-request/' + current.requestId)) return json(current)
      return json(null, 404)
    }
    if (p.startsWith('/hubs')) return json(null, 404)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
})
server.listen(port, '127.0.0.1', () => console.log(`Synthetic refund preview only: http://127.0.0.1:${port}/admin/orders/1048/refund?restaurantId=1`))
