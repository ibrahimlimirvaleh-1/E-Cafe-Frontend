import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'
import { catalogRestaurants } from './catalog-filters-fixtures.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
const origin = 'http://127.0.0.1:59989'
const dist = path.resolve('dist')
const output = path.resolve(process.env.PACKAGE_CATALOG_PROOF || 'node_modules/.tmp/package-catalog-proof')
const csp = fs.readFileSync('nginx.prod.conf', 'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1]
const salesRoute = '/restoranlar-ucun'
const catalogRoute = '/restoranlar-ucun/paketler'
const apiAdmin = '/api/v1/admin/packages'
const apiPublic = '/api/v1/public/packages'
const createContract = '/api/v1/admin/restaurants/1/contracts'
const contractView = '/api/v1/files/77/view'
const contractDownload = '/api/v1/files/77/download'
const version = (id, number, modules, monthlyPrice = 49.25) => ({ id, version: number, modules, monthlyPrice, publishedAt: '2026-12-05T10:00:00Z' })
const translations = Object.fromEntries(['az', 'en', 'ru'].map(language => [language, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))]))
let checks = 0
const screenshots = []
const qrScreenshots = []
const check = (value, message) => { assert.ok(value, message); checks++ }
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
fs.mkdirSync(output, { recursive: true })

function createOriginalPdf() {
  const stream = 'BT /F1 20 Tf 48 180 Td (Original contract fixture) Tj ET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 240] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const references = objects.map((object, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return `${String(offset).padStart(10, '0')} 00000 n \n`
  })
  return Buffer.from(`${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${references.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`)
}

const originalPdf = createOriginalPdf()

function initialPackages() {
  const first = version(101, 1, ['orders'])
  const second = version(201, 1, ['orders', 'kitchen', 'reports'])
  return [
    { id: 1, name: 'Terrace', internalDescription: 'Internal dispatch notes', revision: 2, isComingSoon: false, isArchived: false, draftModules: first.modules, draftMonthlyPrice: first.monthlyPrice, currentVersion: first, versions: [first] },
    { id: 2, name: 'Service', internalDescription: null, revision: 2, isComingSoon: false, isArchived: false, draftModules: second.modules, draftMonthlyPrice: second.monthlyPrice, currentVersion: second, versions: [second] },
    { id: 3, name: 'Management preview', internalDescription: 'Never public', revision: 1, isComingSoon: true, isArchived: false, draftModules: [], currentVersion: null, versions: [] },
  ]
}

const fixtureQuote = (state, price, captureFee = 0) => {
  const packageFee = state.packageFee ?? 131.25
  return { monthlyPrice: price, packageFee, panoramaCaptureFee: captureFee, total: Number((packageFee + captureFee).toFixed(2)) }
}

function defer() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

async function setup({ role = 0, width = 1440, language = 'en', theme = 'light', siteOrigin = origin, holiday = false, catalogSample = false } = {}) {
  const fixture = panoramaFixture(role, language)
  const state = { packages: initialPackages(), requests: [], errors: [], contracts: [], publicResponse: null }
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 960 }, hasTouch: width < 600, colorScheme: theme })
  await context.addInitScript(({ role, theme, language }) => {
    localStorage.setItem('ecafe.language', language)
    localStorage.setItem('ecafe.theme', theme)
    if (role === 2) localStorage.setItem('ecafe.activeProfile.42', '1:2')
  }, { role, theme, language })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', error => state.errors.push(error.message))
  await page.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(message => {
    if (String(message).includes('"protocol"')) socket.send('{}\x1e')
  }))
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method()
    if (url.origin !== siteOrigin) return route.abort()
    const pathname = url.pathname
    const body = request.postData() || ''
    const payload = body ? JSON.parse(body) : null
    if (pathname.startsWith('/api/v1/')) state.requests.push({ pathname, method, payload, headers: request.headers() })
    const json = (data, status = 200) => route.fulfill({ status, json: { success: true, statusCode: status, message: '', data } })
    const fail = (status, code) => route.fulfill({ status, json: { code, message: 'Synthetic error' } })
    if (pathname === '/hubs/user-events/negotiate') return route.fulfill({ json: {
      negotiateVersion: 1, connectionId: 'packages', connectionToken: 'packages', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }],
    } })
    if (pathname === apiPublic && method === 'GET') {
      if (state.publicResponse === 'fail') return fail(500, 'FixtureUnavailable')
      if (state.publicResponse === 'invalid') return json({ packages: [] })
      return json(state.packages.filter(pack => !pack.isArchived && !pack.isComingSoon && pack.currentVersion)
        .map(({ id, name, currentVersion }) => ({ id, name, currentVersion })))
    }
    if (pathname === apiAdmin || pathname.startsWith(apiAdmin + '/')) {
      if (role !== 1) return fail(403, 'AccessDenied')
      if (pathname === apiAdmin && method === 'GET') return json(state.packages.map(({ versions, ...pack }) => ({ ...pack, versions: null })))
      if (pathname === apiAdmin && method === 'POST') {
        const pack = { id: state.packages.length + 1, name: payload.name, internalDescription: payload.internalDescription,
          revision: 1, isComingSoon: payload.isComingSoon, isArchived: false, draftModules: payload.modules,
          draftMonthlyPrice: payload.monthlyPrice ?? null, currentVersion: null, versions: [] }
        state.packages.push(pack)
        return json(pack)
      }
      const [, id, action] = pathname.slice(apiAdmin.length).split('/')
      const pack = state.packages.find(item => item.id === Number(id))
      if (!pack) return fail(404, 'PackageNotFound')
      if (method === 'GET' && !action) return json(pack)
      if (pack.revision !== payload.expectedRevision) return fail(409, 'PackageChanged')
      if (pack.isArchived) return fail(409, 'PackageVersionUnavailable')
      if (action === 'metadata') Object.assign(pack, { name: payload.name, internalDescription: payload.internalDescription })
      else if (action === 'draft') {
        pack.draftModules = payload.modules
        if (payload.monthlyPrice !== undefined) pack.draftMonthlyPrice = payload.monthlyPrice
      }
      else if (action === 'publish') {
        if (pack.isComingSoon) return fail(409, 'PackageVersionUnavailable')
        if (!pack.draftMonthlyPrice) return fail(409, 'PackageMonthlyPriceRequired')
        const number = (pack.currentVersion?.version ?? 0) + 1
        pack.currentVersion = version(pack.id * 100 + number, number, pack.draftModules, pack.draftMonthlyPrice)
        pack.versions.unshift(pack.currentVersion)
      } else if (action === 'archive') pack.isArchived = true
      else return fail(404, 'PackageNotFound')
      pack.revision++
      return json(pack)
    }
    if (pathname === '/api/v1/public/restaurants' && method === 'GET') {
      const items = catalogSample ? [{ ...catalogRestaurants[0], imageUrls: ['/package-restaurant.webp'] }] : []
      return json({ items, pageIndex: 1, totalPages: items.length, totalCount: items.length, hasPreviousPage: false, hasNextPage: false })
    }
    if (pathname === '/api/v1/public/restaurants/groups' && method === 'GET') return json([])
    if (pathname === '/api/v1/public/appearance/holiday' && method === 'GET' && holiday) {
      if (state.holdHoliday) {
        state.holdHoliday.started.resolve()
        await state.holdHoliday.release.promise
      }
      return json({ enabled: true, presetKey: 'newyear', revision: 1, freshness: 'current' })
    }
    if (pathname === '/api/v1/restaurants/getAll') return json([{ id: 1, name: 'Fixture restaurant 1', isActive: true, hasActiveContract: true }])
    if (/^\/api\/v1\/restaurants\/\d+\/contracts$/.test(pathname)) return json(pathname.includes('/1/') ? state.contracts : [])
    if (pathname === contractView || pathname === contractDownload) {
      if (method !== 'GET' || ![1, 2].includes(role)) return fail(403, 'AccessDenied')
      if (pathname === contractView && state.previewGate) {
        state.previewGate.started.resolve()
        await state.previewGate.release.promise
      }
      if (pathname === contractView && state.previewError) return fail(503, 'FixtureUnavailable')
      return route.fulfill({ contentType: 'application/pdf', body: originalPdf })
    }
    if (pathname === createContract + '/quote' && method === 'POST') {
      if (role !== 1) return fail(403, 'AccessDenied')
      const old = payload.contractId ? state.contracts.find(contract => contract.id === payload.contractId) : null
      const current = old?.package ?? state.packages.find(pack => !pack.isArchived && !pack.isComingSoon && pack.currentVersion?.id === payload.packageVersionId)?.currentVersion
      if (!current) return fail(409, 'PackageVersionUnavailable')
      if (!current.monthlyPrice) return fail(409, 'PackageMonthlyPriceRequired')
      const pricing = fixtureQuote(state, current.monthlyPrice, payload.panoramaCaptureFee ?? old?.pricing?.panoramaCaptureFee)
      if (state.holdQuote) {
        const hold = state.holdQuote
        state.holdQuote = null
        hold.started.resolve()
        await hold.release.promise
        try { return await json(pricing) } catch { return }
        finally { hold.finished.resolve() }
      }
      if (state.invalidQuote) { state.invalidQuote = false; return json({ ...pricing, total: -1 }) }
      return json(pricing)
    }
    if (pathname === createContract && method === 'POST') {
      if (role !== 1) return fail(403, 'AccessDenied')
      if (state.staleName) { state.staleName = false; return fail(409, 'PackageChanged') }
      const current = state.packages.find(pack => !pack.isArchived && !pack.isComingSoon && pack.currentVersion?.id === payload.packageVersionId)
      if (!current) return fail(409, 'PackageVersionUnavailable')
      if (state.reprice) { state.reprice = false; state.packageFee = 147.50 }
      const pricing = fixtureQuote(state, current.currentVersion.monthlyPrice, payload.panoramaCaptureFee)
      if (payload.expectedTotal !== pricing.total || payload.amount !== pricing.total) return fail(409, 'ContractPricingChanged')
      state.contracts.push({
        ...payload, id: 21, contractNumber: 'Fixture-21', restaurantId: 1, status: 'Draft', pricing,
        package: { id: current.id, versionId: current.currentVersion.id, version: current.currentVersion.version, name: current.name,
          modules: current.currentVersion.modules, monthlyPrice: current.currentVersion.monthlyPrice },
      })
      return json(21)
    }
    if (method === 'PUT' && pathname.startsWith(createContract + '/')) {
      if (role !== 1) return fail(403, 'AccessDenied')
      const record = state.contracts.find(contract => contract.id === Number(pathname.split('/').at(-1)))
      if (!record) return fail(404, 'ContractNotFound')
      if (record.pricing) {
        const pricing = fixtureQuote(state, record.package.monthlyPrice, payload.panoramaCaptureFee ?? record.pricing.panoramaCaptureFee)
        if (payload.expectedTotal !== pricing.total) return fail(409, 'ContractPricingChanged')
        record.pricing = pricing
      }
      Object.assign(record, { startDate: payload.startDate, endDate: payload.endDate, amount: payload.amount })
      return json(null)
    }
    if (pathname === '/api/v1/restaurants/1/contracts/21/approve' && method === 'POST') {
      if (role !== 2) return fail(403, 'AccessDenied')
      Object.assign(state.contracts[0], { status: 'OwnerApproved', availableActions: [] })
      return json(null)
    }
    const inApp = await fixture.respond({ url: url.href, method, body, headers: request.headers() })
    if (inApp?.abort) return route.abort()
    if (inApp) return route.fulfill(inApp)
    const file = path.resolve(dist, path.extname(pathname) ? pathname.slice(1) : 'index.html')
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.abort()
    return route.fulfill({ path: file, headers: csp && path.extname(file) === '.html' ? { 'content-security-policy': csp } : {} })
  })
  return {
    page, state, t: key => translations[language][`ui.packageCatalog.${key}`],
    open: route => page.goto(siteOrigin + route),
    close: async () => { same(state.errors, [], 'No browser exceptions'); await context.close() },
  }
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(output, name), fullPage: true, animations: 'disabled' })
  screenshots.push(name)
}

async function assertWidth(page) {
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No viewport overflow')
}

const pkgButton = (page, name) => page.getByRole('button', { name, exact: true })
const contractFields = page => page.locator('.contract-form-page form')

async function verifyContractPreview({ width, theme, role = 2, checkFailure = false }) {
  const { page, state, open, close } = await setup({ role, width, theme, language: 'az' })
  try {
    state.contracts.push({
      id: 21, restaurantId: 1, contractNumber: 'Fixture-21', status: 'Active', amount: 95,
      fileId: 77, fileName: 'original-contract.pdf', fileUrl: contractView, fileDownloadUrl: contractDownload,
    })
    await open('/admin/contracts/21?restaurantId=1')
    const preview = page.locator('.contract-preview-panel')
    const openButton = page.locator('.contract-preview-action')
    const downloadButton = page.locator('.contract-file-actions button').last()
    await downloadButton.waitFor()
    same(await preview.count(), 0, 'Preview and brand are not mounted before opening')
    if (width < 600) {
      check(!(await openButton.isVisible()), 'Initial mobile view keeps the existing download-only entry')
      check(await downloadButton.isVisible(), 'Mobile can download without opening the PDF')
      await page.setViewportSize({ width: 1440, height: 844 })
    }
    await openButton.waitFor()
    if (checkFailure) {
      state.previewGate = { started: defer(), release: defer() }
      state.previewError = true
      await openButton.click()
      await state.previewGate.started.promise
      try {
        check(await openButton.isDisabled(), 'Opening a PDF keeps the loading guard')
        same(await preview.count(), 0, 'No header appears while the document is still loading')
      } finally {
        state.previewGate.release.resolve()
      }
      await page.locator('.contract-detail-panel [role="alert"]').waitFor()
      same(await preview.count(), 0, 'A failed read does not create a branded PDF preview')
      check(await openButton.isEnabled(), 'Existing error state permits a fresh preview request')
      state.previewError = false
    }
    await openButton.press('Enter')
    const iframe = preview.locator('iframe')
    await iframe.waitFor()
    if (width < 600) await page.setViewportSize({ width, height: 844 })
    const brand = preview.locator('.brand')
    const logo = brand.locator(`img.brand-icon-${theme}`)
    await logo.waitFor()
    await page.waitForFunction(() => [...document.querySelectorAll('.contract-preview-header img')].some(img => img.naturalWidth > 0 && img.getClientRects().length > 0))
    same(await brand.count(), 1, 'The preview contains one shared ECafe brand')
    check(await brand.locator('a, button, [tabindex]').count() === 0, 'Brand adds no keyboard stop')
    same(await logo.getAttribute('src'), `/brand/ecafe-mark-${theme}-v9.svg`, 'The existing theme-specific ECafe mark is used')
    check(!(await brand.locator(`img.brand-icon-${theme === 'light' ? 'dark' : 'light'}`).isVisible()), 'The opposite theme mark is hidden')
    const [markBounds, frameBounds] = await Promise.all([logo.boundingBox(), iframe.boundingBox()])
    check(markBounds.x >= 0 && markBounds.x + markBounds.width <= width && markBounds.y + markBounds.height <= frameBounds.y, 'The mark fits above the native PDF frame')
    check(frameBounds.x >= 0 && frameBounds.x + frameBounds.width <= width + 1, 'The native PDF frame fits the viewport')
    await assertWidth(page)
    const iframeBytes = await iframe.evaluate(async frame => {
      const original = await fetch(frame.src)
      return { type: original.headers.get('content-type'), bytes: [...new Uint8Array(await original.arrayBuffer())] }
    })
    same(iframeBytes, { type: 'application/pdf', bytes: [...originalPdf] }, 'The native iframe opens precisely the original PDF')
    await screenshot(page, `contract-preview-${width}-${theme}.png`)
    await preview.getByRole('button').press('Enter')
    await preview.waitFor({ state: 'detached' })
    check(await downloadButton.isEnabled(), 'Keyboard close keeps the original download action available')
    const downloadPromise = page.waitForEvent('download')
    await downloadButton.press('Enter')
    const download = await downloadPromise
    same(download.suggestedFilename(), 'original-contract.pdf', 'The download keeps the original filename')
    same(fs.readFileSync(await download.path()), originalPdf, 'The download contains the identical original PDF bytes')
    const fileReads = state.requests.filter(request => request.pathname.startsWith('/api/v1/files/'))
    same(fileReads.map(request => [request.method, request.pathname]), [
      ...Array(checkFailure ? 2 : 1).fill(['GET', contractView]), ['GET', contractDownload],
    ], 'Only the existing view and download paths are used')
    check(fileReads.every(request => request.headers.authorization?.startsWith('Bearer ')), 'Existing protected file requests still carry auth')
    if (role === 2) {
      check(fileReads.every(({ headers }) => headers['x-active-restaurant-id'] === '1' && headers['x-active-role-id'] === '2'), 'Existing owner profile headers remain scoped to the restaurant')
    }
  } finally {
    await close()
  }
}

async function verifyCatalogNavigation({ role, width, language, theme, holiday = false }) {
  const { page, state, open, close } = await setup({ role, width, language, theme, holiday, catalogSample: true })
  const customer = role === 5
  const compact = width <= 520
  const copy = translations[language]
  const topbar = page.locator(customer ? '.site-topbar--customer-catalog' : '.site-topbar--guest-catalog')
  const nav = topbar.locator('.site-nav')
  const parent = compact ? page.locator('.catalog-heading') : customer ? nav : topbar.locator('.site-catalog-brand')
  const link = parent.getByRole('link', { name: copy['ui.restaurantSales.software'], exact: true })
  const allMatching = page.getByRole('link', { name: copy['ui.restaurantSales.software'], exact: true })
  const holdHoliday = holiday ? { started: defer(), release: defer() } : null
  state.holdHoliday = holdHoliday
  await open('/')
  await link.waitFor()
  if (holdHoliday) {
    await holdHoliday.started.promise
    await link.focus()
    holdHoliday.release.resolve()
    await page.locator('.holiday-hero[data-holiday="newyear"]').waitFor()
    check(await link.evaluate(anchor => document.activeElement === anchor), 'A late seasonal banner does not steal the mobile sales link focus')
  }
  await page.locator('.restaurant-card').waitFor()
  same(await allMatching.count(), 1, 'Only one top sales link is accessible')
  same(await link.getAttribute('href'), salesRoute, 'Top and footer links target the existing public sales route')
  same(await page.locator('main footer').getByRole('link', { name: copy['ui.restaurantSales.forRestaurants'], exact: true }).getAttribute('href'), salesRoute, 'The old footer copy and destination stay intact')
  const bounds = await link.boundingBox()
  check(bounds.height >= 44 && bounds.x >= 0 && bounds.x + bounds.width <= width, 'The top link is a visible 44px tap target')
  if (compact) {
    const title = parent.getByRole('heading', { name: copy['ui.pages.customer.restaurant_catalog_page.restoranlar_f1a146'], exact: true })
    const heading = await title.boundingBox()
    check(await title.evaluate(node => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return new Set(Array.from(range.getClientRects(), rect => rect.top)).size === 1
    }), 'The full catalog title fits on one line')
    const search = await page.locator('#catalog-filters').boundingBox()
    check(heading.x + heading.width <= bounds.x && heading.y < bounds.y + bounds.height
      && bounds.y < heading.y + heading.height && bounds.y + bounds.height <= search.y, 'The mobile link is beside the catalog title above search')
    const actions = topbar.locator('.site-actions')
    same(await actions.evaluate(node => getComputedStyle(node).columnGap), '4px', 'Mobile controls use a single, tight gap')
    const layout = await topbar.evaluate(header => {
      const selector = '.site-actions :is(.language-switcher-trigger, .theme-toggle, .ui-button.compact, .notification-trigger, .user-pill, .logout-action, .booking-nav-toggle)'
      const controls = [...header.querySelectorAll(selector)].filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect().toJSON())
      return { brand: header.querySelector('.brand').getBoundingClientRect().toJSON(), controls }
    })
    check(layout.controls.every(control => control.width >= 44 && control.height >= 44), 'Every visible mobile action keeps a 44px target')
    if (!customer) {
      same(layout.controls.length, 3, 'Guest actions stay language, theme, and sign-in')
      check(layout.controls.every(control => control.top < layout.brand.bottom && control.bottom > layout.brand.top), 'Guest brand and all actions share one row')
      check(layout.controls.slice(1).every((control, index) => Math.abs(control.left - layout.controls[index].right - 4) < 1), 'Guest buttons are physically 4px apart')
    } else {
      const mobileMenu = topbar.locator('.booking-nav-toggle')
      await mobileMenu.tap()
      same(await nav.getByRole('link').count(), 4, 'The customer mobile menu keeps exactly four existing entries')
      same(await nav.getByRole('link', { name: copy['ui.restaurantSales.software'], exact: true }).count(), 0, 'Sales does not duplicate into the mobile menu')
      await nav.getByRole('link').first().focus()
      await page.keyboard.press('Escape')
      same(await mobileMenu.getAttribute('aria-expanded'), 'false', 'Escape closes the mobile menu')
      check(await mobileMenu.evaluate(button => document.activeElement === button), 'Escape restores menu focus')
      await page.keyboard.press('Tab')
      check(await link.evaluate(anchor => document.activeElement === anchor && anchor.matches(':focus-visible')), 'Catalog link follows the closed mobile menu in keyboard order')
    }
  } else {
    if (customer) {
      same(await nav.getByRole('link').count(), 5, 'The customer desktop nav adds one destination')
      check(await nav.getByRole('link').last().evaluate(anchor => anchor.getAttribute('href') === '/restoranlar-ucun'), 'Sales is the last desktop nav entry')
      await nav.getByRole('link').nth(3).focus()
    } else {
      await topbar.locator('.brand').focus()
    }
    await page.keyboard.press('Tab')
    check(await link.evaluate(anchor => document.activeElement === anchor && anchor.matches(':focus-visible')), 'Desktop link follows its visual location in Tab order')
  }
  await assertWidth(page)
  if (language === 'az' || holiday) {
    const name = `catalog-nav-${customer ? 'customer' : 'guest'}-${theme}-${width}${holiday ? '-holiday' : ''}.png`
    await page.locator('.restaurant-card-media img').evaluate(image => image.decode())
    await page.screenshot({ path: path.join(output, name), animations: 'disabled' })
    screenshots.push(name)
  }
  if (compact) await link.tap()
  else await page.keyboard.press('Enter')
  await page.waitForURL(origin + salesRoute)
  await page.locator('.restaurant-sales').waitFor()
  same(await page.locator('.site-topbar--guest-catalog, .site-topbar--customer-catalog').count(), 0, 'Catalog-specific header changes do not leak to the sales page')
  same(await allMatching.count(), 0, 'The new top link belongs only to the home catalog')
  await assertWidth(page)
  await close()
}

async function verifyCatalogFocusDuringResize(role, from, to) {
  const { page, open, close } = await setup({ role, width: from, language: 'az' })
  const link = page.getByRole('link', { name: translations.az['ui.restaurantSales.software'], exact: true })
  const search = page.locator('#catalog-filters input[type="search"]')
  const resize = async (width) => {
    await page.setViewportSize({ width, height: 844 })
    await page.waitForFunction(({ compact, customer, stacked }) => {
      const links = [...document.querySelectorAll('.site-catalog-sales-link, .catalog-sales-link')]
        .filter(anchor => anchor.getClientRects().length > 0)
      if (links.length !== 1 || links[0].matches('.catalog-sales-link') !== compact) return false
      if (!customer || compact) return true
      const nav = links[0].closest('.site-nav')
      return Boolean(nav && (stacked ? nav.previousElementSibling : nav.nextElementSibling)?.matches('.site-actions'))
    }, { compact: width <= 520, customer: role === 5, stacked: width <= 1080 })
  }

  try {
    await open('/')
    await page.locator(role === 5 ? '.site-topbar--customer-catalog' : '.site-topbar--guest-catalog').waitFor()
    await link.waitFor()
    await link.focus()
    check(await link.evaluate(anchor => document.activeElement === anchor), 'The original sales link is focused')
    await resize(to)
    same(await link.count(), 1, 'Only the visible sales link is accessible after resize')
    check(await link.evaluate(anchor => document.activeElement === anchor), `Resize ${from} to ${to}, role ${role}: focus follows the visible sales link`)
    same(await link.getAttribute('href'), salesRoute, 'The focused replacement opens the same sales route')
    await search.focus()
    await resize(from)
    check(await search.evaluate(input => document.activeElement === input), 'Resizing does not take focus from search')
    await page.locator('.site-actions .theme-toggle').focus()
    await resize(to)
    check(await page.locator('.site-actions .theme-toggle').evaluate(button => document.activeElement === button), 'Resizing does not take focus from the theme control')
  } finally {
    await close()
  }
}

try {
  for (const width of [320, 390, 1440]) {
    for (const theme of ['light', 'dark']) {
      await verifyContractPreview({ width, theme, role: width === 1440 ? 1 : 2, checkFailure: width === 320 && theme === 'light' })
    }
  }
  for (const role of [0, 5]) {
    await verifyCatalogFocusDuringResize(role, 520, 521)
    await verifyCatalogFocusDuringResize(role, 521, 520)
  }
  await verifyCatalogFocusDuringResize(5, 1080, 1081)
  await verifyCatalogFocusDuringResize(5, 1081, 1080)

  for (const role of [0, 5]) {
    for (const language of ['az', 'en', 'ru']) {
      for (const width of [320, 390]) {
        await verifyCatalogNavigation({ role, width, language, theme: width === 320 && language !== 'ru' ? 'light' : 'dark' })
      }
    }
    for (const width of [520, 521, 1440]) await verifyCatalogNavigation({ role, width, language: 'az', theme: 'light' })
    await verifyCatalogNavigation({ role, width: 521, language: 'ru', theme: 'dark' })
  }
  for (const width of [360, 430]) await verifyCatalogNavigation({ role: 0, width, language: 'ru', theme: 'light' })
  await verifyCatalogNavigation({ role: 0, width: 390, language: 'az', theme: 'dark', holiday: true })

  for (const [width, language, theme, siteOrigin] of [
    [320, 'az', 'light', origin], [390, 'az', 'light', origin], [390, 'ru', 'dark', origin],
    [930, 'en', 'light', origin], [931, 'ru', 'light', 'https://restaurants-preview.example.test'],
    [1280, 'az', 'light', 'https://2-28-52-34.sslip.io'], [1440, 'en', 'dark', origin],
  ]) {
    const { page, state, open, close } = await setup({ width, language, theme, siteOrigin })
    const copy = key => translations[language][`ui.restaurantSales.${key}`]
    await open(salesRoute + '?source=fixture#preview')
    await page.getByRole('heading', { name: copy('title'), exact: true }).waitFor()
    const sales = page.locator('.restaurant-sales')
    const cta = sales.getByRole('link', { name: copy('browsePackages'), exact: true })
    const expectedUrl = new URL(await cta.getAttribute('href'), page.url()).href
    same(expectedUrl, siteOrigin + catalogRoute, 'The CTA stays on this deployment and uses the canonical catalog path')
    await sales.locator('.restaurant-sales__photo').evaluate(image => image.decode())
    const qr = sales.getByRole('img', { name: copy('qrLabel'), exact: true, includeHidden: true })
    same(await qr.isVisible(), width > 930, 'QR is shown next to the action only on larger screens')
    if (width > 930) {
      const buttonBounds = await cta.boundingBox()
      const scan = sales.locator('.restaurant-sales__scan')
      const scanBounds = await scan.boundingBox()
      check(scanBounds.x >= buttonBounds.x + buttonBounds.width && scanBounds.y < buttonBounds.y + buttonBounds.height
        && scanBounds.y + scanBounds.height > buttonBounds.y, 'The QR card and the CTA occupy the same row')
      await scan.locator('img').evaluate(image => image.decode())
      const filename = `sales-qr-${language}-${width}.png`
      await scan.locator('.restaurant-sales__qr').screenshot({ path: path.join(output, filename), scale: 'css' })
      qrScreenshots.push({ filename, url: expectedUrl })
    }
    if (width <= 700) {
      const actions = await sales.locator('.restaurant-sales__actions').boundingBox()
      const button = await cta.boundingBox()
      check(Math.abs(button.width - actions.width) < 1 && button.height >= 44, 'Mobile tap target uses the full action width')
    }
    await assertWidth(page)
    same(await cta.locator('svg').count(), 1, 'A familiar arrow marks the catalog action')
    await sales.locator('.restaurant-sales__back').focus()
    await page.keyboard.press('Tab')
    check(await cta.evaluate(link => link === document.activeElement && link.matches(':focus-visible')), 'Keyboard can reach the visible catalog action')
    await screenshot(page, `sales-${language}-${theme}-${width}.png`)
    await page.keyboard.press('Enter')
    await page.waitForURL(expectedUrl)
    await page.getByRole('heading', { name: 'Terrace', exact: true }).waitFor()
    check(state.requests.some(item => item.pathname === apiPublic && !item.headers.authorization), 'The destination is the public package catalog')
    await close()
  }
  fs.writeFileSync(path.join(output, 'sales-qr-targets.json'), JSON.stringify(qrScreenshots, null, 2))
  for (const [width, language, theme] of [[320, 'az', 'light'], [390, 'az', 'light'], [390, 'ru', 'dark'], [1440, 'en', 'light']]) {
    const { page, state, t, open, close } = await setup({ width, language, theme })
    await open(catalogRoute)
    await page.getByRole('heading', { name: 'Terrace', exact: true }).waitFor()
    check(await page.getByRole('heading', { name: t('forRestaurants') }).isVisible(), 'Public page and localized heading without login')
    same(await page.locator('.public-packages__offer').count(), 2, 'Only the published packages are rendered')
    check(!await page.getByText(/Internal dispatch|Management preview|Never public/).count(), 'No admin/draft data in public UI')
    check(!await page.locator('.public-packages a[href*="demo"], .public-packages form').count(), 'No unconfigured public sales action')
    const request = state.requests.find(item => item.pathname === apiPublic)
    check(request && !request.headers.authorization, 'Guest reads without authorization')
    const compare = page.locator('.public-packages__compare summary')
    if (width === 390) await compare.tap()
    else {
      await compare.focus()
      await page.keyboard.press('Enter')
    }
    check(await page.locator('.public-packages__compare[open]').count() === 1, 'Touch or keyboard expands comparison')
    check(await page.locator('.public-packages__compare [data-included="false"]').count() > 0, 'Comparison distinguishes exclusions')
    check(await page.locator('.public-packages__hero').evaluate(node => getComputedStyle(node).backgroundImage.includes('package-restaurant.webp')), 'Uses approved catalog visual')
    check(await page.locator('html').getAttribute('data-theme') === theme, 'Theme is applied')
    await assertWidth(page)
    await screenshot(page, `public-${language}-${theme}-${width}.png`)
    await close()
  }

  {
    const { page, state, t, open, close } = await setup({ width: 390 })
    state.publicResponse = 'invalid'
    await open(catalogRoute)
    await page.getByText(t('readFailed'), { exact: true }).waitFor()
    state.publicResponse = 'fail'
    await pkgButton(page, 'Try again').click()
    await page.getByText(t('readFailed'), { exact: true }).waitFor()
    state.publicResponse = null
    state.packages.forEach(pack => { pack.isArchived = true })
    await pkgButton(page, 'Try again').click()
    await page.getByText(t('noPublished'), { exact: true }).waitFor()
    same(await page.locator('.public-packages__offer').count(), 0, 'Empty/error shows no fake packages')
    await open('/')
    await page.getByRole('link', { name: translations.en['ui.restaurantSales.forRestaurants'], exact: true }).click()
    await page.waitForURL(origin + salesRoute)
    await page.getByRole('link', { name: translations.en['ui.restaurantSales.browsePackages'], exact: true }).click()
    await page.waitForURL(origin + catalogRoute)
    check(page.url().endsWith(catalogRoute), 'Guests reach the original catalog from the new public entrance')
    await close()
  }

  {
    const { page, state, t, open, close } = await setup({ role: 1, width: 1440 })
    await open('/admin/packages')
    await page.getByRole('link', { name: /Management preview/ }).waitFor()
    check(await page.getByRole('link', { name: /Management preview/ }).getByText(t('comingSoon')).isVisible(), 'Coming soon appears only in admin')
    await page.getByRole('link', { name: t('create') }).click()
    await page.getByLabel(t('name'), { exact: true }).fill('Courtyard')
    await page.getByLabel(t('internalDescription')).fill('Admin only')
    const kitchen = page.getByRole('checkbox', { name: new RegExp(t('moduleKitchen')) })
    const orders = page.getByRole('checkbox', { name: t('moduleOrders'), exact: true })
    check(await kitchen.isDisabled(), 'Kitchen blocked without table orders')
    await orders.check()
    await kitchen.check()
    await orders.uncheck()
    check(await kitchen.isDisabled() && !await kitchen.isChecked(), 'Removing dependency also removes kitchen')
    await orders.check()
    await pkgButton(page, t('saveDraft')).click()
    await page.waitForURL('**/admin/packages/4')
    await page.getByRole('heading', { name: 'Courtyard', exact: true }).waitFor()
    same(state.requests.find(r => r.method === 'POST' && r.pathname === apiAdmin)?.payload,
      { name: 'Courtyard', internalDescription: 'Admin only', modules: ['orders'], isComingSoon: false }, 'Exact create draft contract')
    check(!state.packages[3].currentVersion, 'Create only saves a draft')
    check(await pkgButton(page, t('reviewPublication')).isDisabled(), 'Unpriced draft cannot be published')
    await page.getByLabel(t('monthlyPrice'), { exact: true }).fill('58.75')
    await pkgButton(page, t('saveDraft')).click()
    await pkgButton(page, t('reviewPublication')).click()
    await page.getByRole('dialog').waitFor()
    check(await page.getByRole('dialog').getByText(t('moduleOrders'), { exact: true }).isVisible(), 'Publish confirmation shows version difference')
    await page.keyboard.press('Escape')
    check(await pkgButton(page, t('reviewPublication')).evaluate(node => node === document.activeElement), 'Cancel returns focus to publish opener')
    same(state.requests.filter(r => r.pathname.endsWith('/publish')).length, 0, 'Cancel does not publish')
    await pkgButton(page, t('reviewPublication')).click()
    await page.getByRole('dialog').getByRole('button', { name: t('publish'), exact: true }).click()
    await page.getByText(t('published'), { exact: true }).waitFor()
    await page.waitForFunction(() => document.activeElement?.classList.contains('package-admin__status'))
    checks++
    same(state.packages[3].currentVersion?.version, 1, 'Explicit publication opens version 1')
    same(state.packages[3].currentVersion?.monthlyPrice, 58.75, 'Published version stores the saved tariff')
    await open('/admin/packages/1')
    await page.getByRole('heading', { name: 'Terrace', exact: true }).waitFor()
    await page.getByRole('checkbox', { name: t('moduleReports') }).check()
    await orders.uncheck()
    await page.getByLabel(t('monthlyPrice'), { exact: true }).fill('70.25')
    check(await page.locator('[data-change="added"]').getByText(t('moduleReports')).isVisible(), 'Added modules displayed')
    check(await page.locator('[data-change="removed"]').getByText(t('moduleOrders')).isVisible(), 'Removed modules displayed')
    check(await pkgButton(page, t('reviewPublication')).isDisabled(), 'Unsaved changes cannot be published')
    await screenshot(page, 'admin-version-diff-1440.png')
    await pkgButton(page, t('saveDraft')).click()
    await pkgButton(page, t('reviewPublication')).waitFor()
    await pkgButton(page, t('reviewPublication')).click()
    await page.getByRole('dialog').getByRole('button', { name: t('publish'), exact: true }).click()
    await page.getByText('Current version 2', { exact: true }).waitFor()
    same(state.packages[0].versions.map(v => v.modules), [['reports'], ['orders']], 'New publication preserves the previous version')
    same(state.packages[0].versions.map(v => v.monthlyPrice), [70.25, 49.25], 'Price change preserves the previously published tariff')
    await page.getByLabel(t('name'), { exact: true }).fill('Updated terrace name')
    state.packages[0].revision++
    await pkgButton(page, t('save')).click()
    await page.getByText(t('catalogChanged'), { exact: true }).waitFor()
    check(await pkgButton(page, t('save')).isDisabled(), 'A revision conflict requires refresh')
    await pkgButton(page, 'Try again').click()
    await page.getByRole('heading', { name: 'Terrace', exact: true }).waitFor()
    await page.getByLabel(t('name'), { exact: true }).fill('Renamed terrace')
    await pkgButton(page, t('save')).click()
    await page.getByRole('heading', { name: 'Renamed terrace', exact: true }).waitFor()
    same(state.packages[0].versions.map(v => v.modules), [['reports'], ['orders']], 'Rename does not change immutable versions')
    await pkgButton(page, t('archive')).click()
    await page.getByRole('dialog').getByRole('button', { name: t('archive'), exact: true }).click()
    await page.getByText(t('archived'), { exact: true }).waitFor()
    await page.waitForFunction(() => document.activeElement?.classList.contains('package-admin__status'))
    checks++
    await open(catalogRoute)
    await page.getByRole('heading', { name: 'Service', exact: true }).waitFor()
    check(!await page.getByRole('heading', { name: 'Renamed terrace', exact: true }).count(), 'Archive removes the public option')
    await close()
  }

  for (const [width, language, theme, staleName] of [[320, 'az', 'light', false], [390, 'ru', 'dark', true]]) {
    const { page, state, t, open, close } = await setup({ role: 1, width, language, theme })
    const unpriced = version(901, 1, ['orders'], null)
    state.packages.push({ id: 9, name: 'Old offer', currentVersion: unpriced, versions: [unpriced], isArchived: false, isComingSoon: false })
    await open('/admin/contracts/new')
    const form = contractFields(page)
    const pack = form.getByRole('combobox', { name: t('package'), exact: true })
    const submit = form.locator('button[type="submit"]')
    const dates = form.locator('input[type="date"]')
    const amountLabel = translations[language]['ui.pages.admin.contracts.contract_form_page.muqavile_meblegi_e04723']
    try {
      await pack.locator('option[value="101"]').waitFor({ state: 'attached' })
    } catch (error) {
      console.error(page.url(), await page.locator('main').innerText().catch(() => ''), state.requests.map(request => request.pathname))
      throw error
    }
    check(await submit.isDisabled(), 'No default package can be silently submitted')
    same(await pack.locator('option').count(), 3, 'Only current published versions are available for a new contract')
    same(await pack.locator('option[value="901"]').count(), 0, 'Unpriced published version cannot be selected for a new contract')
    await pack.selectOption('101')
    await dates.nth(0).fill('2027-02-01')
    await dates.nth(1).fill('2027-08-01')
    await form.getByRole('checkbox', { name: t('floorPlan') }).check()
    await form.getByRole('checkbox', { name: t('panorama') }).check()
    const fee = form.getByRole('spinbutton', { name: t('captureFee'), exact: true })
    same(await fee.inputValue(), '', 'New contract does not inherit a capture fee')
    same(await form.getByRole('spinbutton', { name: amountLabel, exact: true }).count(), 0, 'No manual amount on a priced contract')
    const summary = form.locator('.package-contract-summary')
    const hold = state.holdQuote = { started: defer(), release: defer(), finished: defer() }
    await fee.fill('11.00')
    await hold.started.promise
    check(await submit.isDisabled(), 'Pending quote disables submit')
    await fee.fill('12.25')
    await summary.getByText(t('packageFee'), { exact: true }).waitFor()
    hold.release.resolve()
    await hold.finished.promise
    check(await summary.getByText(/12[.,]25/).isVisible(), 'Late response cannot replace the newer capture fee')
    state.invalidQuote = true
    await fee.fill('13')
    await page.getByText(t('invalidQuote'), { exact: true }).waitFor()
    check(await submit.isDisabled(), 'Malformed quote cannot be submitted')
    await fee.fill('12.25')
    await summary.getByText(t('packageFee'), { exact: true }).waitFor()
    check(await summary.getByText(t('floorPlan'), { exact: false }).isVisible(), 'Summary includes selected add-ons')
    check((await summary.boundingBox()).y < (await submit.boundingBox()).y, 'Summary precedes submit in the mobile layout')
    await assertWidth(page)
    await screenshot(page, `contract-${language}-${theme}-${width}.png`)

    const current = version(102, 2, ['orders', 'kitchen'])
    Object.assign(state.packages[0], { currentVersion: current, versions: [current, ...state.packages[0].versions] })
    state.staleName = staleName
    await submit.click()
    await page.getByText(t('versionUnavailable'), { exact: false }).waitFor()
    await pack.locator('option[value="102"]').waitFor({ state: 'attached' })
    same(await pack.inputValue(), '', 'Version conflict clears the choice without selecting a replacement')
    check(await submit.isDisabled(), 'Must explicitly accept the new version')
    check(await page.getByText(new RegExp(t('moduleKitchen'))).isVisible(), 'New composition is available before reselection')
    same(await fee.inputValue(), '12.25', 'Capture fee kept across explicit package reselection')
    same(await dates.nth(0).inputValue(), '2027-02-01', 'Start date kept')
    same(await dates.nth(1).inputValue(), '2027-08-01', 'End date kept')
    check(await form.getByRole('checkbox', { name: t('floorPlan') }).isChecked(), 'Add-on kept')
    same(state.contracts.length, 0, 'Old version cannot create a contract')
    await pack.selectOption('102')
    await summary.getByText(t('packageFee'), { exact: true }).waitFor()
    if (!staleName) state.reprice = true
    await submit.click()
    if (!staleName) {
      await page.getByText(t('quoteChanged'), { exact: true }).waitFor()
      same(state.contracts.length, 0, 'Adjusted total is not resubmitted automatically')
      await summary.getByText(/159[.,]75/).waitFor()
      await submit.click()
    }
    await page.waitForURL('**/admin/contracts/21')
    await page.getByRole('heading', { name: 'Fixture-21', exact: true }).waitFor()
    same(state.requests.filter(r => r.method === 'POST' && r.pathname === createContract).map(r => [
      r.payload.packageVersionId, r.payload.expectedTotal, r.payload.floorPlanIncluded, r.payload.panoramaAgreed, r.payload.panoramaCaptureFee,
    ]), [[101, 143.5, true, true, 12.25], [102, 143.5, true, true, 12.25],
      ...(!staleName ? [[102, 159.75, true, true, 12.25]] : [])], 'Create keeps the accepted quote and separate capture fee')
    check(await page.getByText(t('moduleKitchen'), { exact: false }).isVisible(), 'Contract detail uses stored version modules')
    await close()
  }

  {
    const { page, state, t, open, close } = await setup({ role: 1, width: 390 })
    const snapshot = { id: 1, versionId: 90, version: 1, name: 'Original', modules: ['orders'], monthlyPrice: 37.5 }
    state.packages[0].isArchived = true
    state.contracts.push({
      id: 21, restaurantId: 1, contractNumber: 'Priced-21', status: 'Draft', startDate: '2027-02-01', endDate: '2027-08-01',
      amount: 150.5, package: snapshot, pricing: fixtureQuote(state, snapshot.monthlyPrice, 19.25), panoramaAgreed: true,
    }, {
      id: 22, restaurantId: 1, contractNumber: 'Legacy-22', status: 'Draft', startDate: '2027-02-01', endDate: '2027-08-01',
      amount: 95, package: null, pricing: null,
    })
    await open('/admin/contracts/21/edit')
    const form = contractFields(page)
    const summary = form.locator('.package-contract-summary')
    await summary.getByText(t('packageFee'), { exact: true }).waitFor()
    const request = state.requests.find(req => req.pathname === createContract + '/quote')
    same([request.payload.contractId, request.payload.packageVersionId, request.payload.panoramaCaptureFee], [21, 90, undefined], 'Edit anchors to the old version and omits an untouched fee')
    check(await summary.getByText(/19[.,]25/).isVisible(), 'The fetched quote preserves the saved fee')
    await form.locator('button[type="submit"]').click()
    await page.waitForURL('**/admin/contracts/21')
    const edit = state.requests.find(req => req.method === 'PUT' && req.pathname === createContract + '/21')
    same([edit.payload.expectedTotal, edit.payload.packageVersionId, edit.payload.panoramaCaptureFee], [150.5, 90, undefined], 'PUT uses the quote and does not reset the existing fee')
    await open('/admin/contracts/21/edit')
    await form.getByRole('spinbutton', { name: t('captureFee'), exact: true }).fill('0')
    await summary.getByText(/131[.,]25/).last().waitFor()
    await form.locator('button[type="submit"]').click()
    await page.waitForURL('**/admin/contracts/21')
    const cleared = state.requests.filter(req => req.method === 'PUT' && req.pathname === createContract + '/21').at(-1)
    same([cleared.payload.expectedTotal, cleared.payload.panoramaCaptureFee], [131.25, 0], 'Explicit zero is different from an omitted fee')
    const quotesBefore = state.requests.filter(req => req.pathname.endsWith('/quote')).length
    await open('/admin/contracts/22/edit')
    const amountLabel = translations.en['ui.pages.admin.contracts.contract_form_page.muqavile_meblegi_e04723']
    const manual = form.getByRole('spinbutton', { name: amountLabel, exact: true })
    await manual.fill('96.10')
    await form.locator('button[type="submit"]').click()
    await page.waitForURL('**/admin/contracts/22')
    const legacy = state.requests.find(req => req.method === 'PUT' && req.pathname === createContract + '/22')
    same([legacy.payload.amount, legacy.payload.expectedTotal], [96.1, undefined], 'Legacy unpriced draft retains manual update')
    same(state.requests.filter(req => req.pathname.endsWith('/quote')).length, quotesBefore, 'Legacy edit does not request a price')
    await close()
  }

  {
    const { page, state, t, open, close } = await setup({ role: 2, width: 390 })
    state.contracts.push({
      id: 21, restaurantId: 1, contractNumber: 'Owner-21', status: 'PendingSignature', startDate: '2027-02-01', endDate: '2027-08-01',
      amount: 131.25, package: { id: 1, versionId: 101, version: 1, name: 'Historic terrace', modules: ['orders'], monthlyPrice: 49.25 },
      pricing: fixtureQuote(state, 49.25), floorPlanIncluded: true, panoramaAgreed: false,
      fileId: 77, fileUrl: '/api/v1/files/77/view',
      availableActions: [{ code: 'approve', label: 'Approve agreement', endpoint: '/api/v1/restaurants/1/contracts/21/approve', httpMethod: 'POST' }],
    }, { id: 22, restaurantId: 1, contractNumber: 'Legacy-22', status: 'Active', package: null, amount: 95, floorPlanIncluded: false, panoramaAgreed: false })
    await open('/admin/packages/1')
    await page.waitForURL('**/admin')
    same(state.requests.filter(r => r.pathname.startsWith(apiAdmin)).length, 0, 'Owner never requests the platform catalog')
    await open('/admin/contracts/22?restaurantId=1')
    await page.getByText(t('legacyContract'), { exact: true }).waitFor()
    await open('/admin/contracts/21?restaurantId=1')
    await page.getByRole('heading', { name: 'Owner-21', exact: true }).waitFor()
    check(await page.getByText(/Historic terrace/).isVisible(), 'Owner sees historical snapshot and not current catalog metadata')
    check(await page.getByText(t('packageFee'), { exact: true }).isVisible(), 'Owner sees the saved package fee')
    check(await page.getByText(t('floorPlan'), { exact: true }).isVisible(), 'Owner sees the bound add-on')
    check(await page.locator('.contract-file-actions button').last().isVisible(), 'PDF download remains visible on mobile')
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.locator('.contract-preview-action').click()
    await page.locator('.contract-preview-panel iframe').waitFor()
    check(state.requests.some(request => request.pathname === '/api/v1/files/77/view' && request.method === 'GET'), 'Existing protected PDF read kept')
    await page.locator('.contract-preview-panel button').click()
    await page.locator('.contract-preview-panel').waitFor({ state: 'detached' })
    const approve = pkgButton(page, 'Approve agreement')
    check(await approve.isDisabled(), 'Existing acceptance confirmation still required')
    await page.locator('.contract-approval-box input[type="checkbox"]').check()
    await approve.click()
    await approve.waitFor({ state: 'detached' })
    same(state.contracts[0].status, 'OwnerApproved', 'Existing owner approval action kept')
    await close()
  }

  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ checks, screenshots, synthetic: true }, null, 2) + '\n')
  console.log(`PASS ${checks} package catalog built-app checks, ${screenshots.length} screenshots (synthetic HTTP/WS)`)
} finally {
  await browser.close()
}
