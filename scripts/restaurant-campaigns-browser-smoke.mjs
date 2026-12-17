import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { campaignFixtureState, campaignFixtureRead, campaignFixtureMutation, campaignFixtureProfile, campaignFixtureToken, fixtureRestaurant } from './restaurant-campaigns-fixtures.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = 'http://127.0.0.1:59990', dist = path.resolve('dist'), shots = path.join(dist, 'restaurant-campaigns')
fs.mkdirSync(shots, { recursive: true })
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json'))]))
let checks = 0, screenshots = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }, deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve } }
async function fixture({ role = 3, language = 'az', manager = true, width = 1440, deviceScaleFactor = 1 } = {}) {
  const state = Object.assign(campaignFixtureState(), { role, preference: language, requests: [], writes: [], uploads: 0, imageHeaders: [], errors: [], failRead: false, failWrite: '', drop: '', hold: null, readHold: null, imageHold: null, brokenImage: false })
  const context = await browser.newContext({ viewport: { width, height: 1050 }, deviceScaleFactor, reducedMotion: 'reduce' })
  await context.addInitScript(l => localStorage.setItem('ecafe.language', l), language)
  await context.routeWebSocket('**/hubs/user-events*', socket => socket.onMessage(raw => { if (String(raw).includes('protocol')) socket.send('{}\x1e') }))
  const json = (route, data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) }), fail = (route, status, code) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code, message: 'Synthetic test response' }) })
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (p.endsWith('/negotiate')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ negotiateVersion: 1, connectionId: 'mock', connectionToken: 'mock', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }] }) })
    if (p.startsWith('/api/')) {
      if (/\/user\/(refresh|login)$/.test(p)) return state.role ? json(route, { accessToken: campaignFixtureToken(state.role) }) : fail(route, 401, 'SessionInvalid')
      if (p.endsWith('/profile')) return json(route, campaignFixtureProfile(state.role))
      if (p.includes('/localization/preference')) { if (request.method() !== 'GET') state.preference = request.postDataJSON().language; return json(route, { language: state.preference }) }
      if (p.includes('/localization/dictionaries/')) return json(route, { language: request.headers()['accept-language']?.split(',')[0] || state.preference, version: 'mock', messages: {} })
      if (p.endsWith('/announcements/pending')) return json(route, { roleId: state.role, restaurantId: state.role === 3 ? 1 : null, items: [], hasMore: false })
      if (p.endsWith('/notifications/paged')) return json(route, { items: [], pageIndex: 1, totalPages: 0, totalCount: 0, hasPreviousPage: false, hasNextPage: false })
      if (p.endsWith('/unread-count')) return json(route, { count: 0 })
      if (p === '/api/v1/files/upload') return fail(route, 404, 'NotFound')
      if (p === '/api/v1/file/upload') {
        state.uploads++
        if (state.failUpload === 'network') return route.abort()
        if (state.failUpload === 'invalid') return json(route, { id: 0 })
        if (state.failUpload) return fail(route, Number(state.failUpload), 'UploadFailed')
        return json(route, { id: state.nextFileId++, fileName: 'qa.png' })
      }
      const match = p.match(/^\/api\/v1\/(public\/)?restaurants\/(\d+)\/campaigns(?:\/(.*))?$/)
      if (match) {
        const publicRead = Boolean(match[1]), rid = Number(match[2]), suffix = match[3] || '', get = request.method() === 'GET'
        state.requests.push({ p, method: request.method(), query: url.search, language: request.headers()['accept-language'] })
        if (rid !== 1 && !publicRead || !publicRead && state.role !== 3) return fail(route, 403, 'AccessDenied')
        if (suffix.endsWith('/image')) {
          state.imageHeaders.push(request.headers())
          const id = Number(suffix.split('/')[0]), row = state.records.find(r => r.id === id)
          if (state.brokenImage || !row || publicRead && !row.isPublished || !publicRead && !request.headers().authorization) return fail(route, 404, 'CampaignNotFound')
          if (state.imageHold) { const hold = state.imageHold; state.imageHold = null; hold.started.resolve(); await hold.release.promise }
          return route.fulfill({ contentType: state.imageBytes ? 'image/png' : 'image/jpeg', body: state.imageBytes || fs.readFileSync(process.env.CAMPAIGN_PREVIEW_PHOTO || path.join(dist, 'ecafe-icon.png')) }).catch(() => {})
        }
        if (publicRead && suffix) return fail(route, 404, 'CampaignNotFound')
        if (get && state.failRead) return fail(route, 503, 'Unavailable')
        if (get && !suffix) {
          const requestLanguage = request.headers()['accept-language']?.split(',')[0]?.split('-')[0] || 'az'
          const result = campaignFixtureRead(state, publicRead, Number(url.searchParams.get('beforeId') || Infinity), rid, requestLanguage)
          if (state.readHold && rid === 1) { const hold = state.readHold; state.readHold = null; hold.started.resolve(); await hold.release.promise }
          return json(route, result).catch(() => {})
        }
        if (get && suffix.startsWith('by-request/')) { const receipt = state.receipts.get(suffix.split('/').at(-1)); return receipt ? json(route, state.records.find(r => r.id === receipt.id)) : fail(route, 404, 'CampaignNotFound') }
        if (get) { const row = state.records.find(r => r.id === Number(suffix)); return row ? json(route, row) : fail(route, 404, 'CampaignNotFound') }
        const body = request.postDataJSON(); state.writes.push({ p, body })
        const writeHold = state.hold; state.hold = null
        if (writeHold) { writeHold.started.resolve(); await writeHold.release.promise }
        if (state.failWrite) return fail(route, state.failWrite === 'CampaignInvalid' ? 400 : 409, state.failWrite)
        if (state.drop === 'before') return route.abort()
        const result = campaignFixtureMutation(state, request.method(), suffix, body)
        writeHold?.completed.resolve()
        if (state.drop === 'after') return route.abort()
        if (state.invalidAcknowledgement && !result.status) return json(route, { ...result.data, version: 0 })
        if (state.dropTranslationAcknowledgement && !result.status) return json(route, { ...result.data, translations: [] })
        return (result.status ? fail(route, result.status, result.code) : json(route, result.data)).catch(() => {})
      }
      if (p === '/api/v1/public/restaurants/1' || p === '/api/v1/restaurants/1') return json(route, fixtureRestaurant)
      if (p === '/api/v1/public/restaurants/2') return json(route, { ...fixtureRestaurant, id: 2, name: 'QA second restaurant' })
      if (p.endsWith('/restaurants/1/menu') || p.endsWith('/restaurants/1/tables')) return json(route, [])
      return json(route, [])
    }
    let file
    if (p === '/fixture-restaurant.png') file = process.env.CAMPAIGN_PREVIEW_RESTAURANT_PHOTO || path.join(dist, 'ecafe-icon.png')
    else file = path.resolve(dist, path.extname(p) ? p.slice(1) : 'index.html')
    if (!file || !fs.existsSync(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' }[path.extname(file)] || 'application/octet-stream' })
  })
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => state.errors.push(e.message))
  await page.goto(origin + (manager ? '/admin/restaurants/1/campaigns' : '/restaurants/1'))
  const tr = key => catalogs[language]['ui.restaurantCampaigns.' + key]
  if (manager && role === 3) await page.locator('.campaign-management-list article').first().waitFor()
  if (!manager) await page.locator('.restaurant-campaign-card').first().waitFor()
  return { page, context, state, tr, async close() { await context.close(); check(state.errors, []) } }
}
async function createDraft(f, title = 'QA new draft') { await f.page.getByRole('button', { name: f.tr('new'), exact: true }).click(); await f.page.locator('#campaign-title').fill(title); await f.page.locator('#campaign-description').fill('Plain description for the QA draft.') }
async function save(f) { await f.page.getByRole('button', { name: f.tr('saveDraft'), exact: true }).click() }
async function uiLanguage(f, language) {
  await f.page.locator('.language-switcher-trigger').click()
  await f.page.locator(`.language-switcher-option[lang="${language}"]`).click()
}
async function capture(f, name) {
  await f.page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    await Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => {})))
  })
  await f.page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); screenshots++
  check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
  check((await f.page.locator('main').innerText()).includes('ui.restaurantCampaigns.'), false)
}
async function verifyImageFrames() {
  for (const manager of [false, true]) {
    const f = await fixture({ manager, role: manager ? 3 : 5 })
    for (const [shape, width, height] of [['poster', 900, 600], ['wide', 1200, 300], ['portrait', 300, 900]]) {
      // Bounded synthetic images mark every edge; the reported poster can also be supplied locally.
      const poster = shape === 'poster' && process.env.CAMPAIGN_POSTER_PATH
      f.state.imageBytes = poster ? fs.readFileSync(poster) : Buffer.from(await f.page.evaluate(([w, h]) => {
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
        const c = canvas.getContext('2d'); c.fillStyle = '#fafafa'; c.fillRect(0, 0, w, h)
        c.fillStyle = '#bc2020'; c.fillRect(0, 0, w, 20); c.fillRect(0, h - 20, w, 20)
        c.fillStyle = '#00754a'; c.fillRect(0, 0, 20, h); c.fillRect(w - 20, 0, 20, h)
        c.fillStyle = '#111'; c.font = '24px sans-serif'; c.fillText(`${w} x ${h}`, 30, 60)
        return canvas.toDataURL('image/png').split(',')[1]
      }, [width, height]), 'base64')
      await f.page.reload()
      if (manager) {
        await f.page.locator('.campaign-management-list article').filter({ hasText: 'QA breakfast campaign' }).getByRole('button', { name: f.tr('edit'), exact: true }).click()
        await f.page.getByRole('button', { name: f.tr('preview'), exact: true }).click()
      }
      const photo = f.page.locator('.restaurant-campaign-photo').first()
      await photo.scrollIntoViewIfNeeded()
      await photo.evaluate(image => image.decode())
      for (const viewport of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
        await f.page.setViewportSize({ width: viewport, height: 1050 })
        await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
        await photo.scrollIntoViewIfNeeded()
        const card = photo.locator('..')
        await card.screenshot({ path: path.join(shots, `image-${manager ? 'preview' : 'public'}-${shape}-${viewport}-${theme}.png`), animations: 'disabled' }); screenshots++
        const geometry = await photo.evaluate(image => {
          const box = image.getBoundingClientRect(), style = getComputedStyle(image)
          const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight)
          return { fit: style.objectFit, boxRatio: box.width / box.height, contained: image.naturalWidth * scale <= box.width + 1 && image.naturalHeight * scale <= box.height + 1, width: image.naturalWidth, height: image.naturalHeight }
        })
        check(geometry.fit, 'contain', 'All poster edges must remain visible, never cover/crop')
        check(Math.abs(geometry.boxRatio - 1.5) < 0.02, true, 'Public, mobile and preview share a stable 3:2 frame')
        check(geometry.contained && geometry.width > 0 && geometry.height > 0, true)
        check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
      }
    }
    await f.close()
  }
}
try {
  {
    const f = await fixture(); await createDraft(f, 'QA base title')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click()
    await f.page.locator('#campaign-title').fill('English campaign')
    await f.page.getByRole('tab', { name: 'RU', exact: true }).click()
    await f.page.locator('#campaign-description').fill('Русское описание')
    await f.page.getByRole('button', { name: f.tr('preview'), exact: true }).click()
    check(await f.page.locator('.campaign-editor-preview h3').innerText(), 'QA base title', 'Blank RU title falls back independently')
    check(await f.page.locator('.campaign-editor-preview .restaurant-campaign-full').innerText(), 'Русское описание')
    await f.page.setViewportSize({ width: 320, height: 1050 }); await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark')
    await capture(f, 'translation-ru-320-dark')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click()
    check(await f.page.locator('#campaign-title').inputValue(), 'English campaign')
    await f.page.locator('#campaign-title').fill('x'.repeat(121))
    await f.page.getByRole('tab', { name: 'AZ', exact: true }).click()
    await save(f)
    check(f.state.writes.length, 0)
    check(await f.page.getByRole('tab', { name: 'EN', exact: true }).getAttribute('aria-selected'), 'true')
    check(await f.page.locator('#campaign-title').evaluate(el => el === document.activeElement), true)
    await f.page.locator('#campaign-title').fill('English campaign')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).focus(); await f.page.keyboard.press('ArrowRight')
    check(await f.page.getByRole('tab', { name: 'RU', exact: true }).getAttribute('aria-selected'), 'true')
    await f.page.keyboard.press('Home'); check(await f.page.getByRole('tab', { name: 'AZ', exact: true }).getAttribute('aria-selected'), 'true')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click()
    await f.page.setViewportSize({ width: 1440, height: 1050 }); await f.page.evaluate(() => document.documentElement.dataset.theme = 'light')
    await capture(f, 'translation-en-1440-light')
    f.state.drop = 'before'; await save(f)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.getByRole('tab', { name: 'EN', exact: true }).isDisabled(), true)
    const request = f.state.writes[0].body
    check(request.translations, [{ languageCode: 'en', title: 'English campaign', body: null }, { languageCode: 'ru', title: null, body: 'Русское описание' }])
    f.state.drop = ''; await f.page.reload(); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByRole('button', { name: f.tr('retrySame'), exact: true }).click()
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.writes[1].body, request, 'Reload retry preserves UUID and every translation field')
    check(f.state.records.filter(row => row.title === 'QA base title').length, 1)
    await f.page.getByRole('tab', { name: 'RU', exact: true }).click(); check(await f.page.locator('#campaign-description').inputValue(), 'Русское описание')
    await f.page.locator('#campaign-description').fill('')
    await f.page.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click(); await f.page.getByText(f.tr('saved'), { exact: true }).waitFor()
    check(f.state.records.at(-1).translations, [{ languageCode: 'en', title: 'English campaign', body: null }], 'Explicit full replacement removes omitted blank RU row')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); await f.page.locator('#campaign-title').fill('')
    await f.page.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click()
    await f.page.waitForFunction(() => document.querySelector('.campaign-editor-form[aria-busy="false"]'))
    check(f.state.writes.at(-1).body.translations, [], 'Explicit empty translations clears extras')
    check(f.state.records.at(-1).translations, [])
    await f.close()
  }
  {
    const f = await fixture({ manager: false, role: 5, language: 'en', width: 390 })
    f.state.records[0].translations = [{ languageCode: 'en', title: 'English title only', body: null }, { languageCode: 'ru', title: null, body: 'Только русский текст' }]
    await f.page.reload(); await f.page.getByRole('heading', { name: 'English title only', exact: true }).waitFor()
    const card = f.page.locator('.restaurant-campaign-card').first()
    check(await card.locator('p').innerText(), f.state.records[0].body)
    check(f.state.requests.some(request => request.language === 'en' && request.p.includes('/public/')), true)
    await capture(f, 'public-en-field-fallback-390')
    await uiLanguage(f, 'ru'); await f.page.getByText('Только русский текст', { exact: true }).waitFor()
    check(await card.locator('h3').innerText(), f.state.records[0].title)
    await f.page.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(f, 'public-ru-field-fallback-390-dark')
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f, 'QA translation acknowledgement')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); await f.page.locator('#campaign-title').fill('Accepted English')
    f.state.dropTranslationAcknowledgement = true; await save(f)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0, 'Missing translation acknowledgement is not successful save')
    check(await f.page.getByRole('tab', { name: 'EN', exact: true }).isDisabled(), true)
    f.state.dropTranslationAcknowledgement = false
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click(); await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click()
    check(await f.page.locator('#campaign-title').inputValue(), 'Accepted English'); check(f.state.writes.length, 1)
    await f.close()
  }
  {
    const f = await fixture(), legacy = { requestId: 'be3a9f44-b503-487e-8352-f5a94fb42166', title: 'Legacy pending draft', body: 'Existing intent without translations.', imageFileId: null }
    await f.page.evaluate(body => sessionStorage.setItem('ecafe.campaignIntent.v1:42:campaign-qa-session:3:1', JSON.stringify(body)), legacy)
    await f.page.reload(); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByRole('button', { name: f.tr('retrySame'), exact: true }).click(); await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.writes[0].body, legacy, 'Legacy pending body is not rewritten with an empty translations array')
    check(f.state.records.at(-1).translations, [])
    await f.close()
  }
  {
    const f = await fixture({ manager: false, role: 5 })
    const base = f.state.records[0]
    f.state.records = Array.from({ length: 33 }, (_, i) => ({ ...base, id: i + 1, title: `AZ ${i + 1}`, translations: [{ languageCode: 'en', title: `English ${i + 1}`, body: null }, { languageCode: 'ru', title: `Русский ${i + 1}`, body: null }] }))
    await f.page.reload(); await f.page.getByRole('button', { name: f.tr('moreCampaigns'), exact: true }).click()
    await f.page.waitForFunction(() => document.querySelectorAll('.restaurant-campaign-card').length === 33)
    const heldEnglish = { started: deferred(), release: deferred() }; f.state.readHold = heldEnglish
    await uiLanguage(f, 'en'); await heldEnglish.started.promise
    check(await f.page.locator('.restaurant-campaign-card').count(), 0, 'Old locale page is not shown while new locale is pending')
    await uiLanguage(f, 'ru'); await f.page.getByRole('heading', { name: 'Русский 33', exact: true }).waitFor()
    check(await f.page.locator('.restaurant-campaign-card').count(), 30, 'Locale change resets cursor to the first page')
    f.state.records = f.state.records.map(row => ({ ...row, translations: [{ languageCode: 'en', title: `Fresh English ${row.id}`, body: null }] }))
    await uiLanguage(f, 'en'); await f.page.getByRole('heading', { name: 'Fresh English 33', exact: true }).waitFor()
    heldEnglish.release.resolve()
    check(await f.page.locator('.restaurant-campaign-card').first().locator('h3').innerText(), 'Fresh English 33', 'Old EN response cannot overwrite fresh EN after EN/RU/EN ABA')
    check(f.state.requests.filter(request => request.p.includes('/public/') && request.language === 'en').every(request => request.query === ''), true)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f); f.state.drop = 'before'
    check(await f.page.evaluate(async () => (await fetch('/api/v1/files/upload', { method: 'POST' })).status), 404, 'Wrong plural route is not accepted by the mock API')
    await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.locator('.campaign-editor-form button[type=submit]').innerText(), f.tr('saveDraft'), 'Blocked is not an active save')
    check(await f.page.locator('.campaign-editor-form').getAttribute('aria-busy'), 'false')
    check(await f.page.locator('#campaign-title').isDisabled(), true, 'Unknown campaign result must remain locked')
    await f.close()
  }
  for (const [failUpload, language, width, theme] of [['503', 'az', 1440, 'light'], ['network', 'en', 390, 'dark'], ['invalid', 'ru', 320, 'dark']]) {
    const f = await fixture({ language, width }); await createDraft(f, 'QA upload failure')
    await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
    f.state.failUpload = failUpload
    await f.page.locator('#campaign-image').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV0cAAAAASUVORK5CYII=', 'base64') })
    await save(f); await f.page.getByText(f.tr('uploadFailed'), { exact: true }).waitFor()
    check(f.state.writes.length, 0, 'Failed upload must not create or edit a campaign')
    check(await f.page.locator('#campaign-title').inputValue(), 'QA upload failure')
    check(await f.page.locator('#campaign-title').isEnabled(), true)
    check(await f.page.locator('#campaign-image').evaluate(input => input.files.length), 1)
    check(await f.page.getByRole('button', { name: f.tr('check'), exact: true }).count(), 0, 'No false reconciliation without an operation')
    check(await f.page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ecafe.campaignIntent.')).length), 0)
    await capture(f, `upload-failed-${failUpload}`)
    f.state.failUpload = ''; await save(f); await f.page.getByText(f.tr('saved'), { exact: true }).waitFor()
    check(f.state.uploads, 2, 'Only an explicit retry uploads again')
    check(f.state.writes.length, 1)
    await f.close()
  }
  for (const status of ['401', '403']) {
    const f = await fixture(); await createDraft(f); f.state.failUpload = status
    await f.page.locator('#campaign-image').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV0cAAAAASUVORK5CYII=', 'base64') })
    await save(f); await f.page.getByText(f.tr('denied'), { exact: true }).waitFor()
    check(await f.page.locator('#campaign-title').isDisabled(), true, 'Auth denial cannot unlock mutation')
    check(await f.page.locator('.campaign-editor-form').getAttribute('aria-busy'), 'false')
    check(await f.page.getByRole('button', { name: f.tr('check'), exact: true }).count(), 0)
    check(f.state.uploads, 1); check(f.state.writes.length, 0, 'No automatic auth replay or campaign write')
    await f.close()
  }
  {
    const f = await fixture()
    await f.page.locator('.campaign-management-list article').first().getByRole('button', { name: f.tr('edit'), exact: true }).click()
    await f.page.locator('#campaign-title').fill('Retained edit after upload failure'); f.state.failUpload = '503'
    await f.page.locator('#campaign-image').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV0cAAAAASUVORK5CYII=', 'base64') })
    await f.page.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click()
    await f.page.getByText(f.tr('uploadFailed'), { exact: true }).waitFor()
    check(await f.page.locator('#campaign-title').inputValue(), 'Retained edit after upload failure')
    check(await f.page.locator('#campaign-title').isEnabled(), true)
    check(await f.page.getByRole('button', { name: f.tr('check'), exact: true }).count(), 0)
    check(f.state.writes.length, 0)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f, 'QA malformed acknowledgement')
    f.state.invalidAcknowledgement = true; await save(f)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.locator('.campaign-editor-form button[type=submit]').innerText(), f.tr('saveDraft'))
    check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0)
    const requestId = f.state.writes[0].body.requestId
    f.state.invalidAcknowledgement = false
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.writes.length, 1); check(f.state.receipts.get(requestId).id, f.state.records.at(-1).id)
    await f.close()
  }
  {
    const f = await fixture(), hold = { started: deferred(), release: deferred(), completed: deferred() }
    await f.page.clock.install()
    await createDraft(f, 'QA timed-out save')
    f.state.hold = hold
    await save(f); await hold.started.promise
    const requestId = f.state.writes[0].body.requestId
    await f.page.clock.runFor(60_001)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0, 'Deadline is not proof the save failed or succeeded')
    check(await f.page.locator('.campaign-editor-form').getAttribute('aria-busy'), 'false')
    check(await f.page.locator('#campaign-title').isDisabled(), true, 'Unknown write keeps the existing intent locked')
    check(f.state.writes.length, 1, 'Deadline does not replay a campaign write')
    hold.release.resolve(); await hold.completed.promise
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.writes.length, 1); check(f.state.receipts.get(requestId).id, f.state.records.at(-1).id)
    await f.close()
  }
  await verifyImageFrames()
  for (const drop of ['before', 'after', 'conflict']) {
    const f = await fixture();
    const row = f.page.locator('.campaign-management-list article').first();
    await row.getByRole('button', { name: f.tr('unpublish'), exact: true }).click();
    if (drop === 'conflict') f.state.records[0].version++; else f.state.drop = drop;
    await f.page.locator('.campaign-publish-confirm').getByRole('button', { name: f.tr('confirm'), exact: true }).click();
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor();
    f.state.drop = '';
    await f.page.locator('.campaign-publish-confirm').getByRole('button', { name: f.tr('cancel'), exact: true }).click();
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click();
    await f.page.getByText(f.tr('reviewCurrent'), { exact: true }).waitFor();
    check(await f.page.locator('.campaign-publish-confirm').count(), 0, 'Recovery retires the stale publication confirmation');
    check(f.state.writes.length, 1, 'Checking an uncertain publication never sends a write');
    check(await f.page.locator('#campaign-title').inputValue(), 'QA restaurant news');
    await f.close();
  }
  for (const language of ['az', 'en', 'ru']) {
    const f = await fixture({ language, manager: false, role: 5 })
    check(await f.page.locator('.restaurant-campaign-card').count(), 2)
    check(await f.page.locator('.restaurant-campaign-card.text-only img').count(), 0)
    check(await f.page.getByRole('link', { name: f.tr('manage'), exact: true }).count(), 0)
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) { await f.page.setViewportSize({ width, height: 1050 }); await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme); await capture(f, `public-${language}-${width}-${theme}`) }
    await f.page.locator('.restaurant-campaign-reading summary').click(); check(await f.page.locator('.restaurant-campaign-reading details').evaluate(el => el.open), true)
    check(await f.page.locator('.restaurant-profile-navigation button').count(), 2)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f)
    await f.page.locator('#campaign-title').fill(' '); await save(f); check(f.state.writes.length, 0); check(await f.page.locator('#campaign-title').evaluate(el => el === document.activeElement), true)
    await f.page.locator('#campaign-title').fill('x'.repeat(121)); await save(f); check(f.state.writes.length, 0)
    await f.page.locator('#campaign-title').fill('QA new draft'); await f.page.locator('#campaign-description').fill('x'.repeat(601)); await save(f); check(f.state.writes.length, 0)
    await f.page.locator('#campaign-description').fill('Plain description.')
    await f.page.locator('#campaign-image').setInputFiles({ name: 'unsafe.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }); await save(f); check(f.state.uploads, 0); check(f.state.writes.length, 0)
    await f.page.locator('#campaign-image').setInputFiles([]); await f.page.getByRole('button', { name: f.tr('preview'), exact: true }).click(); await f.page.locator('.campaign-editor-preview .restaurant-campaign-card').waitFor()
    check(f.state.writes.length, 0, 'Preview does not publish or save')
    await capture(f, 'manager-draft-az-1440')
    await save(f); await f.page.getByText(f.tr('saved'), { exact: true }).waitFor(); check(f.state.writes.length, 1); check(f.state.records.at(-1).isPublished, false)
    const row = f.page.locator('.campaign-management-list article').filter({ hasText: 'QA new draft' })
    await row.getByRole('button', { name: f.tr('publish'), exact: true }).click(); check(await f.page.locator('.campaign-publish-confirm h2').evaluate(el => el === document.activeElement), true)
    await f.page.keyboard.press('Escape'); check(await f.page.locator('.campaign-publish-confirm').count(), 0)
    check(await row.getByRole('button', { name: f.tr('publish'), exact: true }).evaluate(el => el === document.activeElement), true)
    await row.getByRole('button', { name: f.tr('publish'), exact: true }).click()
    await f.page.getByRole('button', { name: f.tr('confirm'), exact: true }).click(); await f.page.getByText(catalogs.az['ui.campaignDiscovery.queued'], { exact: true }).waitFor(); check(f.state.records.at(-1).isPublished, true)
    await row.getByRole('button', { name: f.tr('unpublish'), exact: true }).click(); await f.page.getByRole('button', { name: f.tr('confirm'), exact: true }).click(); await f.page.getByText(f.tr('unpublished'), { exact: true }).waitFor(); check(f.state.records.at(-1).isPublished, false)
    check(campaignFixtureRead(f.state, true).items.some(r => r.title === 'QA new draft'), false)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f, 'QA image draft')
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV0cAAAAASUVORK5CYII=', 'base64')
    await f.page.locator('#campaign-image').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: png })
    await save(f); await f.page.getByText(f.tr('saved'), { exact: true }).waitFor()
    check(f.state.uploads, 1); check(f.state.writes[0].body.imageFileId, 72)
    check(Object.keys(f.state.writes[0].body).sort(), ['body', 'imageFileId', 'requestId', 'title', 'translations'])
    check(f.state.records.at(-1).isPublished, false)
    await f.close()
  }
  {
    const f = await fixture(), hold = { started: deferred(), release: deferred() }
    f.state.imageHold = hold
    await f.page.locator('.campaign-management-list article').filter({ hasText: 'QA breakfast campaign' }).getByRole('button', { name: f.tr('edit'), exact: true }).click()
    await hold.started.promise; await f.page.locator('#campaign-title').fill('Typed while photo is loading')
    hold.release.resolve(); await f.page.getByRole('button', { name: f.tr('preview'), exact: true }).click()
    await f.page.locator('.campaign-editor-preview img').waitFor()
    check(await f.page.locator('#campaign-title').inputValue(), 'Typed while photo is loading', 'Late photo cannot rehydrate or erase draft text')
    check(f.state.imageHeaders.some(h => h.authorization?.startsWith('Bearer ')), true, 'Manager photo uses authenticated blob request')
    await f.page.getByRole('button', { name: f.tr('removeImage'), exact: true }).click(); check(await f.page.locator('.campaign-editor-preview img').count(), 0)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f); f.state.failWrite = 'CampaignInvalid'
    await save(f); await f.page.getByText(f.tr('invalid'), { exact: true }).waitFor()
    check(await f.page.locator('#campaign-title').inputValue(), 'QA new draft'); check(await f.page.locator('#campaign-title').isEnabled(), true)
    check(f.state.records.length, 2); check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0)
    f.state.failWrite = ''; await save(f); await f.page.getByText(f.tr('saved'), { exact: true }).waitFor(); check(f.state.records.length, 3)
    await f.close()
  }
  {
    const f = await fixture({ manager: false, role: 5 }); f.state.brokenImage = true; await f.page.reload()
    await f.page.waitForFunction(() => document.querySelectorAll('.restaurant-campaign-card.text-only').length === 2)
    check(await f.page.locator('.restaurant-campaign-photo').count(), 0, 'Failed photo collapses to real text-only content')
    f.state.failRead = true; await f.page.reload(); await f.page.getByText(f.tr('loadFailed'), { exact: true }).waitFor(); check(await f.page.locator('.restaurant-profile-navigation button').count(), 2)
    f.state.failRead = false; f.state.records = []; await f.page.getByRole('button', { name: f.tr('retry'), exact: true }).click(); await f.page.getByText(f.tr('empty'), { exact: true }).waitFor()
    check(await f.page.locator('.restaurant-campaign-card').count(), 0)
    await f.close()
  }
  {
    const f = await fixture({ manager: false, role: 5 }), hold = { started: deferred(), release: deferred() }
    f.state.records.push({ ...f.state.records[0], id: 9, restaurantId: 2, title: 'Only the second restaurant' }); f.state.readHold = hold
    await f.page.reload(); await hold.started.promise
    await f.page.evaluate(() => { history.pushState({ ...history.state, key: 'qa-next' }, '', '/restaurants/2'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
    await f.page.getByRole('heading', { name: 'Only the second restaurant', exact: true }).waitFor(); hold.release.resolve()
    check(await f.page.locator('.restaurant-campaign-card').count(), 1); check(await f.page.locator('.restaurant-campaign-card h3').innerText(), 'Only the second restaurant')
    await f.close()
  }
  for (const drop of ['before', 'after']) {
    const f = await fixture(); await createDraft(f); f.state.drop = drop; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    const id = f.state.writes[0].body.requestId; check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0)
    f.state.drop = ''; await f.page.reload(); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    if (drop === 'before') { await f.page.getByRole('button', { name: f.tr('retrySame'), exact: true }).click(); check(f.state.writes.at(-1).body.requestId, id) }
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor(); check(f.state.records.filter(r => r.title === 'QA new draft').length, 1)
    await f.close()
  }
  {
    const f = await fixture(); await createDraft(f, 'QA image recovery')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); await f.page.locator('#campaign-title').fill('English image recovery')
    await f.page.locator('#campaign-image').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV0cAAAAASUVORK5CYII=', 'base64') })
    f.state.drop = 'after'; await save(f); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).waitFor()
    const body = f.state.writes[0].body
    check(body.imageFileId, 72); check(f.state.records.filter(row => row.title === body.title).length, 1)
    f.state.drop = ''; await f.page.reload(); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.uploads, 1, 'Unknown image create is recovered without reupload')
    check(f.state.writes.length, 1, 'Recovery reads the same intent without a new create')
    check(f.state.requests.some(request => request.method === 'DELETE'), false)
    check(f.state.records.at(-1).imageFileId, 72)
    check(f.state.records.at(-1).translations, [{ languageCode: 'en', title: 'English image recovery', body: null }])
    await f.close()
  }
  {
    const f = await fixture(), hold = { started: deferred(), release: deferred(), completed: deferred() }
    await createDraft(f, 'QA late create'); await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); await f.page.locator('#campaign-title').fill('English late create'); f.state.hold = hold
    await save(f); await hold.started.promise
    check(await f.page.locator('.campaign-editor-form button[type=submit]').isDisabled(), true)
    check(f.state.writes.length, 1, 'Single-flight blocks repeat save')
    await f.page.evaluate(() => { history.pushState({ ...history.state, key: 'foreign' }, '', '/admin/restaurants/2/campaigns'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
    await f.page.getByText(f.tr('denied'), { exact: true }).waitFor(); hold.release.resolve(); await hold.completed.promise
    check(await f.page.locator('.campaign-editor-form').count(), 0)
    check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0, 'Late write cannot announce success in another scope')
    await f.page.goto(origin + '/admin/restaurants/1/campaigns'); await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click()
    await f.page.getByText(f.tr('recovered'), { exact: true }).waitFor()
    check(f.state.writes.length, 1); check(f.state.records.filter(row => row.title === 'QA late create').length, 1)
    check(f.state.records.at(-1).translations, [{ languageCode: 'en', title: 'English late create', body: null }])
    await f.close()
  }
  for (const [language, width, theme] of [['az', 320, 'light'], ['en', 390, 'dark'], ['ru', 320, 'dark']]) {
    const f = await fixture({ language, width }); await createDraft(f)
    await f.page.evaluate(t => document.documentElement.dataset.theme = t, theme)
    await f.page.getByRole('button', { name: f.tr('preview'), exact: true }).click()
    await capture(f, `manager-${language}-${width}-${theme}`)
    check(await f.page.locator('.campaign-editor-form button[type=submit]').boundingBox().then(box => box.height >= 44), true)
    await f.close()
  }
  {
    const f = await fixture({ manager: false, role: 5, width: 720, deviceScaleFactor: 2 })
    const base = f.state.records[0]
    f.state.records = Array.from({ length: 33 }, (_, index) => ({ ...base, id: index + 1, title: 'LongWord'.repeat(15), body: '<script>window.__campaignInjected=true</script>' + ' Plain text.'.repeat(46) }))
    await f.page.reload(); await f.page.getByRole('button', { name: f.tr('moreCampaigns'), exact: true }).waitFor()
    check(await f.page.locator('.restaurant-campaign-card').count(), 30)
    await f.page.getByRole('button', { name: f.tr('moreCampaigns'), exact: true }).click()
    await f.page.waitForFunction(() => document.querySelectorAll('.restaurant-campaign-card').length === 33)
    check(f.state.requests.some(request => request.query === '?beforeId=4'), true)
    check(await f.page.locator('.restaurant-campaign-card').count(), 33)
    check(await f.page.evaluate(() => window.__campaignInjected === undefined), true, 'Content stays escaped plain text')
    check(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, '200-percent-equivalent 720 CSS-pixel layout with long content fits')
    await f.close()
  }
  {
    const f = await fixture({ language: 'en' }); await f.page.locator('.campaign-management-list article').first().getByRole('button', { name: f.tr('edit'), exact: true }).click()
    await f.page.locator('#campaign-title').fill('Unsent draft title')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); await f.page.locator('#campaign-title').fill('Unsent English')
    f.state.records[0].version++; f.state.records[0].translations = [{ languageCode: 'en', title: 'Server English latest', body: null }]
    await f.page.getByRole('button', { name: f.tr('saveChanges'), exact: true }).click(); await f.page.getByText(f.tr('changed'), { exact: true }).waitFor()
    check(await f.page.locator('#campaign-title').inputValue(), 'Unsent English')
    check(await f.page.getByRole('tab', { name: 'EN', exact: true }).isDisabled(), true)
    check(f.state.writes[0].body.title, 'Unsent draft title')
    check(await f.page.getByText(f.tr('saved'), { exact: true }).count(), 0)
    await f.page.getByRole('button', { name: f.tr('check'), exact: true }).click(); await f.page.getByText(f.tr('reviewCurrent'), { exact: true }).waitFor(); check(await f.page.locator('#campaign-title').inputValue(), 'QA restaurant news')
    await f.page.getByRole('tab', { name: 'EN', exact: true }).click(); check(await f.page.locator('#campaign-title').inputValue(), 'Server English latest')
    await f.close()
  }
  for (const role of [1, 2, 4, 5, 6]) { const f = await fixture({ role }); check(f.state.writes.length, 0); check(await f.page.locator('.campaign-editor-form').count(), 0); await f.close() }
  console.log(`PASS ${checks} campaign browser assertions; ${screenshots} screenshots (mock API, actual built app)`)
} finally { await browser.close() }
