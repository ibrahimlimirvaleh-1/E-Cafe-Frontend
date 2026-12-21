import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { feedbackFixture } from './feedback-fixture.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59983', dist = path.resolve('dist'), output = path.resolve(process.env.BRAND_OUTPUT || 'dist/brand-browser')
fs.mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
let checks = 0, screenshots = 0
const check = (value, message) => { assert.ok(value, message); checks++ }
try {
  for (const [width, mode] of [[320, 'customer'], [390, 'customer'], [1440, 'customer'], [320, 'admin'], [1440, 'admin'], [390, 'auth']]) for (const theme of ['light', 'dark']) {
    const fixture = feedbackFixture(mode === 'admin' ? 1 : 5, 'en'), errors = []
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' })
    await context.addInitScript(theme => { localStorage.setItem('ecafe.theme', theme); localStorage.setItem('ecafe.language', 'en') }, theme)
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url())
      if (url.origin !== origin || url.pathname.startsWith('/hubs/')) return route.abort()
      if (mode === 'auth' && url.pathname === '/api/v1/user/refresh') return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'SessionInvalid' }) })
      const response = await fixture.respond({ url: url.href, method: request.method(), headers: request.headers(), body: request.postData() || '' })
      if (response) return route.fulfill(response)
      const file = path.resolve(dist, path.extname(url.pathname) ? url.pathname.slice(1) : 'index.html')
      if (!file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' })
      return route.fulfill({ body: fs.readFileSync(file), contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream' })
    })
    await page.goto(origin + (mode === 'admin' ? '/admin/support-requests?threadId=2' : mode === 'auth' ? '/login' : '/requests?threadId=1'))
    await page.locator(mode === 'auth' ? 'form' : '.feedback-history').first().waitFor({ state: 'visible' })
    if (mode === 'admin' && width < 600) await page.locator('.admin-sidebar-menu').click()
    const brand = page.locator('.brand').first(), image = brand.locator(`.brand-icon-${theme}`)
    await image.waitFor({ state: 'visible' }); await image.evaluate(image => image.decode())
    check(await image.getAttribute('src') === `/brand/ecafe-mark-${theme}-v9.svg`, 'Exact v9 theme asset')
    check(await brand.locator(`.brand-icon-${theme === 'light' ? 'dark' : 'light'}`).isHidden(), 'Only one theme mark visible')
    check(await brand.getAttribute('aria-label') === (mode === 'admin' ? 'ECafe Admin' : 'ECafe'), 'Brand accessible name preserved')
    check(await image.evaluate(image => { const canvas = document.createElement('canvas'); canvas.width = 40; canvas.height = 28; const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0, 40, 28); const pixels = ctx.getImageData(0, 0, 40, 28).data; let ink = 0; for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 128) ink++; return ink > 150 && ink < 1000 }), 'Monogram is nonblank with transparent cutouts')
    const rect = await brand.locator('.axin-mark').boundingBox()
    check(rect.width === (width <= 600 ? 34 : 40) && rect.height === (width <= 600 ? 24 : 28), 'Stable responsive icon frame')
    check(await image.evaluate(image => getComputedStyle(image).transform === 'none'), 'No old raster crop or enlargement')
    check(await brand.locator('filter,svg,image').count() === 0, 'Old raster tint/filter removed')
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow')
    check(await page.locator('link[rel=icon]').evaluateAll(links => links.length === 2 && links.every(link => link.href.includes('axin-v9'))), 'Favicon cache version is updated')
    await page.screenshot({ path: path.join(output, `${mode}-${width}-${theme}.png`), fullPage: true }); screenshots++
    if (mode === 'admin' && width === 1440) {
      await page.locator('.admin-sidebar-collapse').click(); check(await image.isVisible(), 'Collapsed sidebar keeps icon'); check(await brand.locator('strong').isHidden(), 'Collapsed sidebar retains existing wordmark behavior')
    }
    if (mode === 'customer' && width === 390) {
      await page.goto(origin + '/restaurants/1')
      const fallback = page.locator('.restaurant-profile-cover > img')
      await page.waitForFunction(() => document.querySelector('.restaurant-profile-cover > img')?.getAttribute('src') === '/ecafe-icon.png?v=axin-v9')
      await fallback.evaluate(image => image.decode())
      check(await fallback.evaluate(image => image.naturalWidth === 512 && getComputedStyle(image).objectFit === 'contain'), 'Existing broken-image fallback uses uncropped v9 icon')
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
  const iconFiles = ['favicon.svg', 'favicon-dark.svg']
  for (const file of iconFiles) {
    const context = await browser.newContext(), page = await context.newPage()
    await page.route('**/*', route => route.fulfill({ contentType: 'image/svg+xml', body: fs.readFileSync(path.join('public', file)) }))
    await page.goto(origin + '/' + file)
    check(await page.locator('svg').count() === 1, 'Favicon SVG renders')
    await context.close()
  }
  const result = { checks, screenshots, passed: true, actualChrome: true, mockApi: true, buildIndexSha256: createHash('sha256').update(fs.readFileSync('dist/index.html')).digest('hex') }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(result, null, 2))
  console.log(`${checks} brand browser checks passed; ${screenshots} screenshots; mocked API only`)
} finally { await browser.close() }
