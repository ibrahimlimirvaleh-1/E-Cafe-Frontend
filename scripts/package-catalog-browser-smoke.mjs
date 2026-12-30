import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { panoramaFixture } from './table-panorama-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
const origin = 'http://127.0.0.1:59989'
const dist = path.resolve('dist')
const output = path.resolve(process.env.PACKAGE_CATALOG_PROOF || 'node_modules/.tmp/package-catalog-proof')
const csp = fs.readFileSync('nginx.prod.conf', 'utf8').match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1]
const catalogRoute = '/restoranlar-ucun/paketler'
const apiAdmin = '/api/v1/admin/packages'
const apiPublic = '/api/v1/public/packages'
const createContract = '/api/v1/admin/restaurants/1/contracts'
const version = (id, number, modules) => ({ id, version: number, modules, publishedAt: '2026-12-05T10:00:00Z' })
const translations = Object.fromEntries(['az', 'en', 'ru'].map(language => [language, JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`, 'utf8'))]))
let checks = 0
const screenshots = []
const check = (value, message) => { assert.ok(value, message); checks++ }
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
fs.mkdirSync(output, { recursive: true })

function initialPackages() {
  const first = version(101, 1, ['orders'])
  const second = version(201, 1, ['orders', 'kitchen', 'reports'])
  return [
    { id: 1, name: 'Terrace', internalDescription: 'Internal dispatch notes', revision: 2, isComingSoon: false, isArchived: false, draftModules: first.modules, currentVersion: first, versions: [first] },
    { id: 2, name: 'Service', internalDescription: null, revision: 2, isComingSoon: false, isArchived: false, draftModules: second.modules, currentVersion: second, versions: [second] },
    { id: 3, name: 'Management preview', internalDescription: 'Never public', revision: 1, isComingSoon: true, isArchived: false, draftModules: [], currentVersion: null, versions: [] },
  ]
}

async function setup({ role = 0, width = 1440, language = 'en', theme = 'light' } = {}) {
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
    if (url.origin !== origin) return route.abort()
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
          revision: 1, isComingSoon: payload.isComingSoon, isArchived: false, draftModules: payload.modules, currentVersion: null, versions: [] }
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
      else if (action === 'draft') pack.draftModules = payload.modules
      else if (action === 'publish') {
        if (pack.isComingSoon) return fail(409, 'PackageVersionUnavailable')
        const number = (pack.currentVersion?.version ?? 0) + 1
        pack.currentVersion = version(pack.id * 100 + number, number, pack.draftModules)
        pack.versions.unshift(pack.currentVersion)
      } else if (action === 'archive') pack.isArchived = true
      else return fail(404, 'PackageNotFound')
      pack.revision++
      return json(pack)
    }
    if (pathname === '/api/v1/public/restaurants' && method === 'GET') return json({
      items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasPreviousPage: false, hasNextPage: false,
    })
    if (pathname === '/api/v1/public/restaurants/groups' && method === 'GET') return json([])
    if (pathname === '/api/v1/restaurants/getAll') return json([{ id: 1, name: 'Fixture restaurant 1', isActive: true, hasActiveContract: true }])
    if (/^\/api\/v1\/restaurants\/\d+\/contracts$/.test(pathname)) return json(pathname.includes('/1/') ? state.contracts : [])
    if (pathname === '/api/v1/files/77/view') return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
    if (pathname === createContract && method === 'POST') {
      if (role !== 1) return fail(403, 'AccessDenied')
      if (state.staleName) { state.staleName = false; return fail(409, 'PackageChanged') }
      const current = state.packages.find(pack => !pack.isArchived && !pack.isComingSoon && pack.currentVersion?.id === payload.packageVersionId)
      if (!current) return fail(409, 'PackageVersionUnavailable')
      state.contracts.push({
        ...payload, id: 21, contractNumber: 'Fixture-21', restaurantId: 1, status: 'Draft',
        package: { id: current.id, versionId: current.currentVersion.id, version: current.currentVersion.version, name: current.name, modules: current.currentVersion.modules },
      })
      return json(21)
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
    open: route => page.goto(origin + route),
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

try {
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
    await page.getByRole('link', { name: t('forRestaurants') }).click()
    check(page.url().endsWith(catalogRoute), 'Guest catalog offers a real public route')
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
    await open('/admin/packages/1')
    await page.getByRole('heading', { name: 'Terrace', exact: true }).waitFor()
    await page.getByRole('checkbox', { name: t('moduleReports') }).check()
    await orders.uncheck()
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
    await open('/admin/contracts/new')
    const form = contractFields(page)
    const pack = form.getByRole('combobox', { name: t('package'), exact: true })
    const submit = form.locator('button[type="submit"]')
    const dates = form.locator('input[type="date"]')
    const amount = form.locator('input[type="number"]').first()
    try {
      await pack.locator('option[value="101"]').waitFor({ state: 'attached' })
    } catch (error) {
      console.error(page.url(), await page.locator('main').innerText().catch(() => ''), state.requests.map(request => request.pathname))
      throw error
    }
    check(await submit.isDisabled(), 'No default package can be silently submitted')
    same(await pack.locator('option').count(), 3, 'Only current published versions are available for a new contract')
    await pack.selectOption('101')
    await dates.nth(0).fill('2027-02-01')
    await dates.nth(1).fill('2027-08-01')
    await amount.fill('143.50')
    await form.getByRole('checkbox', { name: t('floorPlan') }).check()
    await form.getByRole('checkbox', { name: t('panorama') }).check()
    const summary = form.locator('.package-contract-summary')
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
    same(await amount.inputValue(), '143.50', 'Agreed amount kept')
    same(await dates.nth(0).inputValue(), '2027-02-01', 'Start date kept')
    same(await dates.nth(1).inputValue(), '2027-08-01', 'End date kept')
    check(await form.getByRole('checkbox', { name: t('floorPlan') }).isChecked(), 'Add-on kept')
    same(state.contracts.length, 0, 'Old version cannot create a contract')
    await pack.selectOption('102')
    await submit.click()
    await page.waitForURL('**/admin/contracts/21')
    await page.getByRole('heading', { name: 'Fixture-21', exact: true }).waitFor()
    same(state.requests.filter(r => r.method === 'POST' && r.pathname === createContract).map(r => [
      r.payload.packageVersionId, r.payload.amount, r.payload.floorPlanIncluded, r.payload.panoramaAgreed,
    ]), [[101, 143.5, true, true], [102, 143.5, true, true]], 'Contract payload keeps actual selected version, amount and add-ons')
    check(await page.getByText(t('moduleKitchen'), { exact: false }).isVisible(), 'Contract detail uses stored version modules')
    await close()
  }

  {
    const { page, state, t, open, close } = await setup({ role: 2, width: 390 })
    state.contracts.push({
      id: 21, restaurantId: 1, contractNumber: 'Owner-21', status: 'PendingSignature', startDate: '2027-02-01', endDate: '2027-08-01',
      amount: 140, package: { id: 1, versionId: 101, version: 1, name: 'Historic terrace', modules: ['orders'] }, floorPlanIncluded: true, panoramaAgreed: false,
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
