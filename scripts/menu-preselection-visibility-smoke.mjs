import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'https://menu-scope.test', dist = path.resolve(process.env.MENU_SMOKE_DIST || 'dist')
const shots = path.resolve(process.env.MENU_SMOKE_SHOTS || 'dist/menu-preselection-visibility')
const baseline = process.argv.includes('--baseline'), bookingChromeOnly = process.argv.includes('--booking-chrome-only')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json'))]))
const reservedAt = '2026-12-18T18:00:00+04:00', tableUrl = '/restaurants/1/tables?' + new URLSearchParams({ reservedAt, peopleCount: '2' })
let checks = 0, screenshots = 0
const check = (a, b, m) => { assert.deepEqual(a, b, m); checks++ }, defer = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
async function fixture({ role = 3, globalRole = role, language = 'az', route = '/admin/menu', enabled = false, single = false, stored = '', setting = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const state = { user: '42', rid: 1, role, globalRole, enabled, ready: true, requests: [], holds: [], errors: [], capabilityError: 0 }
  if (setting) Object.defineProperty(state, 'enabled', { get: () => setting.enabled, set: value => { setting.enabled = value } })
  const profile = () => ({ userId: state.user, name: 'QA', surname: state.user, roleId: state.globalRole, restaurantId: state.role === 5 ? null : state.rid, isActive: true, profiles: state.role === 5 ? [] : [1, 2].map(restaurantId => ({ restaurantId, restaurantName: 'Restaurant ' + restaurantId, roleId: state.role, isActive: true })), permissions: ['ManageCatalog', 'EditRestaurantInfo', 'ViewRestaurantInfo', 'ManageReservations', 'ViewReports'] })
  const token = () => 'test.' + Buffer.from(JSON.stringify({ ...profile(), restaurantRoles: profile().profiles.map(p => p.restaurantId + ':' + p.roleId), sessionId: 'synthetic-menu-' + state.user, sessionVersion: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.synthetic'
  const restaurants = () => [2, 1].filter(id => !single || id === 1).map(id => ({ id, name: 'Restaurant ' + id, branchName: 'Branch ' + id, hasActiveContract: true }))
  const json = (r, data) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) }), error = (r, status, code = 'Unavailable') => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic error' }) })
  await context.addInitScript(({ role, language, stored }) => { localStorage.setItem('ecafe.language', language); if (role !== 5) localStorage.setItem('ecafe.activeProfile.42', '1:' + role); if (stored) sessionStorage.setItem('ecafe.adminRestaurant.42', stored) }, { role, language, stored })
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  await context.route('**/*', async r => {
    const req = r.request(), u = new URL(req.url()), p = u.pathname
    if (u.origin !== origin) return r.abort('blockedbyclient')
    if (p === '/hubs/user-events/negotiate') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'local', connectionToken: 'local', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (!p.startsWith('/api/')) { const file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html'); if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return r.fulfill({ status: 404 }); return r.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' }) }
    const record = { path: p, query: u.search, method: req.method(), body: req.postDataJSON(), rid: req.headers()['x-active-restaurant-id'], role: req.headers()['x-active-role-id'], user: state.user }; state.requests.push(record)
    if (/\/user\/(refresh|login)$/.test(p)) return json(r, { accessToken: token() })
    if (p.includes('/user/logout')) return r.fulfill({ status: 204 })
    if (p.endsWith('/profile')) return json(r, profile())
    if (p.includes('/localization/preference')) return json(r, { language })
    if (p.includes('/localization/dictionaries/')) return json(r, { language, version: 'mock', messages: {} })
    if (p.endsWith('/announcements/pending')) return json(r, { roleId: Number(record.role) || state.role, restaurantId: Number(record.rid) || null, items: [], hasMore: false })
    if (p.endsWith('/notifications/paged')) return json(r, { items: [], totalCount: 0, pageIndex: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false })
    if (p.endsWith('/unread-count')) return json(r, { count: 0 })
    const snapshot = p.endsWith('/restaurants/getAll') ? restaurants() : null
    const capability = { restaurantId: Number(p.split('/').at(-2)), enabled: state.enabled && state.ready, ready: state.ready, canCreateSelection: state.enabled && state.ready, existingSelectionSupported: true, unavailableReasonCode: state.ready ? null : 'PreselectionFlowNotReady' }
    const held = state.holds.find(h => !h.used && h.match(record)); if (held) { held.used = true; held.started.resolve(); await held.release.promise }
    if (snapshot) return json(r, snapshot)
    if (p.includes('/category/')) return json(r, [{ id: 11, name: 'Category ' + p.split('/').at(-1), isActive: true }])
    if (p.endsWith('/items/getAll')) { const rid = u.searchParams.get('restaurantId'); return json(r, [{ id: 21, restaurantId: Number(rid), categoryId: 11, name: 'Item ' + rid, basePrice: 3, isActive: true, isAvailable: true, statusId: 1 }]) }
    if (p.endsWith('/reservation-preselection')) {
      if (!p.includes('/public/')) {
        if (record.role !== '3' || record.rid !== String(capability.restaurantId)) return error(r, 403, 'AccessDenied')
        if (req.method() === 'PUT') { state.enabled = record.body.enabled; return json(r, { ...capability, enabled: state.enabled, canCreateSelection: state.enabled && state.ready, version: 2, canEnable: true, blockers: [] }) }
        return json(r, { ...capability, version: 1, canEnable: true, blockers: [] })
      }
      return state.capabilityError ? error(r, state.capabilityError) : json(r, capability)
    }
    if (p === '/api/v1/public/restaurants/1') return json(r, { id: 1, name: 'Local restaurant', timeZone: 'Asia/Baku' })
    if (p.endsWith('/tables/availability')) return json(r, { reservedAt, restaurantTimeZone: 'Asia/Baku', isRestaurantOpen: true, isReservationArrivalAllowed: true, hasAvailableTable: true, availableCount: 1, depositAmount: 0, tables: [{ id: 7, name: 'Table 7', capacity: 4, isEmpty: true }] })
    if (p.endsWith('/restaurants/1/menu')) return json(r, [{ id: 11, name: 'Meals', items: [{ id: 21, name: 'Meal', basePrice: 3, fileUrl: null }] }])
    return json(r, [])
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => state.errors.push(e.message)); await page.goto(origin + route)
  return { page, state, context, tr: key => catalogs[language][key], async go(url) { await page.evaluate(url => { history.pushState({}, '', url); dispatchEvent(new PopStateEvent('popstate')) }, url) }, hold(match) { const h = { match, used: false, started: defer(), release: defer() }; state.holds.push(h); return h }, async close() { for (const h of state.holds) h.release.resolve(); await context.close(); check(state.errors, []); check(state.requests.filter(r => !['GET', 'HEAD'].includes(r.method) && !/user\/|localization/.test(r.path) && !(r.role === '3' && r.method === 'PUT' && /reservation-preselection$/.test(r.path))), [], 'No reservation/order/payment/stock mutation') } }
}
const capabilities = f => f.state.requests.filter(r => r.path.endsWith('/reservation-preselection'))
async function shot(f, name) { await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++; check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true) }
async function menuLoaded(f, rid = 1) { try { await f.page.waitForFunction(rid => new URL(location.href).searchParams.get('restaurantId') === String(rid), rid); await f.page.getByText('Item ' + rid, { exact: true }).waitFor() } catch (e) { console.error(JSON.stringify({ url: f.page.url(), requests: f.state.requests, errors: f.state.errors, body: (await f.page.locator('body').innerText()).slice(0, 4000) })); throw e } }

async function bookingChrome() {
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ role: 5, language, enabled: true, route: tableUrl })
    try {
      const { page } = f
      await page.locator('.reservation-table-card-action').click()
      const nav = page.getByRole('navigation', { name: f.tr('ui.nav.site'), includeHidden: true })
      const toggle = page.locator('.booking-nav-toggle')
      const productButton = page.getByRole('button', { name: f.tr('ui.reservationCreate.chooseProducts') })
      const dialog = page.locator('.reservation-product-dialog[open]')
      for (const [width, height, theme] of [[320, 844, 'light'], [390, 844, 'light'], [393, 852, 'dark'], [1440, 900, 'light']]) {
        await page.setViewportSize({ width, height })
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
        const mobile = width <= 520
        check(await nav.isVisible(), !mobile, 'Desktop links remain visible; mobile booking starts collapsed')
        check(await toggle.isVisible(), mobile)
        if (mobile) {
          const bounds = await toggle.boundingBox()
          check(bounds.width >= 44 && bounds.height >= 44, true, 'Mobile menu has a full touch target')
          const header = page.locator('.site-topbar')
          const collapsedHeight = (await header.boundingBox()).height
          check(await toggle.getAttribute('aria-expanded'), 'false')
          check(await toggle.getAttribute('aria-controls'), await nav.getAttribute('id'))
          await toggle.press('Enter')
          await nav.waitFor()
          check(await toggle.getAttribute('aria-expanded'), 'true')
          check((await header.boundingBox()).height - collapsedHeight >= 88, true, 'Closed header reclaims two rows of links')
          const links = nav.locator('a')
          check(await links.evaluateAll(nodes => nodes.map(a => a.pathname)), ['/', '/reservations', '/orders', '/mobile-app'])
          check(await links.evaluateAll(nodes => nodes.every(a => {
            const r = a.getBoundingClientRect()
            return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth + 1 && a.scrollWidth <= a.clientWidth + 1
          })), true, 'All four localized links fit, with separate touch targets')
          if (language === 'az' && width === 390) await header.screenshot({ path: path.join(shots, 'booking-nav-expanded-390.png') })
          await page.keyboard.press('Tab')
          check(await links.first().evaluate(a => a === document.activeElement), true, 'Tab enters the revealed navigation')
          await page.keyboard.press('Escape')
          await nav.waitFor({ state: 'hidden' })
          check(await toggle.evaluate(button => button === document.activeElement), true, 'Escape restores focus')
          check(await toggle.getAttribute('aria-expanded'), 'false')
        } else {
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await page.locator('.site-topbar .brand').focus()
          for (const path of ['/', '/reservations', '/orders', '/mobile-app']) {
            await page.keyboard.press('Tab')
            check(await nav.locator('a[href="' + path + '"]').evaluate(link => link === document.activeElement), true,
              'Desktop Tab follows the visible navigation after the brand')
          }
          await page.keyboard.press('Tab')
          check(await page.locator('.site-topbar .site-actions').evaluate(actions => actions.contains(document.activeElement)), true,
            'Desktop Tab reaches the action buttons after the navigation')
        }
        if (language === 'az') await shot(f, `booking-chrome-${width}-${theme}`)
        await productButton.click()
        const facts = dialog.locator('.selection-create-summary .reservation-booking-facts')
        const label = facts.locator('dt').first()
        const value = facts.locator('time')
        await value.waitFor()
        if (language === 'az') await value.evaluate(time => { time.textContent = '27 dekabr 2026/21:00' })
        check(await label.innerText(), f.tr('ui.pages.customer.confirmation_page.tarix_ve_saat_d1a058'))
        check(await facts.evaluate(node => {
          const label = node.querySelector('dt'), value = node.querySelector('dd'), cell = label.parentElement
          const labelBox = label.getBoundingClientRect(), valueBox = value.getBoundingClientRect()
          const lineHeight = parseFloat(getComputedStyle(label).lineHeight)
          return labelBox.width >= cell.clientWidth - 1 && labelBox.height <= lineHeight * 2 + 1
            && valueBox.top >= labelBox.bottom && node.scrollWidth <= node.clientWidth + 1
        }), true, 'Date label occupies the full fact cell and does not wrap letter by letter')
        if (language === 'az') {
          await facts.screenshot({ path: path.join(shots, `product-facts-${width}-${theme}.png`) })
          screenshots++
        }
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'detached' })
      }
      await page.setViewportSize({ width: 393, height: 852 })
      await toggle.click()
      await nav.getByRole('link', { name: f.tr('ui.nav.myReservations') }).click()
      await page.waitForURL('**/reservations')
      await toggle.waitFor()
      await nav.waitFor({ state: 'hidden' })
      check(await toggle.getAttribute('aria-expanded'), 'false', 'My reservations opens with its mobile navigation collapsed')
      await toggle.click()
      await nav.getByRole('link', { name: f.tr('ui.nav.myOrders') }).click()
      await page.waitForURL('**/orders')
      await toggle.waitFor()
      await nav.waitFor({ state: 'hidden' })
      check(await toggle.getAttribute('aria-expanded'), 'false', 'My orders shares the collapsed customer navigation')
      await page.goBack()
      await page.waitForURL('**/reservations')
      await toggle.waitFor()
      check(await toggle.getAttribute('aria-expanded'), 'false', 'Returning to My reservations starts collapsed')
      await page.goBack()
      await page.waitForURL(url => url.searchParams.has('reviewTable'))
      await toggle.waitFor()
      check(await toggle.getAttribute('aria-expanded'), 'false', 'Returning to the booking starts collapsed')
    } finally { await f.close() }
  }
}

try {
  if (bookingChromeOnly) {
    await bookingChrome()
    console.log(`PASS ${checks} booking chrome checks; ${screenshots} screenshots; mock HTTP/WS only`)
  } else if (baseline) {
    const menu = await fixture(); await menu.page.getByText(menu.tr('ui.pages.admin.menu_management_page.restoran_secilmeyib_63199c'), { exact: true }).waitFor(); check(await menu.page.locator('.restaurant-select-readonly').count(), 1); console.log('REPRO: single bound manager restaurant renders readonly with no selected ID'); await menu.close()
    const booking = await fixture({ role: 5, route: tableUrl }); await booking.page.locator('.reservation-table-card').waitFor(); await booking.page.waitForTimeout(100); const count = capabilities(booking).length; booking.state.enabled = true; await booking.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await booking.page.waitForTimeout(250); check(capabilities(booking).length, count); check(await booking.page.locator('.reservation-step').count(), 3); console.log('REPRO: mounted customer booking does not revalidate after the setting changes'); await booking.close()
  } else {
    await bookingChrome()
    for (const language of ['az', 'en', 'ru']) {
      const f = await fixture({ language, stored: '2' }); await menuLoaded(f); check(await f.page.locator('.restaurant-select-readonly').innerText(), 'Restaurant 1 - Branch 1'); check(f.state.requests.some(r => r.path.endsWith('/category/2')), false)
      for (const width of [390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 950 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await shot(f, `manager-${language}-${width}-${theme}`) }
      await f.close()
    }
    { const f = await fixture({ globalRole: 2 }); await menuLoaded(f); check(f.state.requests.find(r => r.path.endsWith('/category/1')).role, '3'); await f.close() }
    { const f = await fixture({ role: 2, stored: '2' }); await f.page.waitForURL('**/admin'); check(f.state.requests.some(r => /\/category\/|\/items\/getAll/.test(r.path)), false, 'Owner does not gain menu management access'); await f.close() }
    {
      const f = await fixture({ role: 1 }); await f.page.locator('.restaurant-select-trigger').waitFor(); check(new URL(f.page.url()).searchParams.get('restaurantId'), null); await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 2 - Branch 2', exact: true }).click(); await menuLoaded(f, 2); await f.close()
    }
    {
      const f = await fixture({ role: 1, single: true }); await f.page.locator('.restaurant-select-trigger').click(); await f.page.getByRole('option', { name: 'Restaurant 1 - Branch 1', exact: true }).click(); await menuLoaded(f); await f.close()
    }
    {
      const f = await fixture(); await menuLoaded(f); await f.page.locator('summary.user-pill').click(); await f.page.locator('.user-profile-option').nth(1).click(); await f.page.waitForFunction(() => document.querySelector('summary.user-pill')?.textContent.includes('Restaurant 2')); await f.go('/admin/menu'); await menuLoaded(f, 2); check(f.state.requests.some(r => r.path.endsWith('/category/2') && r.rid === '2'), true); await f.close()
    }
    {
      const f = await fixture(); await menuLoaded(f); await f.go('/admin'); const held = f.hold(r => r.path.endsWith('/restaurants/getAll')); await f.go('/admin/menu'); await held.started.promise
      await f.go('/login'); await f.page.locator('input[type=email]').fill('synthetic@example.com'); await f.page.locator('input[type=password]').fill('SyntheticPassword123!'); f.state.user = '99'; f.state.rid = 2; await f.page.locator('.auth-card button[type=submit]').click(); await f.page.locator('.user-pill strong').getByText('QA 99', { exact: true }).waitFor(); await f.page.locator('.profile-selection-list button').filter({ hasText: 'Restaurant 2' }).click(); await f.page.locator('.profile-selection-modal').waitFor({ state: 'detached' }); await f.go('/admin/menu'); await menuLoaded(f, 2)
      held.release.resolve(); await f.page.waitForTimeout(100); check(await f.page.getByText('Item 1', { exact: true }).count(), 0, 'Late old-account restaurant metadata cannot replace the new account'); check(f.state.requests.some(r => r.path.endsWith('/restaurants/getAll') && r.user === '99'), true); await f.close()
    }
    for (const language of ['az', 'en', 'ru']) {
      const f = await fixture({ role: 5, language, route: tableUrl }); await f.page.locator('.reservation-table-card').waitFor(); check(await f.page.locator('.reservation-step').count(), 3)
      f.state.enabled = true; await f.page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await f.page.locator('.reservation-table-card-action').click()
      const opener = f.page.getByRole('button', { name: f.tr('ui.reservationCreate.chooseProducts'), exact: true })
      await opener.waitFor()
      check(await f.page.locator('.reservation-step').count(), 3)
      check(await f.page.locator('.reservation-booking-review').getByText(f.tr('ui.reservationCreate.optional'), { exact: true }).count(), 1)
      for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 950 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await shot(f, `customer-choice-${language}-${width}-${theme}`) }
      const dialog = f.page.locator('.reservation-product-dialog[open]')
      check(f.state.requests.some(r => r.path === '/api/v1/public/restaurants/1/menu'), false, 'Menu is not fetched before opening')
      for (const [width, theme] of [[320, 'light'], [390, 'dark'], [393, 'dark'], [1440, 'light']]) {
        await f.page.setViewportSize({ width, height: width === 393 ? 852 : 844 })
        await f.page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
        await opener.click()
        await dialog.locator('.selection-product-choice').waitFor()
        const url = new URL(f.page.url())
        check(url.pathname, '/restaurants/1/tables')
        check(url.searchParams.get('reviewTable'), '7')
        check(url.searchParams.get('products'), '1')
        check(await dialog.evaluate(el => el.getBoundingClientRect().width <= innerWidth
          && el.getBoundingClientRect().height <= innerHeight
          && el.querySelector('.reservation-product-dialog-content').scrollWidth <= el.clientWidth + 1), true, 'Dialog keeps scroll inside the visible viewport')
        await dialog.locator('header button').focus()
        await f.page.keyboard.press('Tab')
        check(await dialog.evaluate(el => el.contains(document.activeElement)), true, 'Focus cannot tab into background')
        await shot(f, `product-dialog-${language}-${width}-${theme}`)
        if (width === 320) await f.page.keyboard.press('Escape')
        else if (width === 393) await f.page.goBack()
        else await dialog.getByRole('button', { name: f.tr('ui.reservationCreate.withoutProducts'), exact: true }).click()
        await dialog.waitFor({ state: 'detached' })
        check(new URL(f.page.url()).searchParams.get('reviewTable'), '7')
        await f.page.waitForFunction(() => document.activeElement?.id === 'reservation-choose-products')
      }
      check(f.state.requests.some(r => r.path === '/api/v1/public/restaurants/1/reservation-preselection'), true); await f.close()
    }
    {
      const f = await fixture({ role: 5, route: tableUrl, enabled: true }); await f.page.locator('.reservation-table-card-action').click()
      const products = f.page.locator('.reservation-review-products'); await products.waitFor()
      f.state.enabled = false; await f.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await products.waitFor({ state: 'hidden' })
      check(await f.page.locator('.reservation-booking-review').getByText(f.tr('ui.reservationCreate.optional'), { exact: true }).count(), 0); await f.close()
    }
    {
      const f = await fixture({ role: 5, route: '/restaurants/1/reserve', enabled: true })
      await f.page.locator('.reservation-time-form').waitFor()
      await f.page.waitForFunction(() => performance.getEntriesByType('resource').some(r => r.name.endsWith('/public/restaurants/1/reservation-preselection')))
      check(capabilities(f).some(r => r.path.includes('/public/restaurants/1/')), true); check(await f.page.locator('.reservation-step').count(), 3); await f.close()
    }
    {
      const setting = { enabled: false }, manager = await fixture({ setting, route: '/admin/restaurants/1/reservation-settings' }), customer = await fixture({ role: 5, route: tableUrl, setting })
      await manager.page.getByRole('switch').waitFor(); await customer.page.locator('.reservation-table-card').waitFor(); check(await customer.page.locator('.reservation-step').count(), 3)
      await manager.page.getByRole('switch').click(); await manager.page.getByText(manager.tr('ui.preselection.enabledSaved'), { exact: true }).waitFor(); check(setting.enabled, true)
      await customer.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await customer.page.locator('.reservation-table-card-action').click(); await customer.page.locator('.reservation-review-products').waitFor()
      const fresh = await fixture({ role: 5, setting, route: '/restaurants/1/reserve' }); await fresh.page.locator('.reservation-time-submit').click(); await fresh.page.waitForURL('**/restaurants/1/tables?*'); await fresh.page.locator('.reservation-table-card-action').click(); await fresh.page.getByRole('button', { name: fresh.tr('ui.reservationCreate.chooseProducts'), exact: true }).click(); await fresh.page.locator('.reservation-product-dialog .selection-product-choice').waitFor(); check(fresh.state.requests.filter(r => r.path.includes('/public/restaurants/1/reservation-preselection')).length >= 2, true, 'Fresh saved setting to public capability to table to menu works')
      await manager.close(); await customer.close(); await fresh.close()
    }
    {
      const f = await fixture({ role: 5, enabled: true, route: tableUrl }); await f.page.locator('.reservation-table-card-action').click()
      const products = f.page.locator('.reservation-review-products'); await products.waitFor()
      const count = capabilities(f).length, held = f.hold(r => r.path.includes('/public/') && r.path.endsWith('/reservation-preselection')); await f.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await held.started.promise
      f.state.enabled = false; await f.page.evaluate(() => { for (let i = 0; i < 20; i++) window.dispatchEvent(new Event('focus')) }); held.release.resolve(); await products.waitFor({ state: 'hidden' }); await f.page.waitForTimeout(100); check(capabilities(f).length - count <= 2, true, 'Focus storms coalesce into one in-flight read and at most one trailing revalidation'); await f.close()
    }
    {
      const f = await fixture({ role: 5, enabled: true, route: tableUrl }); await f.page.locator('.reservation-table-card-action').click()
      const products = f.page.locator('.reservation-review-products'); await products.waitFor()
      f.state.capabilityError = 503; await f.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await products.waitFor({ state: 'hidden' })
      await f.page.getByText(f.tr('ui.reservationCreate.loadFailed'), { exact: false }).first().waitFor(); check(await f.page.locator('.reservation-step').count(), 3); check(await f.page.locator('.user-pill strong').innerText(), 'QA 42')
      f.state.capabilityError = 0; await f.page.getByRole('button', { name: f.tr('ui.preselection.refresh'), exact: true }).click()
      await products.waitFor(); await f.close()
    }
    {
      const f = await fixture({ role: 5, route: tableUrl, enabled: true }); await f.page.locator('.reservation-table-card-action').click()
      const products = f.page.locator('.reservation-review-products'); await products.waitFor()
      const held = f.hold(r => r.path === '/api/v1/public/restaurants/1/reservation-preselection'); await f.page.evaluate(() => window.dispatchEvent(new Event('focus'))); await held.started.promise
      f.state.enabled = false; await f.go(tableUrl.replace('/restaurants/1/', '/restaurants/2/')); await f.page.locator('.reservation-table-card-action').waitFor(); await f.go(tableUrl); await f.page.locator('.reservation-table-card-action').click(); held.release.resolve(); await f.page.waitForTimeout(100); check(await products.count(), 0, 'Restaurant ABA ignores the old enabled response'); await f.close()
    }
    for (const event of ['pageshow', 'online', 'visibilitychange']) {
      const f = await fixture({ role: 5, route: tableUrl });
      await f.page.locator('.reservation-table-card').waitFor();
      await f.page.locator('.reservation-table-card-action').click()
      const products = f.page.locator('.reservation-review-products')
      check(await products.count(), 0)
      f.state.enabled = true;
      await f.page.evaluate(event => (event === 'visibilitychange' ? document : window).dispatchEvent(new Event(event)), event);
      await products.waitFor();
      check(capabilities(f).length >= 2, true, event + ' revalidates existing no-store capability');
      f.state.enabled = false;
      await f.page.evaluate(event => (event === 'visibilitychange' ? document : window).dispatchEvent(new Event(event)), event);
      await products.waitFor({ state: 'hidden' });
      check(await f.page.locator('.user-pill strong').innerText(), 'QA 42', event + ' preserves the customer session');
      await f.close();
    }
    console.log(`PASS ${checks} menu scope/preselection visibility checks; ${screenshots} screenshots; mock HTTP/WS only`)
  }
} finally { await browser.close() }
