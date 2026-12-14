import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

if (!process.argv.includes('--mock')) throw Error('Use --mock. No upstream API is available.')
const port = Number(process.env.PORT || 5263), dist = path.resolve('dist')
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Build first and select a valid local port.')
const profile = { userId: '42', name: 'Demo', surname: 'Customer', roleId: 5, restaurantId: null, isActive: true, profiles: [], permissions: ['ViewRestaurantInfo'] }
const token = () => 'header.' + Buffer.from(JSON.stringify({ ...profile, roleId: '5', sessionId: 'synthetic-arrival-preview', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
const now = () => new Date().toISOString()
const line = (itemId, name, quantity, initialUnitPrice, currentUnitPrice, availability = 'available') => ({ itemId, name, currentName: name, quantity, note: itemId === 1 ? 'Az sekerli' : null, initialUnitPrice, currentUnitPrice, availability, excludedByCustomer: false, included: availability === 'available', lineAmount: availability === 'available' ? quantity * currentUnitPrice : null })
const catalog = [line(1, 'Latte', 2, 6, 7), line(2, 'Sandwich', 1, 11, 10), line(3, 'San Sebastian', 1, 9, 9, 'unavailable'), line(4, 'Americano', 1, 5, 5)]
function totals(offer) { offer.total = offer.items.reduce((n, l) => n + (l.lineAmount ?? 0), 0); offer.initialIncludedTotal = offer.items.reduce((n, l) => n + (l.included ? l.quantity * l.initialUnitPrice : 0), 0); offer.priceDifference = offer.total - offer.initialIncludedTotal; return offer }
let offer = totals({ id: 11, revision: 1, selectionRevision: 3, createdAt: now(), termsCurrent: true, items: structuredClone(catalog) }), consent = null, language = 'az'
const receipts = new Map(), history = [], selection = { reservationId: 208, restaurantId: 1, revision: 3, active: true, mode: 'readOnly', readOnlyReasonCode: null, storageSupported: true, canCreateSelection: false, canConvertToOrder: false, maxNoteLength: 500, items: catalog.map(l => ({ itemId: l.itemId, name: l.name, initialUnitPrice: l.initialUnitPrice, quantity: l.quantity, note: l.note, excluded: false, lineAmount: l.quantity * l.initialUnitPrice })), calculableTotal: 37, updatedAt: now() }
const current = () => { const consentCurrent = Boolean(consent && consent.offerId === offer.id && consent.offerRevision === offer.revision); return { reservationId: 208, restaurantId: 1, selectionRevision: 3, arrivalConfirmed: true, available: true, canRequestQuote: true, canConsent: !consentCurrent && offer.items.some(l => l.included), canConvertToOrder: false, unavailableReasonCode: offer.items.some(l => l.included) ? null : 'ProductOfferEmpty', offer, consent, consentCurrent } }
const uuid = value => typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
const page = (items, index = 1) => ({ items, pageIndex: index, totalCount: items.length, totalPages: items.length ? 1 : 0, hasNextPage: false, hasPreviousPage: false })
const keysOnly = (body, keys) => body && Object.keys(body).length === keys.length && Object.keys(body).every(k => keys.includes(k))
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'")
  const json = (data, status = 200, code = 'ProductOfferRequestInvalid') => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status >= 400 ? { code, message: 'Synthetic preview only' } : { data })) }
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`), p = url.pathname, get = req.method === 'GET'
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) return json(null, 413) }
    const body = raw ? JSON.parse(raw) : null
    if (p.startsWith('/api/')) {
      if (p.endsWith('/user/refresh') || p.endsWith('/user/login')) return json({ accessToken: token() })
      if (p.includes('/user/logout')) { res.writeHead(204); res.end(); return }
      if (p.includes('/localization/preference')) { language = ['az', 'en', 'ru'].includes(body?.language) ? body.language : language; return json({ language }) }
      if (!get && !['/api/v1/reservations/208/arrival-offer/quotes', '/api/v1/reservations/208/arrival-offer/consents'].includes(p)) return json(null, 405)
      if (p.endsWith('/profile')) return json(profile)
      if (p.includes('/localization/dictionaries/')) return json({ language, version: 'mock', fallbackLanguage: 'az', messages: {} })
      if (p.endsWith('/announcements/pending')) return json({ roleId: 5, restaurantId: null, items: [], hasMore: false })
      if (p.endsWith('/notifications/paged')) return json(page([]))
      if (p.endsWith('/unread-count')) return json({ count: 0 })
      if (p.endsWith('/late-arrival')) return json({ canRequest: false, arrivalChoices: [], offer: null, timeZone: 'Asia/Baku' })
      if (p === '/api/v1/public/reservations/208') return json({ id: 208, restaurantId: 1, tableId: 1, tableSessionId: 55, tableName: 'Masa-1', restaurantName: 'Local arrival preview', reservedAt: now(), arrivedAt: now(), seatedAt: now(), statusId: 1004, status: 'Confirmed', peopleCount: 2, depositAmount: 10, timeZone: 'Asia/Baku' })
      if (p === '/api/v1/reservations/208/preselection') return json(selection)
      if (p === '/api/v1/reservations/208/order-conversion') return json({ reservationId: 208, restaurantId: 1, tableSessionId: 55, canConvert: false, unavailableReasonCode: current().consentCurrent ? null : 'ConversionUnavailable', candidateConsent: current().consentCurrent ? consent : null, conversion: null, canSendToKitchen: false })
      if (p === '/api/v1/reservations/208/preselection/history') return json(page([{ revision: 3, requestId: '42f570e0-2fae-4cc2-8a13-975dc3851e17', changedAt: selection.updatedAt, items: selection.items.map(({ itemId, name, initialUnitPrice, quantity, note }) => ({ itemId, name, initialUnitPrice, quantity, note })) }]))
      const base = '/api/v1/reservations/208/arrival-offer'
      if (p === base) return json(current())
      if (p === base + '/consents/history') return json(page(history.map(c => ({ consent: c, isCurrent: c.id === consent?.id && current().consentCurrent }))))
      if (p.startsWith(base + '/quotes/requests/') || p.startsWith(base + '/consents/requests/')) {
        const record = receipts.get(p.split('/').at(-1)), kind = p.includes('/quotes/') ? 'quote' : 'consent'
        return record?.kind === kind ? json({ ...record.result, context: current() }) : json(null, 404, 'ProductOfferRequestNotFound')
      }
      if (p === base + '/quotes' || p === base + '/consents') {
        if (get) return json(null, 405)
        const kind = p.endsWith('/quotes') ? 'quote' : 'consent', expectedKeys = kind === 'quote' ? ['requestId', 'expectedSelectionRevision', 'expectedOfferRevision', 'excludedItemIds'] : ['requestId', 'offerId', 'expectedOfferRevision', 'accepted']
        if (!keysOnly(body, expectedKeys) || !uuid(body.requestId)) return json(null, 400)
        const canonical = JSON.stringify(body), prior = receipts.get(body.requestId)
        if (prior) return prior.kind === kind && prior.canonical === canonical ? json({ ...prior.result, context: current() }) : json(null, 409, 'ProductOfferRequestConflict')
        if (body.expectedOfferRevision !== offer.revision) return json(null, 409, 'ProductOfferChanged')
        let result
        if (kind === 'quote') {
          if (body.expectedSelectionRevision !== 3 || !Array.isArray(body.excludedItemIds) || new Set(body.excludedItemIds).size !== body.excludedItemIds.length || body.excludedItemIds.some(id => !catalog.some(l => l.itemId === id)) || offer.items.some(l => l.excludedByCustomer && !body.excludedItemIds.includes(l.itemId))) return json(null, 400)
          const items = catalog.map(l => { const excluded = body.excludedItemIds.includes(l.itemId), included = !excluded && l.availability === 'available'; return { ...l, excludedByCustomer: excluded, included, lineAmount: included ? l.quantity * l.currentUnitPrice : null } })
          offer = totals({ id: offer.id + 1, revision: offer.revision + 1, selectionRevision: 3, createdAt: now(), termsCurrent: true, items })
          result = { requestId: body.requestId, appliedOfferId: offer.id, appliedOfferRevision: offer.revision, context: current() }
        } else {
          if (body.accepted !== true || body.offerId !== offer.id) return json(null, 400)
          if (current().consentCurrent) return json(null, 409, 'ProductOfferAlreadyConsented')
          if (!offer.items.some(l => l.included)) return json(null, 409, 'ProductOfferEmpty')
          consent = { id: history.length + 1, requestId: body.requestId, offerId: offer.id, offerRevision: offer.revision, selectionRevision: 3, acceptedAt: now(), actorUserId: 42, total: offer.total, items: offer.items.filter(l => l.included).map(l => ({ itemId: l.itemId, name: l.currentName, quantity: l.quantity, note: l.note, unitPrice: l.currentUnitPrice, lineAmount: l.lineAmount })) }
          history.unshift(structuredClone(consent)); result = { requestId: body.requestId, consent, context: current() }
        }
        receipts.set(body.requestId, { kind, canonical, result }); return json(result)
      }
      return json(null)
    }
    if (p.startsWith('/hubs')) return json(null, 404)
    if (!get) return json(null, 405)
    const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json(null, 404)
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  } catch { if (!res.headersSent) json(null, 400); else res.end() }
}).listen(port, '127.0.0.1', () => console.log(`Synthetic arrival preview: http://127.0.0.1:${port}/confirmation?reservationId=208`))
