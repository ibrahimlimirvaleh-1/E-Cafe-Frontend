import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { catalogFixturePage, catalogGroups } from './catalog-filters-fixtures.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const origin = process.env.CATALOG_PREVIEW_URL || 'http://127.0.0.1:5284'
const output = path.resolve(process.env.CATALOG_POLISH_OUTPUT || 'dist/catalog-polish')
fs.mkdirSync(output, { recursive: true })
let checks = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const catalogs = Object.fromEntries(['az', 'en', 'ru'].map(l => [l, JSON.parse(fs.readFileSync('src/shared/i18n/catalog/' + l + '.json'))]))
try {
  for (const [width, language, theme, motion] of [[1440, 'az', 'light', 'no-preference'], [1440, 'az', 'dark', 'reduce'], [375, 'en', 'light', 'no-preference'], [320, 'ru', 'dark', 'reduce']]) {
    let requests = 0, hold = null
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: motion })
    await page.addInitScript(l => localStorage.setItem('ecafe.language', l), language)
    await page.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/api/v1/public/restaurants/groups') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: catalogGroups }) })
      if (url.pathname === '/api/v1/public/restaurants') {
        requests++
        if (hold) { const wait = hold; hold = null; wait.started(); await wait.promise }
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: catalogFixturePage(url.searchParams) }) }).catch(() => {})
      }
      if (url.pathname.includes('/localization/preference')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { language } }) })
      return route.continue()
    })
    const errors = []; page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin)
    await page.waitForFunction(() => document.querySelectorAll('.restaurant-card').length === 10)
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme)
    await page.waitForFunction(() => document.querySelector('.restaurant-card img').naturalWidth > 0)
    const metrics = await page.locator('.restaurant-card').evaluateAll(cards => cards.map(card => {
      const r = card.getBoundingClientRect(), media = card.querySelector('.restaurant-card-media').getBoundingClientRect(), cta = card.querySelector('.catalog-card-view').getBoundingClientRect()
      return { height: r.height, width: r.width, ratio: media.width / media.height, bottomInset: r.bottom - cta.bottom }
    }))
    check(Math.max(...metrics.map(m => m.height)) - Math.min(...metrics.map(m => m.height)) < 2, true, 'Title/brand/phone/photo variations and last row have consistent card footprints')
    check(metrics.every(m => Math.abs(m.ratio - 16 / 9) < .01), true, 'All compact photo boxes use 16:9')
    check(Math.max(...metrics.map(m => m.bottomInset)) - Math.min(...metrics.map(m => m.bottomInset)) < 1, true, 'CTA/footer placement is consistent')
    const fullName = await page.locator('.restaurant-card h2 a').nth(2).textContent()
    check(await page.getByRole('link', { name: fullName, exact: true }).count(), 1, 'Full long name remains accessible')
    const search = page.getByRole('searchbox')
    const searchStyle = () => search.evaluate(el => { const s = getComputedStyle(el), w = getComputedStyle(el.closest('label')); return { border: s.borderWidth, outline: s.outlineStyle, shadow: s.boxShadow, wrapperShadow: w.boxShadow, width: el.closest('label').getBoundingClientRect().width } })
    const unfocused = await searchStyle()
    await search.click(); const focused = await searchStyle()
    check(focused.border, '0px'); check(focused.outline, 'none'); check(focused.shadow, 'none'); check(focused.wrapperShadow !== 'none', true)
    check(focused.width, unfocused.width, 'Focus does not change geometry')
    await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); check((await searchStyle()).outline, 'none')
    await page.screenshot({ path: path.join(output, `after-${language}-${width}-${theme}.png`) })
    if (width <= 760) {
      await page.locator('.catalog-mobile-trigger').focus(); await page.keyboard.press('Enter')
      await page.locator('dialog[open]').waitFor()
    } else await page.locator('.catalog-filter-panel').waitFor()
    const n = requests
    await page.locator('input[value="maximum"]').check()
    await page.locator('#catalog-maximum').fill('12,5')
    check(requests, n, 'Filter editing is still draft only')
    check(await page.locator('.catalog-apply').getAttribute('data-pending'), 'true')
    check(await page.locator('.catalog-draft-state').innerText(), catalogs[language]['ui.catalogFilters.notApplied'])
    await page.locator('input[value="all"]').check()
    await page.locator('#catalog-maximum').waitFor({ state: 'hidden' })
    check(await page.locator('#catalog-maximum').count(), 0, 'Conditional maximum is removed from the focus tree')
    if (motion === 'reduce') check(await page.locator('.catalog-apply').evaluate(el => getComputedStyle(el).transitionDuration), '0s')
    await page.locator('#catalog-group').selectOption('99')
    let release, started
    const startedPromise = new Promise(resolve => { started = resolve })
    hold = { started, promise: new Promise(resolve => { release = resolve }) }
    const gridBox = () => page.locator('.restaurant-grid').evaluate(el => ({ y: el.getBoundingClientRect().y + window.scrollY, height: el.getBoundingClientRect().height }))
    const gridBefore = await gridBox()
    await page.getByRole('button', { name: catalogs[language]['ui.catalogFilters.apply'], exact: true }).click()
    await startedPromise
    check(await page.locator('.restaurant-card').count(), 0, 'Old cards are never shown as the new query')
    check(await page.locator('.catalog-card-skeleton').count(), 10, 'Loading retains layout slots')
    const gridLoading = await gridBox()
    check(Math.abs(gridLoading.height - gridBefore.height) < gridBefore.height * .04, true, 'Loading retains grid height')
    if (width === 1440) check(Math.abs(gridLoading.y - gridBefore.y) < 2, true, 'First chip does not move the desktop grid')
    await page.screenshot({ path: path.join(output, `loading-${width}-${theme}.png`) })
    release()
    await page.waitForFunction(() => document.querySelectorAll('.restaurant-card').length === 1)
    check(Math.abs((await page.locator('.restaurant-card').boundingBox()).width - metrics[0].width) < 1, true, 'Single result retains column width')
    check(Math.abs((await page.locator('.restaurant-card').boundingBox()).height - metrics[0].height) < 2, true, 'Single result retains card footprint')
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No mobile overflow')
    check(errors, [])
    await page.close()
  }
  const handoff = JSON.parse(fs.readFileSync('docs/catalog-filter-polish-ui-messages.json'))
  for (const language of ['az', 'en', 'ru']) for (const [key, value] of Object.entries(handoff[language])) check(catalogs[language][key], value)
  console.log(`PASS ${checks} focused visual/focus/loading checks; 8 screenshots; actual built app, synthetic API only`)
} finally { await browser.close() }
