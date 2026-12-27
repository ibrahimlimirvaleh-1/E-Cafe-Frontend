import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { paymentFixture } from './payments-reports-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const dist = path.resolve('dist'), origin = 'http://127.0.0.1:59972', output = path.resolve(process.env.PAYMENTS_OUTPUT || 'dist/payments-browser')
fs.mkdirSync(output, { recursive: true })
const copy = JSON.parse(fs.readFileSync('docs/payments-reports-ui-messages.json'))
let checks = 0, shots = 0, active
const check = (actual, expected, why) => { assert.deepEqual(actual, expected, why); checks++ }
async function setup({ role = 4, language = 'en', width = 1440, prepare = () => {}, locks = true } = {}) {
  const fixture = paymentFixture(role, language); prepare(fixture.state)
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
  let held = null
  if (!locks) await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  await context.addInitScript(({ role, language }) => { localStorage.setItem('ecafe.language', language); if (![1, 5].includes(role)) localStorage.setItem('ecafe.activeProfile.42', `1:${role}`); window.__paymentMarker = Math.random(); window.__uuidCount = 0; const uuid = crypto.randomUUID.bind(crypto); crypto.randomUUID = () => { window.__uuidCount++; return uuid() } }, { role, language })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => { if (String(message).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.endsWith('/hubs/user-events/negotiate')) return route.fulfill({ json: { negotiateVersion: 1, connectionId: 'payment', connectionToken: 'payment', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] } })
    const response = await fixture.respond({ url: url.href, method: req.method(), body: req.postData() || '', headers: req.headers() })
    if (held?.match(req)) { const current = held; held = null; current.started(); await current.wait }
    if (response?.abort) return route.abort()
    if (response) return route.fulfill(response)
    const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(), errors = []; page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message))
  const c = { ...fixture, context, page, holdNext(match) { let started, release; const begin = new Promise(resolve => { started = resolve }), wait = new Promise(resolve => { release = resolve }); held = { match, started, wait }; return { begin, release } }, t: key => copy[language]['ui.paymentsReports.' + key], async open() {
    await page.goto(origin + (role === 4 ? '/waiter/restaurants/1/sessions/21/orders?tab=bill' : '/admin/reservations'))
    if (role === 3) await page.getByRole('button', { name: /hesabı yoxla|Review bill|Check bill|Проверить счёт/i }).first().click()
  }, async close() { check(errors, [], 'No uncaught React/browser errors'); await context.close() }, async shot(name) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true }); shots++ } }
  active = c; return c
}
const panel = c => c.page.locator('.payments-v2-panel')
const form = c => panel(c).locator('form')
const posts = c => c.state.requests.filter(row => row.method === 'POST' && row.path.endsWith('/manual-payments'))
const pending = c => c.page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('ecafe.manual-payment.v1:')).map(key => localStorage.getItem(key)))
async function cash(c, amount = '50') { await form(c).getByLabel(c.t('cashReceived'), { exact: true }).fill(amount); await form(c).getByLabel(c.t('cashConfirmed'), { exact: true }).check() }
async function saved(c) {
  const previous = c.confirmedReceipts || 0, deadline = Date.now() + 10000
  while (c.state.receipts.size <= previous || (await pending(c)).length) { assert.ok(Date.now() < deadline, 'Current operation did not settle'); await new Promise(resolve => setTimeout(resolve, 15)) }
  await panel(c).getByText(c.t('saved'), { exact: false }).waitFor()
  c.confirmedReceipts = c.state.receipts.size
}
try {
  // Provider capability is not evidence that a physical receipt was an online payment.
  for (const phase of ['partial', 'paid']) for (const width of [1440, 390]) {
    const c = await setup({ width, language: width === 390 ? 'az' : 'en', prepare: s => { s.total = 10200; s.paid = phase === 'paid' ? 10200 : 3200; s.onlineEnabled = true; s.onlineIsTest = true;
      s.payments = [{ id: 101, method: 'cash', amount: '32.00', cashReceivedAmount: '32.00', changeAmount: '0.00', recordedByUserId: 42, recordedAtUtc: '2026-12-23T12:00:00Z' },
        ...(phase === 'paid' ? [{ id: 102, method: 'card', amount: '70.00', cashReceivedAmount: null, changeAmount: '0.00', recordedByUserId: 42, recordedAtUtc: '2026-12-23T12:01:00Z' }] : [])] } })
    await c.open(); await c.page.locator('.session-bill-amounts').waitFor(); await panel(c).locator('summary').click()
    check(await c.page.locator('.session-bill h4').count(), 0, 'Manual-only history has no online section')
    check(await c.page.locator('.session-bill-payment').count(), 0, 'Manual receipt is not an online latest payment')
    check(await c.page.locator('.session-bill').getByText(/TEST MODE|TEST REJİMİ|ТЕСТОВЫЙ РЕЖИМ/i).count(), 0, 'Global simulation mode does not label physical money as a test')
    check(await panel(c).locator('.payments-v2-history').count() > 0, true)
    check(c.state.requests.filter(r => r.method === 'POST' && r.path.includes('/bill/')).length, 0, 'Reading physical history never checks a provider')
    await c.shot(`manual-${phase}-${width}-separate`); await c.close()
  }
  for (const mode of ['real', 'test', 'disabled']) {
    const c = await setup({ prepare: s => { s.onlineEnabled = mode !== 'disabled'; s.onlineIsTest = mode === 'test'; s.onlineCanPay = mode !== 'disabled' } })
    await c.open(); await form(c).waitFor()
    check(await c.page.locator('.session-bill h4, .session-bill-actions button').count(), 0, `${mode}: no online checkout section or actions`)
    check(await c.page.locator('.session-bill').getByText(/TEST MODE|TEST REJİMİ|ТЕСТОВЫЙ РЕЖИМ/i).count(), 0, 'Provider test settings are not shown on a new bill')
    check(c.state.requests.some(row => row.method === 'POST' && row.path.includes('/bill/')), false)
    await c.close()
  }
  for (const statusId of [3001, 3002, 3003, 3004]) {
    const c = await setup({ prepare: s => { s.onlineEnabled = true; s.onlineIsTest = statusId === 3002; s.total = 10200; s.paid = statusId === 3002 ? 10200 : 3200;
      s.payments = [{ id: 601, method: 'cash', amount: '32.00', cashReceivedAmount: '32.00', changeAmount: '0.00', recordedByUserId: 42, recordedAtUtc: '2026-12-23T12:00:00Z' }];
      s.onlinePayment = { id: 501, tableSessionId: 21, amount: 70, currencyCode: 'AZN', statusId, status: 'Provider', isTest: false, checkoutUrl: null, paidAt: null, requiresRefund: false } } })
    await c.open(); await c.page.locator('.session-bill-payment').waitFor()
    check(await c.page.locator('.session-bill h4, .session-bill-test').count(), 0, 'Existing records do not bring back checkout or simulation')
    check(await c.page.locator('.session-bill-payment').count(), 1)
    check(await c.page.locator('.session-bill-actions button').count(), 1, 'Only the existing payment refresh is offered')
    check(await c.page.locator('.session-bill').getByText(/TEST MODE|TEST REJİMİ|ТЕСТОВЫЙ РЕЖИМ/i).count(), 0, 'Actual real-provider result is not relabelled by global test configuration')
    await c.page.locator('.session-bill-actions button').click()
    await c.page.waitForFunction(() => !document.querySelector('.session-bill-actions button[disabled]'))
    check(c.state.requests.filter(r => r.method === 'POST' && r.path.includes('/bill/')).map(r => r.path), ['/api/v1/table-sessions/21/bill/payments/501/refresh'], 'Provider refresh targets the actual online ID once')
    check(await pending(c), []); await c.close()
  }
  {
    const c = await setup({ prepare: s => {
      s.onlineEnabled = s.onlineIsTest = s.onlineCanPay = true
      s.onlinePayment = { id: 501, tableSessionId: 21, amount: 70, currencyCode: 'AZN', statusId: 3001, status: 'Pending', isTest: true, checkoutUrl: null, paidAt: null, requiresRefund: false }
    } })
    await c.open(); await c.page.locator('.session-bill-payment').getByText('Test mode', { exact: true }).waitFor()
    check(await c.page.locator('.session-bill h4, .session-bill-test').count(), 0, 'A pending test record cannot be simulated or replaced')
    check(await c.page.locator('.session-bill-actions button').count(), 1, 'Existing test record can only be checked')
    check(c.state.requests.some(row => row.method === 'POST' && row.path.includes('/bill/')), false)
    await c.close()
  }
  for (const scenario of ['cash', 'card', 'covered-by-deposit', 'real-pending', 'real-pending-with-deposit']) {
    const real = scenario.startsWith('real-')
    const paidByDeposit = scenario.endsWith('deposit')
    const c = await setup({ width: 390, prepare: s => {
      s.exerciseLegacyRecovery = true
      s.onlineEnabled = true
      if (paidByDeposit) s.deposit = s.total
      s.onlinePayment = { id: 501, tableSessionId: 21, amount: 100, currencyCode: 'AZN', statusId: 3001, status: 'Pending', isTest: !real, checkoutUrl: null, paidAt: null, requiresRefund: false }
    } })
    await c.open()
    const providerCheck = c.page.locator('.session-bill-actions button')
    const closeButton = c.page.locator('.session-close-review-buttons button').first()
    await providerCheck.waitFor()
    await panel(c).locator('header button:not([disabled])').waitFor()
    check(await form(c).count(), 0, 'Old context still blocks manual payment before reconciliation')
    check(await closeButton.isDisabled(), true, 'Pending payment or remaining debt blocks close')
    const hold = c.holdNext(req => req.method() === 'POST' && req.url().endsWith('/payments/501/refresh'))
    await providerCheck.click()
    await hold.begin
    check(await closeButton.isDisabled(), true, 'Close stays blocked during status check')
    check(await form(c).count(), 0)
    hold.release()
    await providerCheck.and(c.page.locator('button:not([disabled])')).waitFor()
    check(c.state.requests.filter(row => row.method === 'POST' && row.path.includes('/bill/')).map(row => row.path),
      ['/api/v1/table-sessions/21/bill/payments/501/refresh'], 'Checking a legacy payment creates no receipt, checkout or test result')
    check(c.state.paid, 0)
    check(c.state.onlinePayment.statusId, 3001, 'The browser does not mark an unresolved payment paid or cancelled')
    if (real) {
      check(await form(c).count(), 0, 'A real pending payment remains blocked')
      check(await closeButton.isDisabled(), true, 'A real pending payment still blocks closing a zero-due table')
    } else {
      if (!paidByDeposit) {
        await form(c).locator('fieldset:not([disabled])').waitFor()
        check(await closeButton.isDisabled(), true, 'A refreshed provider result never clears real debt')
        if (scenario === 'cash') await cash(c, '100')
        else {
          await form(c).getByRole('radio', { name: c.t('card'), exact: true }).check()
          await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).check()
        }
        await form(c).locator('button[type=submit]').click()
        await saved(c)
        const request = JSON.parse(posts(c)[0].body)
        check([request.cashAmount, request.cardAmount], scenario === 'cash' ? ['100.00', '0.00'] : ['0.00', '100.00'])
        check(c.state.closed, 0, 'A successful physical receipt does not close the table automatically')
      } else {
        check(await form(c).count(), 0, 'No additional payment is offered when the deposit covers the bill')
        check(posts(c).length, 0)
      }
      await closeButton.and(c.page.locator('button:not([disabled])')).click()
      const confirm = c.page.getByRole('dialog').getByRole('button', { name: await closeButton.textContent(), exact: true })
      await confirm.click()
      await c.page.waitForURL('**/waiter?view=tables')
      check(c.state.closed, 1, 'The table closes only after explicit confirmation')
      check(c.state.onlinePayment.statusId, 3004, 'The fixture retires only the unused test hold on settlement or close')
    }
    await c.close()
  }
  if (process.argv.includes('--separation-only')) { console.log(`PASS ${checks} payment-separation checks; ${shots} screenshots; mock API only`); process.exitCode = 0 }
  else {
  // A confirmation belongs to the authoritative amount/fingerprint, not to a surviving draft checkbox.
  for (const method of ['cash', 'card', 'split']) for (const recovery of ['checkResult', 'acceptLatest', 'refresh']) {
    const c = await setup(); await c.open(); await form(c).waitFor()
    if (method !== 'cash') await form(c).getByRole('radio', { name: c.t(method), exact: true }).check()
    if (method === 'split') await form(c).getByLabel(c.t('cashPortion'), { exact: true }).fill('30')
    if (method !== 'card') await cash(c, method === 'split' ? '50' : '100')
    if (method !== 'cash') await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).check()
    c.state.total = 9000; c.state.fingerprint = 'b'.repeat(64)
    if (recovery === 'refresh') await panel(c).getByRole('button', { name: c.t('refresh'), exact: true }).click()
    else {
      await form(c).locator('button[type=submit]').click()
      await panel(c).getByRole('button', { name: c.t('acceptLatest'), exact: true }).waitFor()
      check(c.state.paid, 0); check(await pending(c), [])
      await panel(c).getByRole('button', { name: c.t(recovery), exact: true }).click()
    }
    await form(c).locator('fieldset:not([disabled])').waitFor()
    if (method !== 'card') check(await form(c).getByLabel(c.t('cashConfirmed'), { exact: true }).isChecked(), false, `${method}/${recovery}: changed bill invalidates cash confirmation`)
    if (method !== 'cash') check(await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).isChecked(), false, `${method}/${recovery}: changed bill invalidates POS confirmation`)
    check(await form(c).locator('button[type=submit]').isDisabled(), true, 'Changed amount cannot be recorded using old physical confirmation')
    check(await form(c).getByRole('radio', { name: c.t(method), exact: true }).isChecked(), true, 'Payment method draft remains selected')
    if (method === 'split') check(await form(c).getByLabel(c.t('cashPortion'), { exact: true }).inputValue(), '30')
    if (method !== 'card') check(await form(c).getByLabel(c.t('cashReceived'), { exact: true }).inputValue(), method === 'split' ? '50' : '100')
    const rejected = posts(c).map(row => row.body)
    check(posts(c).length, recovery === 'refresh' ? 0 : 1, 'Refresh/reconciliation never creates another write')
    check(await c.page.evaluate(() => window.__uuidCount), recovery === 'refresh' ? 0 : 1)
    if (method !== 'card') await form(c).getByLabel(c.t('cashConfirmed'), { exact: true }).check()
    if (method !== 'cash') await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).check()
    await form(c).locator('button[type=submit]').click(); await saved(c)
    const request = JSON.parse(posts(c).at(-1).body)
    check([request.expectedRemainingAmount, request.billFingerprint], ['90.00', 'b'.repeat(64)])
    check([request.cashAmount, request.cardAmount], method === 'cash' ? ['90.00', '0.00'] : method === 'card' ? ['0.00', '90.00'] : ['30.00', '60.00'])
    check(posts(c).slice(0, rejected.length).map(row => row.body), rejected, 'Previous rejected UUID/body is never rewritten')
    if (rejected.length) check(request.requestId !== JSON.parse(rejected[0]).requestId, true, 'A new UUID occurs only on the explicit newly confirmed submit')
    check(c.state.paid, 9000); check(c.state.receipts.size, 1); await c.close()
  }
  for (const update of ['unchanged', 'paidOnly', 'depositOnly', 'fingerprintOnly']) {
    const c = await setup(); await c.open(); await form(c).waitFor()
    await form(c).getByRole('radio', { name: c.t('split'), exact: true }).check()
    await form(c).getByLabel(c.t('cashPortion'), { exact: true }).fill('30'); await cash(c)
    await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).check()
    if (update === 'paidOnly') c.state.paid = 1000
    if (update === 'depositOnly') c.state.deposit = 1000
    if (update === 'fingerprintOnly') c.state.fingerprint = 'b'.repeat(64)
    await panel(c).getByRole('button', { name: c.t('refresh'), exact: true }).click()
    await form(c).locator('fieldset:not([disabled])').waitFor()
    for (const key of ['cashConfirmed', 'posConfirmed']) check(await form(c).getByLabel(c.t(key), { exact: true }).isChecked(), update === 'unchanged', `${update}: only identical financial context preserves confirmation`)
    check(await form(c).locator('button[type=submit]').isDisabled(), update !== 'unchanged')
    check(await form(c).getByLabel(c.t('cashPortion'), { exact: true }).inputValue(), '30')
    check(await form(c).getByLabel(c.t('cashReceived'), { exact: true }).inputValue(), '50')
    check(posts(c).length, 0); check(await pending(c), []); check(await c.page.evaluate(() => window.__uuidCount), 0); await c.close()
  }
  {
    const c = await setup({ prepare: s => { s.total = 1100 } }); await c.open(); await form(c).waitFor()
    await cash(c)
    check(await form(c).locator('output').last().innerText(), 'AZN\u00a039.00')
    const marker = await c.page.evaluate(() => window.__paymentMarker), url = c.page.url()
    await form(c).locator('button[type=submit]').dblclick(); await saved(c)
    check(posts(c).length, 1); check(c.state.paid, 1100); check(c.state.closed, 0, 'Payment does not close the table')
    check(c.page.url(), url); check(await c.page.evaluate(() => window.__paymentMarker), marker)
    check(JSON.parse(posts(c)[0].body).cashReceivedAmount, '50.00'); check(c.state.payments[0].changeAmount, '39.00')
    check(await pending(c), []); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor()
    await form(c).getByRole('radio', { name: c.t('split'), exact: true }).check(); await form(c).getByLabel(c.t('cashPortion'), { exact: true }).fill('30'); await cash(c)
    await form(c).locator('button[type=submit]').click(); await saved(c)
    const first = JSON.parse(posts(c)[0].body)
    check([first.cashAmount, first.cardAmount, first.cardConfirmed], ['30.00', '0.00', false]); check(c.state.paid, 3000)
    await form(c).getByRole('radio', { name: c.t('card'), exact: true }).check(); await form(c).getByLabel(c.t('posConfirmed'), { exact: true }).check()
    await form(c).locator('button[type=submit]').click(); await saved(c)
    const second = JSON.parse(posts(c)[1].body)
    check([second.cashAmount, second.cardAmount, second.cashReceivedAmount], ['0.00', '70.00', null]); check(second.requestId !== first.requestId, true)
    check(c.state.paid, 10000); check(c.state.closed, 0); await c.close()
  }
  for (const drop of ['before', 'after']) {
    const c = await setup({ prepare: s => { s.drop = drop } }); await c.open(); await form(c).waitFor(); await cash(c, '100')
    const shortcut = c.page.locator('.waiter-bill-shortcut')
    const balance = shortcut.getByRole('status')
    const billReads = () => c.state.requests.filter(row => row.method === 'GET' && row.path.endsWith('/bill')).length
    await balance.getByText('100.00 \u20bc', { exact: true }).waitFor()
    await form(c).locator('button[type=submit]').click(); await panel(c).getByText(c.t('unknown'), { exact: true }).waitFor()
    const original = posts(c)[0].body, uuid = JSON.parse(original).requestId
    await c.page.getByRole('button', { name: 'Orders', exact: true }).click()
    await balance.getByText(c.t('unknown'), { exact: true }).waitFor()
    check(await balance.locator('strong').count(), 0, 'The previous balance is hidden while the payment result is unknown')
    const reads = billReads()
    await shortcut.getByRole('button', { name: 'View bill', exact: true }).click()
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    check([billReads(), posts(c).length], [reads, 1], 'Opening recovery via the shortcut does not send another request')
    check((await pending(c)).length, 1); await c.page.reload(); await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    await balance.getByText(c.t('unknown'), { exact: true }).waitFor()
    check(posts(c).length, 1, 'Reload never sends a write')
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).click()
    if (drop === 'before') { await panel(c).getByRole('button', { name: c.t('retrySame'), exact: true }).click() }
    await saved(c)
    await balance.getByText('0.00 \u20bc', { exact: true }).waitFor()
    check(posts(c).every(row => row.body === original), true, 'Exact original body/UUID on explicit retry only')
    check(c.state.receipts.has(uuid), true); check(c.state.receipts.size, 1); check(c.state.paid, 10000); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor(); await cash(c, '100')
    c.state.failLegacy = true
    await form(c).locator('button[type=submit]').click(); await panel(c).getByText(c.t('accessLost'), { exact: true }).waitFor()
    const original = posts(c)[0].body
    check(c.state.receipts.size, 1); check((await pending(c)).length, 1, 'Acknowledged write stays recoverable until current bill is readable')
    c.state.failLegacy = false
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await saved(c)
    check(posts(c).length, 1); check(posts(c)[0].body, original); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor(); await cash(c, '100'); c.state.denied = true
    await form(c).locator('button[type=submit]').click(); await panel(c).getByText(c.t('accessLost'), { exact: true }).waitFor()
    const original = posts(c)[0].body
    check((await pending(c)).length, 1); check(await form(c).count(), 0)
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await panel(c).getByText(c.t('accessLost'), { exact: true }).waitFor()
    check((await pending(c)).length, 1, '403 lookup does not discard the original intent')
    c.state.denied = false
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await panel(c).getByRole('button', { name: c.t('retrySame'), exact: true }).waitFor()
    check(c.state.paid, 0); check(posts(c).length, 1)
    await panel(c).getByRole('button', { name: c.t('retrySame'), exact: true }).click(); await saved(c)
    check(posts(c)[1].body, original); check(c.state.paid, 10000); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor()
    await form(c).getByRole('radio', { name: c.t('split'), exact: true }).check(); await form(c).getByLabel(c.t('cashPortion'), { exact: true }).fill('30'); await cash(c)
    c.state.fingerprint = 'b'.repeat(64); c.state.total = 9000
    await form(c).locator('button[type=submit]').click(); await panel(c).getByRole('button', { name: c.t('acceptLatest'), exact: true }).waitFor()
    check(c.state.paid, 0); check(await pending(c), [])
    await panel(c).getByRole('button', { name: c.t('acceptLatest'), exact: true }).click(); await form(c).waitFor()
    check(await form(c).getByLabel(c.t('cashPortion'), { exact: true }).inputValue(), '30')
    check(await form(c).getByLabel(c.t('cashReceived'), { exact: true }).inputValue(), '50')
    check(await form(c).getByLabel(c.t('cashConfirmed'), { exact: true }).isChecked(), false, 'Changed bill requires new physical confirmation')
    check(posts(c).length, 1, 'Reviewing conflict never writes'); await c.close()
  }
  {
    const c = await setup({ prepare: s => { s.invalidContext = true } }); await c.open(); await panel(c).getByText(c.t('loadFailed'), { exact: true }).waitFor()
    check(await form(c).count(), 0); check(posts(c).length, 0); await c.close()
  }
  {
    const c = await setup({ prepare: s => { s.drop = 'after' } }); await c.open(); await form(c).waitFor(); await cash(c, '100')
    await form(c).locator('button[type=submit]').click(); await panel(c).getByText(c.t('unknown'), { exact: true }).waitFor()
    const original = posts(c)[0].body, other = await c.context.newPage(), second = { ...c, page: other }
    await other.goto(c.page.url()); await panel(second).getByRole('button', { name: c.t('checkResult'), exact: true }).waitFor()
    check(await other.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.manual-payment'))), [], 'Second native tab cannot reconstruct private body')
    await panel(second).getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await saved(second)
    await panel(c).getByRole('button', { name: c.t('checkResult'), exact: true }).click(); await saved(c)
    check(posts(c).length, 1, 'Cross-tab recovery never writes again'); check(posts(c)[0].body, original)
    check(await c.page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.manual-payment'))), [], 'Original private orphan is safely cleared after its receipt is checked')
    await c.close()
  }
  {
    const c = await setup({ locks: false }); await c.open(); await panel(c).getByText(c.t('storageUnavailable'), { exact: true }).waitFor()
    check(await form(c).count(), 0); check(posts(c).length, 0); check(await pending(c), []); check(await c.page.evaluate(() => window.__uuidCount), 0)
    await c.close()
  }
  {
    const c = await setup({ role: 3 }); await c.open(); await form(c).waitFor(); await cash(c, '100')
    await form(c).locator('button[type=submit]').click(); await saved(c); check(c.state.paid, 10000); check(c.state.closed, 0); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor(); await cash(c, '100')
    const hold = c.holdNext(req => req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/manual-payments'))
    await form(c).locator('button[type=submit]').click(); await hold.begin
    const newer = { requestId: 'f14ea498-90e6-42f8-bc0e-113ed1918a17', billFingerprint: 'c'.repeat(64) }
    await c.page.evaluate(value => { const key = Object.keys(localStorage).find(key => key.startsWith('ecafe.manual-payment.v1:')); localStorage.setItem(key, JSON.stringify(value)) }, newer)
    hold.release(); await panel(c).getByText(c.t('storageUnavailable'), { exact: true }).waitFor()
    check((await pending(c)).map(value => JSON.parse(value)), [newer], 'Late old result cannot erase a newer intent')
    check(posts(c).length, 1); check(await c.page.evaluate(() => window.__uuidCount), 1); await c.close()
  }
  {
    const c = await setup(); await c.open(); await form(c).waitFor(); await cash(c, '100')
    const hold = c.holdNext(req => req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/manual-payments'))
    await form(c).locator('button[type=submit]').click(); await hold.begin
    const original = await pending(c)
    await c.page.locator('.logout-action').click(); await c.page.waitForURL(url => !url.pathname.includes('/sessions/'))
    hold.release(); await c.page.waitForTimeout(100)
    check(await pending(c), original, 'Late response after logout cannot acknowledge a prior account intent')
    check(await panel(c).count(), 0); check(posts(c).length, 1); await c.close()
  }
  for (const language of ['az', 'en', 'ru']) for (const width of [1440, 390, 320]) {
    const c = await setup({ language, width }); await c.open(); await form(c).waitFor(); await form(c).getByRole('radio', { name: c.t('split'), exact: true }).check()
    await form(c).getByLabel(c.t('cashPortion'), { exact: true }).fill('30'); await cash(c)
    const positions = await form(c).locator('.payments-v2-method label').evaluateAll(rows => rows.map(row => Math.round(row.getBoundingClientRect().top)))
    check(new Set(positions).size, 1, 'Cash/card/split stay in one stable row')
    for (const theme of ['light', 'dark']) { await c.page.evaluate(value => document.documentElement.dataset.theme = value, theme); check(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); await c.shot(`payment-${language}-${width}-${theme}`) }
    check(posts(c).length, 0); await c.close()
  }
  console.log(`PASS ${checks} built-app manual-payment checks; ${shots} screenshots; API/auth/ledger synthetic, no real money or DB`)
  }
} catch (error) { if (active) { await active.shot('failure').catch(() => {}); console.error((await active.page.locator('body').innerText()).slice(-5000)) }; throw error }
finally { await browser.close() }
