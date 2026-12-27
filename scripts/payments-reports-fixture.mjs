import { feedbackFixture, fixtureTime } from './feedback-fixture.mjs'

// This module is test-only. Physical payment outcomes are explicit fixture events.
export function paymentFixture(role = 4, language = 'en') {
  const shell = feedbackFixture(role, language)
  const state = { role, requests: [], total: 10000, paid: 0, deposit: 0, open: true, fingerprint: 'a'.repeat(64), payments: [], receipts: new Map(), drop: null, denied: false, failContext: false, failLegacy: false, invalidContext: false, conflict: false, closed: 0, onlineEnabled: false, onlineIsTest: false, onlineCanPay: false, onlinePayment: null }
  const money = value => (value / 100).toFixed(2)
  const minor = value => { const [whole, fraction = ''] = value.split('.'); return Number(whole) * 100 + Number(fraction.padEnd(2, '0')) }
  const json = (data, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
  const problem = (code, status) => ({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic payment failure' }) })
  const remaining = () => state.total - state.deposit - state.paid
  let legacyPaymentChecked = false
  const pendingProviderBlocksSettlement = () => state.exerciseLegacyRecovery && state.onlinePayment?.statusId === 3001 &&
    (!state.onlinePayment.isTest || !legacyPaymentChecked)
  const retireCheckedTestPayment = () => {
    if (state.exerciseLegacyRecovery && legacyPaymentChecked && state.onlinePayment?.isTest && state.onlinePayment.statusId === 3001) {
      state.onlinePayment = { ...state.onlinePayment, statusId: 3004, status: 'Cancelled' }
    }
  }
  const session = id => ({ id, restaurantId: 1, tableId: id, tableNo: id, tableName: `Synthetic table ${id}`, tableCapacity: 4, statusId: state.open ? 7001 : 7002, reservationId: null, peopleCount: 2, openedAt: fixtureTime, timeZone: 'Asia/Baku', readyOrderCount: 0, unsentOrderCount: 0 })
  const profile = () => ({ ...shell.profile(), restaurantId: [1, 5].includes(role) ? null : 1, permissions: ['ManagePayments', 'ManageReservations', 'ViewRestaurantInfo', 'ViewReports'] })
  const jwt = () => 'fixture.' + Buffer.from(JSON.stringify({ ...profile(), roleId: String(role), restaurantRoles: [1, 2].map(rid => `${rid}:${role}`), sessionId: 'payment-fixture-session', sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.fixture'
  async function respond(request) {
    const { method = 'GET', body = '', headers = {} } = request, u = new URL(request.url), p = u.pathname
    if (p.startsWith('/api/')) state.requests.push({ path: p, method, body, headers })
    if (p === '/api/v1/user/refresh') return json({ accessToken: jwt() })
    if (p === '/api/v1/profile') return json(profile())
    if (p === '/api/v1/user/mfa/status') return json({ enabled: true, required: true, recoveryCodesRemaining: 10 })
    if (p === '/api/v1/restaurants/getAll') return json([{ id: 1, name: 'Synthetic payment restaurant', isActive: true, hasActiveContract: true }])
    if (p === '/api/v1/restaurants/1/tables') return json([])
    if (p === '/api/v1/restaurants/1/reservations') return json({ items: [], totalCount: 0, totalPages: 0, pageIndex: 1 })
    if (p === '/api/v1/restaurants/1/table-sessions/close-reviews') return json({ items: [session(21)], totalCount: 1, totalPages: 1, pageIndex: 1 })
    if (p === '/api/v1/restaurants/1/table-sessions/mine') return json({ items: [session(21)], totalCount: 1, totalPages: 1, pageIndex: 1 })
    if (p.endsWith('/table-sessions/mine/ready-orders')) return json({ items: [], totalCount: 0, totalPages: 0, pageIndex: 1 })
    if (/\/table-sessions\/mine\/(21|22)$/.test(p)) return json(session(Number(p.split('/').at(-1))))
    if (/\/table-sessions\/(21|22)\/orders$/.test(p)) return json({ items: [], totalCount: 0, totalPages: 0, pageIndex: 1 })
    if (p === '/api/v1/public/restaurants/1/menu') return json([])
    if (/\/table-sessions\/(21|22)\/complete-walk-in$/.test(p)) {
      if (state.exerciseLegacyRecovery && (pendingProviderBlocksSettlement() || remaining() !== 0)) return problem('ManualPaymentChanged', 409)
      retireCheckedTestPayment()
      state.closed++; state.open = false; return json(session(Number(p.split('/').at(-2))))
    }
    const bill = p.match(/^\/api\/v1\/table-sessions\/(21|22)\/bill(.*)$/)
    if (bill) {
      const sessionId = Number(bill[1]), suffix = bill[2]
      if (!suffix) return state.failLegacy ? problem('AccessDenied', 403) : json({ tableSessionId: sessionId, restaurantId: 1, reservationId: null, currencyCode: 'AZN', totalAmount: state.total / 100, depositCreditAmount: state.deposit / 100, paidAmount: state.paid / 100, remainingAmount: remaining() / 100, hasUnservedOrders: false, isOpen: state.open, enabled: state.onlineEnabled, isTest: state.onlineIsTest, canPay: state.onlineCanPay, canClose: state.open && remaining() === 0 && !pendingProviderBlocksSettlement(), latestPayment: state.onlinePayment })
      if (suffix === `/payments/${state.onlinePayment?.id}/refresh` && method === 'POST') {
        legacyPaymentChecked = true
        return json(state.onlinePayment)
      }
      if (suffix.startsWith('/manual-payments')) {
        if (state.denied || ![3, 4].includes(role) || headers['x-active-restaurant-id'] !== '1') return problem('AccessDenied', 403)
        if (suffix.includes('/requests/')) return state.receipts.has(suffix.split('/').at(-1)) ? json(state.receipts.get(suffix.split('/').at(-1))) : problem('ManualPaymentRequestNotFound', 404)
        if (method === 'GET') return state.failContext ? problem('AccessDenied', 403) : json({ restaurantId: state.invalidContext ? 2 : 1, tableSessionId: sessionId, currencyCode: 'AZN', billFingerprint: state.fingerprint, totalAmount: money(state.total), depositCreditAmount: money(state.deposit), paidAmount: money(state.paid), remainingAmount: money(remaining()), canRecord: state.open && remaining() > 0 && !pendingProviderBlocksSettlement(), payments: state.payments })
        const input = JSON.parse(body)
        if (state.drop === 'before') { state.drop = null; return { abort: true } }
        if (state.receipts.has(input.requestId)) return json(state.receipts.get(input.requestId))
        if (state.conflict || pendingProviderBlocksSettlement() || input.billFingerprint !== state.fingerprint || input.expectedRemainingAmount !== money(remaining())) { state.conflict = false; return problem('ManualPaymentChanged', 409) }
        const cash = minor(input.cashAmount), card = minor(input.cardAmount), received = input.cashReceivedAmount === null ? null : minor(input.cashReceivedAmount)
        const ids = []
        for (const [method, amount] of [['cash', cash], ['card', card]]) if (amount) { const id = state.payments.length + 101; ids.push(id); state.payments.push({ id, method, amount: money(amount), cashReceivedAmount: method === 'cash' ? money(received) : null, changeAmount: method === 'cash' ? money(received - amount) : '0.00', recordedByUserId: 42, recordedAtUtc: fixtureTime }) }
        retireCheckedTestPayment()
        state.paid += cash + card; state.fingerprint = (state.fingerprint[0] === 'a' ? 'b' : 'a').repeat(64)
        const receipt = { requestId: input.requestId, tableSessionId: sessionId, cashAmount: input.cashAmount, cardAmount: input.cardAmount, cashReceivedAmount: input.cashReceivedAmount, changeAmount: money((received ?? cash) - cash), recordedAmount: money(cash + card), remainingAmount: money(remaining()), recordedAtUtc: fixtureTime, paymentIds: ids }
        state.receipts.set(input.requestId, receipt)
        if (state.drop === 'after') { state.drop = null; return { abort: true } }
        return json(receipt)
      }
    }
    return shell.respond(request)
  }
  return { state, respond, profile, jwt }
}
