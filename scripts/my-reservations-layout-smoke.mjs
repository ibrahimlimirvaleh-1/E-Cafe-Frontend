import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { catalogFixturePage, catalogGroups } from './catalog-filters-fixtures.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const dist = path.resolve(process.env.RESERVATION_LAYOUT_DIST || 'dist')
const origin = 'http://ecafe.test'
const paginationHelpOnly = process.argv.includes('--pagination-help-only')
const customerHeaderOnly = process.argv.includes('--customer-header-only') || process.argv.includes('--reservation-header-only')
const token = `header.${Buffer.from(JSON.stringify({ userId: '42', name: 'Test', surname: 'Customer', roleId: '5',
  ...(paginationHelpOnly || customerHeaderOnly ? { sessionId: 'qa-customer-layout', sessionVersion: 1 } : {}) })).toString('base64url')}.signature`
const statuses = ['Completed', 'Completed', 'PendingPayment', 'Confirmed', 'Cancelled', 'NoShow', 'Expired', 'PaymentSubmitted', 'AwaitingPaymentInstruction', 'Seated']
const records = Array.from({ length: 51 }, (_, i) => ({
  id: 109 - i, restaurantId: 1, tableId: i + 1, restaurantName: i === 3 ? 'Dolce Vita Port Baku Neftchilar Avenue Private Dining Restaurant' : 'Dolce Vita Port Baku', tableName: `Masa-${i + 1}`,
  reservedAt: '2026-11-04T07:30:00Z', expectedArrivalAt: i === 1 ? '2026-11-04T07:45:00Z' : null,
  timeZone: 'Asia/Baku', peopleCount: 2, status: statuses[i % statuses.length], depositAmount: i === 0 ? 0 : 20,
  holdExpiresAt: [0, 2].includes(i) ? '2026-11-04T07:40:00Z' : null,
  restaurantResponseExpiresAt: i === 8 ? '2026-11-04T07:50:00Z' : null,
}))
records[10].status = 'CONFIRMED'
records[11].status = 'TƏSDİQLƏNİB'
const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  ...(paginationHelpOnly ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}) })
const errors = []
const helpViewports = [
  [320, 760, 'light', 'classic'], [390, 844, 'light', 'classic'],
  [932, 430, 'dark', 'classic'], [1440, 900, 'light', 'classic'],
  [932, 430, 'dark'], [320, 760, 'light'], [390, 844, 'light'], [393, 852, 'dark'],
  [601, 800, 'light'], [768, 1024, 'light'], [844, 390, 'dark'], [901, 430, 'light'],
  [1024, 600, 'dark'], [1366, 768, 'light'], [1440, 900, 'light'],
]

async function verifyPaginationHelp(page, state, language) {
  const route = '/reservations?restaurant=Dolce&date=2026-11-04&page=2'
  const help = page.locator('.feedback-launcher')
  const dialog = page.locator('.feedback-dialog[open]')
  const pager = page.locator('.pagination-modern')
  const size = pager.locator('.pagination-size-select')
  const shots = path.resolve(process.env.RESERVATION_PAGINATION_HELP_SHOTS || 'dist/pagination-help')
  fs.mkdirSync(shots, { recursive: true })
  for (const [width, height, theme, scrollbar = 'no-gutter'] of helpViewports) {
    const classic = scrollbar === 'classic'
    await page.setViewportSize({ width, height })
    for (const target of [route, '/', '/notifications']) {
      await page.goto(origin + target)
      await pager.waitFor()
      await help.waitFor()
      await page.addStyleTag({ content: classic
        ? 'html { overflow-y: scroll; } html::-webkit-scrollbar { width: 15px; }'
        : 'html { scrollbar-width: none; }' })
      await page.evaluate(theme => {
        document.documentElement.dataset.theme = theme
        window.scrollTo(0, document.documentElement.scrollHeight)
      }, theme)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const geometry = await pager.evaluate(nav => {
        const launcher = document.querySelector('.feedback-launcher')
        const select = nav.querySelector('.pagination-size-select')
        const helpBox = launcher.getBoundingClientRect()
        const items = [...nav.querySelectorAll('.pagination-arrow, .pagination-size-select'), launcher]
        const usable = document.documentElement.scrollWidth <= innerWidth && items.every(element => {
          const box = element.getBoundingClientRect()
          const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          const overlapsHelp = element !== launcher && box.left < helpBox.right && box.right > helpBox.left &&
            box.top < helpBox.bottom && box.bottom > helpBox.top
          return !overlapsHelp && box.width >= 44 && box.height >= 44 && (element === top || element.contains(top))
        })
        const selectBox = select.getBoundingClientRect()
        const edgeClear = [.25, .5, .75].every(position => select.contains(
          document.elementFromPoint(selectBox.right - 1, selectBox.top + selectBox.height * position),
        ))
        return { usable, edgeClear, scrollbarWidth: innerWidth - document.documentElement.clientWidth,
          gap: Math.round((helpBox.left - selectBox.right) * 100) / 100 }
      })
      const label = `${language} ${width}×${height} ${scrollbar} ${target}`
      assert.equal(geometry.scrollbarWidth, classic ? 15 : 0, `${label}: expected scrollbar gutter`)
      assert.equal(geometry.usable && geometry.edgeClear, true,
        `${label}: pager and Help must be separately hit-testable (right gap: ${geometry.gap}px)`)
      if (width === 320 || width === 390) {
        assert.ok(geometry.gap >= 8, `${label}: expected an 8px gap, got ${geometry.gap}px`)
      }
      if (width === 1440) {
        assert.equal(await pager.evaluate(nav => getComputedStyle(nav).paddingRight), '0px', 'Wide desktop needs no extra gutter')
      }
      if (target === route && language === 'az') {
        if (width === 320 || width === 390) console.log(`${label}: ${geometry.gap}px clear to the left of Help`)
        const suffix = classic ? '-classic' : ''
        await page.screenshot({ path: path.join(shots, `reservations-pager-help-${width}${suffix}.png`) })
        await help.click()
        await dialog.waitFor()
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden' })
        assert.equal(await help.evaluate(button => button === document.activeElement), true)
        const box = await size.boundingBox()
        const x = box.x + box.width - 1, y = box.y + box.height / 2
        if (!classic && width <= 1024) await page.touchscreen.tap(x, y)
        else await page.mouse.click(x, y)
        assert.equal(await dialog.count(), 0, 'A pointer click on the page-size selector must not open Help')
        assert.equal(await size.evaluate(select => select === document.activeElement), true, 'The selector receives focus from its right edge')
        await size.selectOption('20')
        await page.waitForURL(origin + '/reservations?restaurant=Dolce&date=2026-11-04&pageSize=20')
        await pager.waitFor({ state: 'visible' })
        assert.equal(await size.inputValue(), '20')
        assert.equal(state.queries.at(-1).PageNumber, '1')
        assert.equal(state.queries.at(-1).PageSize, '20')
        assert.equal(state.queries.at(-1).RestaurantName, 'Dolce')
        assert.match(state.queries.at(-1).ReservedDate, /^2026-11-04/)
      }
    }
  }
}

async function verifyCustomerHeader(page, language) {
  const header = page.locator('.site-topbar')
  const nav = header.locator('.site-nav')
  const toggle = header.locator('.booking-nav-toggle')
  const paths = ['/', '/reservations', '/orders', '/mobile-app']
  const shots = path.resolve(process.env.CUSTOMER_HEADER_SHOTS || 'dist/customer-header')
  fs.mkdirSync(shots, { recursive: true })
  for (const [width, height, theme] of [[1440, 900, 'light'], [320, 760, 'light'], [390, 844, 'light'], [393, 852, 'dark']]) {
    await page.setViewportSize({ width, height })
    await page.goto(origin)
    await nav.waitFor({ state: 'attached' })
    await page.evaluate(theme => { document.documentElement.dataset.theme = theme }, theme)
    const mobile = width <= 520
    const label = `${language}, ${width}px`
    const collapsedHeight = (await header.boundingBox()).height
    assert.equal(await nav.isVisible(), !mobile, `${label}: initial customer navigation visibility`)
    if (mobile) {
      await page.locator('.restaurant-grid .restaurant-card').first().waitFor()
      if (language === 'az') await page.screenshot({ path: path.join(shots, `catalog-header-${width}.png`) })
    }
    for (const pathname of [...paths.slice(1), paths[0]]) {
      if (mobile) {
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false', label)
        await toggle.press('Enter')
        await nav.waitFor()
        assert.equal(await toggle.getAttribute('aria-controls'), await nav.getAttribute('id'))
        assert.deepEqual(await nav.locator('a').evaluateAll(links => links.map(link => link.pathname)), paths)
        assert.equal(await nav.locator('a').evaluateAll(links => links.every(link => {
          const rect = link.getBoundingClientRect()
          return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth && link.scrollWidth <= link.clientWidth
        })), true)
        await page.keyboard.press('Tab')
        assert.equal(await nav.locator('a').first().evaluate(link => link === document.activeElement), true)
        if (language === 'az' && width === 390 && pathname === '/orders') {
          await header.screenshot({ path: path.join(shots, 'mobile-menu-open-390.png') })
        }
      }
      const link = nav.locator(`a[href="${pathname}"]`)
      if (mobile) await page.evaluate(pathname => {
        let expandedOnArrival = false
        const observer = new MutationObserver(() => {
          const activeLink = document.querySelector('.site-topbar .site-nav a[aria-current="page"]')
          const nav = activeLink?.closest('nav')
          if (activeLink?.pathname === pathname && nav?.getClientRects().length) expandedOnArrival = true
        })
        observer.observe(document.querySelector('.site-topbar'), {
          subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'data-mobile-nav-open'],
        })
        window.readCustomerHeaderProbe = () => { observer.disconnect(); return expandedOnArrival }
      }, pathname)
      await link.click()
      await page.waitForURL(origin + pathname)
      await page.locator(`.site-nav a[href="${pathname}"][aria-current="page"]`).waitFor({ state: 'attached' })
      assert.equal(await nav.isVisible(), !mobile, `${label}: menu state on ${pathname}`)
      if (mobile) {
        assert.equal(await page.evaluate(() => window.readCustomerHeaderProbe()), false, `${label}: no open-menu flash on ${pathname}`)
      }
      assert.equal(await toggle.isVisible(), mobile, label)
      assert.equal((await header.boundingBox()).height, collapsedHeight, `${label}: same header height on ${pathname}`)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label)
      if (pathname === '/reservations' && language === 'az' && mobile) {
        await page.locator('.my-reservation-row').first().waitFor()
        await page.screenshot({ path: path.join(shots, `my-reservations-header-${width}.png`) })
      }
      if (!mobile) {
        await header.locator('.brand').focus()
        for (const target of paths) {
          await page.keyboard.press('Tab')
          assert.equal(await nav.locator(`a[href="${target}"]`).evaluate(element => element === document.activeElement), true, label)
        }
        if (language === 'az') {
          const bounds = await header.boundingBox()
          console.log(`Desktop ${pathname}: ${bounds.width}x${bounds.height}px`)
        }
      }
    }
    if (mobile) {
      await toggle.press('Enter')
      await nav.waitFor()
      await page.keyboard.press('Escape')
      await nav.waitFor({ state: 'hidden' })
      assert.equal(await toggle.evaluate(button => button === document.activeElement), true)
    }
    if (language === 'az' && (width === 320 || width === 390)) {
      for (const target of ['/restaurants/1', '/restaurants/1/reserve', '/confirmation?reservationId=106', '/notifications', '/account', '/requests']) {
        await page.goto(origin + target)
        await toggle.waitFor()
        assert.equal(await nav.isVisible(), false, `${label}: ${target} starts collapsed`)
        assert.equal((await header.boundingBox()).height, collapsedHeight, `${label}: shared header on ${target}`)
      }
    }
  }
}

try {
  for (const language of ['az', 'en', 'ru']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles', hasTouch: paginationHelpOnly || customerHeaderOnly })
    await context.addInitScript(language => localStorage.setItem('ecafe.language', language), language)
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    const row = id => page.locator(`.my-reservation-row[href$="reservationId=${id}"]`)
    const selected = id => url => url.pathname === '/reservations' && url.searchParams.get('reservationId') === String(id)
    const messages = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))
    page.on('pageerror', error => errors.push(error.message))
    const state = { queries: [], delay: 250, failRead: false }
    await page.route(`${origin}/**`, async route => {
      const url = new URL(route.request().url())
      const pathname = url.pathname
      if (pathname.startsWith('/api/v1/')) {
        if (pathname === '/api/v1/user/refresh') return json(route, { accessToken: token })
        if (pathname === '/api/v1/profile') return json(route, { userId: '42', name: 'Test', surname: 'Customer', roleId: 5, isActive: true })
        if (pathname === '/api/v1/localization/preference') return json(route, { language })
        if (pathname.includes('/localization/dictionaries/')) return json(route, { language, version: 'v1', fallbackLanguage: 'az', messages: {} })
        if (paginationHelpOnly || customerHeaderOnly) {
          if (pathname === '/api/v1/feedback/capabilities') return json(route, { audience: 'customer', restaurantId: null, canCreate: true, canRead: true, maximumRequestBytes: 16384, pageSize: 20, image: null })
          if (pathname === '/api/v1/public/restaurants/groups') return json(route, catalogGroups)
          if (pathname === '/api/v1/public/restaurants') {
            const catalog = catalogFixturePage(url.searchParams)
            return json(route, { ...catalog, items: catalog.items.map(item => ({ ...item, imageUrls: [] })) })
          }
          if (pathname === '/api/v1/notifications/paged') {
            const size = Number(url.searchParams.get('PageSize') || 20)
            return json(route, { items: records.slice(0, size).map(({ id }) => ({ id: String(id), title: 'QA notification', message: 'QA', typeId: 1, typeName: 'Test', isRead: true, createdAt: '2026-11-04T07:30:00Z' })), totalCount: records.length, pageIndex: 1, totalPages: Math.ceil(records.length / size), hasNextPage: true, hasPreviousPage: false })
          }
        }
        if (pathname === '/api/v1/public/reservations/my') {
          state.queries.push(Object.fromEntries(url.searchParams))
          await new Promise(resolve => setTimeout(resolve, state.delay))
          if (state.failRead) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Test connection error' }) })
          const index = Number(url.searchParams.get('PageNumber') || 1)
          const size = Number(url.searchParams.get('PageSize') || 10)
          const query = (url.searchParams.get('RestaurantName') || '').toLowerCase()
          const date = url.searchParams.get('ReservedDate')?.slice(0, 10)
          const filtered = records.filter(record => record.restaurantName.toLowerCase().includes(query) && (!date || date === record.reservedAt.slice(0, 10)))
          return json(route, { items: filtered.slice((index - 1) * size, index * size), totalCount: filtered.length, pageIndex: index, totalPages: Math.max(1, Math.ceil(filtered.length / size)), hasNextPage: index * size < filtered.length, hasPreviousPage: index > 1 })
        }
        const detail = pathname.match(/^\/api\/v1\/public\/reservations\/(\d+)$/)
        if (detail) return json(route, { ...records.find(record => record.id === Number(detail[1])), statusId: 1004 })
        if (pathname.endsWith('/history')) return json(route, { items: [] })
        if (pathname.endsWith('/refund') || pathname.endsWith('/schedule-offer')) return json(route, null)
        if (/preselection|late-arrival|schedule-offer|arrival-offer|order-conversion/.test(pathname)) {
          return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'NotFound' }) })
        }
        if (pathname.endsWith('/notifications')) return json(route, { items: [], totalCount: 0 })
        if (pathname.endsWith('/unread-count')) return json(route, { count: 0 })
        return json(route, {})
      }
      const file = path.join(dist, pathname === '/' || !path.extname(pathname) ? 'index.html' : pathname.slice(1))
      if (!file.startsWith(dist) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
      return route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream' })
    })
    if (paginationHelpOnly || customerHeaderOnly) {
      if (paginationHelpOnly) await verifyPaginationHelp(page, state, language)
      else await verifyCustomerHeader(page, language)
      await context.close()
      continue
    }
    await page.goto(`${origin}/reservations`)
    await page.locator('.my-reservation-row').first().waitFor()
    assert.equal(await page.locator('.my-reservation-row').count(), 10)
    const completed = row(109)
    assert.equal(await completed.locator('.my-reservation-deadline').count(), 0)
    assert.equal(await completed.locator('time').count(), 1)
    assert.match(await completed.locator('time').innerText(), /11:30/)
    const adjusted = row(108)
    assert.match(await adjusted.locator('time').innerText(), /11:45/)
    assert.equal(await page.locator('.my-reservation-deadline').count(), 2)
    assert.equal(await page.locator('.my-reservation-row').first().getAttribute('href'), '/reservations?reservationId=109')
    for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 414, height: 896 }, { width: 393, height: 852 }, { width: 390, height: 844 }, { width: 375, height: 812 }, { width: 320, height: 740 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport)
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${language} ${viewport.width} ${theme}: no horizontal overflow`)
        for (const target of ['.my-reservations-refresh', '.my-reservation-row', '.pagination-arrow', '.pagination-size-select']) {
          const box = await page.locator(target).first().boundingBox()
          assert.ok(box.width >= 44 && box.height >= 44)
        }
        const card = await completed.boundingBox()
        if (viewport.width >= 1000) assert.ok(card.height < 100, `Compact desktop row: ${card.height}`)
        assert.equal(await page.locator('#my-reservations-restaurant-name').isVisible(), true)
        assert.equal(await page.locator('input[type="date"]').isVisible(), true)
        const pagerWidth = await page.locator('.pagination-row').evaluate(pager => pager.clientWidth)
        assert.equal(await page.locator('.pagination-position[aria-current="page"]').isVisible(), pagerWidth <= 690)
        assert.equal(await page.locator('.pagination-summary').innerText(), messages['ui.pagination.range'].replace('{{start}}', '1').replace('{{end}}', '10').replace('{{total}}', '51'))
        if (language === 'az' || [320, 393, 1440].includes(viewport.width)) await page.screenshot({ path: path.join(dist, `my-reservations-${language}-${viewport.width}-${theme}.png`), fullPage: true })
        if (viewport.width === 390 || viewport.width === 1440) await page.screenshot({ path: path.join(dist, `my-reservations-viewport-${language}-${viewport.width}-${theme}.png`) })
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await completed.evaluate(node => { node.dataset.identity = 'stable' })
    state.delay = 450
    const listRead = response => new URL(response.url()).pathname === '/api/v1/public/reservations/my'
    const refreshed = page.waitForResponse(response => listRead(response) && response.ok())
    await page.locator('.my-reservations-refresh').click()
    assert.equal(await completed.getAttribute('data-identity'), 'stable')
    assert.equal(await page.locator('.my-reservations-loading').count(), 0)
    await refreshed
    await page.waitForFunction(() => !document.querySelector('.my-reservations-refresh').disabled)
    assert.equal(await completed.getAttribute('data-identity'), 'stable')
    state.failRead = true
    const failed = page.waitForResponse(response => listRead(response) && response.status() === 503)
    await page.locator('.my-reservations-refresh').click()
    await failed
    await page.getByText('Test connection error', { exact: true }).waitFor()
    assert.equal(await page.locator('.my-reservation-row').count(), 10)
    state.failRead = false
    await page.locator('.my-reservations-refresh').click()
    await page.waitForFunction(() => !document.querySelector('.my-reservations-refresh').disabled)
    await page.locator('.pagination-page').filter({ hasText: /^2$/ }).click()
    await page.waitForFunction(() => document.querySelector('.pagination-page[aria-current="page"]')?.textContent === '2')
    assert.equal(state.queries.at(-1).PageNumber, '2')
    await page.locator('#my-reservations-restaurant-name').fill('NeFtChIlAr')
    await page.waitForFunction(() => document.querySelectorAll('.my-reservation-row').length === 1)
    assert.equal(await page.locator('.pagination-arrow').count(), 0)
    assert.equal(await page.locator('.pagination-size-select').isVisible(), true)
    assert.equal(state.queries.at(-1).RestaurantName, 'NeFtChIlAr')
    assert.equal(state.queries.at(-1).PageNumber, '1')
    await page.locator('input[type="date"]').fill('2026-11-05')
    await page.locator('.reservation-empty-state').waitFor()
    assert.equal(await page.locator('.pagination-row').count(), 0)
    assert.match(state.queries.at(-1).ReservedDate, /^2026-11-05/)
    await page.locator('.my-reservations-clear').click()
    await page.waitForFunction(() => document.querySelectorAll('.my-reservation-row').length === 10)
    await page.locator('.pagination-size-select').selectOption('20')
    await page.waitForFunction(() => document.querySelectorAll('.my-reservation-row').length === 20)
    assert.equal(state.queries.at(-1).PageSize, '20')
    assert.equal(state.queries.at(-1).PageNumber, '1')
    for (const id of [99, 98]) {
      const card = row(id)
      assert.equal(await card.locator('.ui-badge-success').count(), 1)
      assert.doesNotMatch(await card.locator('.ui-badge').innerText(), /CONFIRMED|TƏSDİQLƏNİB/)
    }
    const pending = row(101)
    await pending.click()
    await page.waitForURL(selected(101))
    const header = page.locator('.customer-reservation-context')
    const history = page.locator('.customer-reservation-history')
    await header.getByText(messages['ui.bookingJourney.waitForRestaurant'], { exact: true }).waitFor()
    assert.equal(await pending.getAttribute('aria-current'), 'true')
    assert.equal(await page.locator('.pagination-position').isVisible(), true, 'A narrow list gets the compact pager even on desktop')
    assert.equal(await header.locator('.ui-badge').textContent(), messages['ui.status.restaurantResponse'])
    assert.equal(await header.getByText(messages['ui.bookingJourney.arriveAtTime']).count(), 0)
    assert.match(await header.locator('time').innerText(), /11:30/)
    assert.equal(await header.getByText('20.00 AZN', { exact: true }).count(), 1)
    assert.equal(await history.getAttribute('open'), null)
    await history.locator('summary').press('Enter')
    assert.equal(await history.locator('.reservation-history-panel').isVisible(), true)
    await header.locator('h2').waitFor()
    await adjusted.click()
    await page.waitForURL(selected(108))
    await header.getByText(messages['ui.customerPreselection.reservationTitle'].replace('{{id}}', '108'), { exact: true }).waitFor()
    assert.match(await header.locator('time').innerText(), /11:45/)
    await page.locator('.customer-reservation-details:not(.customer-reservation-history) > summary').click()
    assert.match(await page.locator('.reservation-confirmation-details').innerText(), /11:30/)
    await page.goBack()
    await page.waitForURL(selected(101))
    await header.getByText(messages['ui.bookingJourney.waitForRestaurant'], { exact: true }).waitFor()
    for (const width of [320, 390, 393, 768]) {
      await page.setViewportSize({ width, height: width === 393 ? 852 : 844 })
      const listRoute = '/reservations?restaurant=Dolce&date=2026-11-04&pageSize=20'
      await page.goto(origin + listRoute)
      const pages = page.locator('.pagination-position[aria-current="page"]')
      await pages.waitFor({ state: 'attached' })
      assert.equal(await page.locator('.pagination-arrow').first().isDisabled(), true)
      const nextPage = page.locator('.pagination-arrow').last()
      await nextPage.press('Enter')
      await page.waitForFunction(text => document.querySelector('.pagination-position[aria-current="page"]')?.textContent.trim() === text,
        messages['ui.pagination.position'].replace('{{page}}', '2').replace('{{total}}', '3'))
      const restored = origin + listRoute + '&page=2'
      assert.equal(page.url(), restored)
      assert.equal(state.queries.at(-1).PageNumber, '2')
      assert.equal(state.queries.at(-1).PageSize, '20')
      assert.equal(state.queries.at(-1).RestaurantName, 'Dolce')
      assert.equal(await nextPage.evaluate(button => button === document.activeElement), true, 'Keyboard focus survives a new results request')
      assert.equal(await page.locator('.pagination-summary').innerText(), messages['ui.pagination.range'].replace('{{start}}', '21').replace('{{end}}', '40').replace('{{total}}', '51'))
      if (language === 'az') await page.locator('.pagination-row').screenshot({ path: path.join(dist, `reservations-pager-${width}.png`) })
      await row(89).click()
      await page.waitForURL('**/confirmation?reservationId=89')
      await header.waitFor()
      await page.waitForFunction(() => document.activeElement === document.querySelector('.customer-reservation-context h1'))
      assert.equal(await page.locator('.my-reservation-selected, .my-reservation-row').count(), 0)
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => { document.documentElement.dataset.theme = theme; window.scrollTo(0, 0) }, theme)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        assert.equal(await header.evaluate(el => el.scrollWidth <= el.clientWidth), true)
        if (language === 'az') await page.screenshot({ path: path.join(dist, `reservation-standalone-${width}-${theme}.png`) })
      }
      await page.goBack()
      await page.waitForURL(restored)
      await row(89).waitFor()
      assert.equal(await page.locator('#my-reservations-restaurant-name').inputValue(), 'Dolce')
      assert.equal(await page.locator('input[type="date"]').inputValue(), '2026-11-04')
      assert.equal(await page.locator('.pagination-size-select').inputValue(), '20')
      await row(89).click()
      await page.locator('.customer-reservation-back').click()
      await page.waitForURL(restored)
      await row(89).waitFor()
      if (width === 393) {
        await page.goto(restored + '&reservationId=89')
        await page.waitForURL('**/confirmation?reservationId=89')
        await page.locator('.customer-reservation-back').click()
        await page.waitForURL(restored)
      }
    }
    await page.goto(`${origin}/confirmation?reservationId=106`)
    await header.getByText(messages['ui.bookingJourney.arriveAtTime'], { exact: true }).waitFor()
    assert.equal(await header.locator('.ui-badge').textContent(), messages['ui.status.confirmed'])
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme)
        assert.equal(await header.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth), true)
        if (language === 'az') await header.screenshot({ path: path.join(dist, `reservation-detail-${width}-${theme}.png`) })
      }
    }
    await context.close()
  }
  assert.deepEqual(errors, [])
  if (paginationHelpOnly) {
    console.log(`Pagination Help clearance passed: ${helpViewports.length} viewports across three pages and three locales, real pointer hit tests, Help dialog and reservation page-size reset with filters preserved`)
  } else if (customerHeaderOnly) {
    console.log('Customer header passed: 48 primary route/viewport/locale combinations and 12 secondary route checks')
  } else {
    console.log('My reservations layout smoke passed: AZ/EN/RU, eight viewports, both themes, desktop detail, mobile deep links and restored list, pagination, filters, status, empty/error states and silent refresh')
  }
} finally { await browser.close() }
