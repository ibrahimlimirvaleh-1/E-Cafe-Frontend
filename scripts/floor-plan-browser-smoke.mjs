import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { build } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const output = path.resolve(process.env.FLOOR_PLAN_OUTPUT || 'node_modules/.tmp/floor-plan-proof')
const compiled = path.join(output, 'built-fixture')
const fixture = 'scripts/fixtures/floor-plan/index.html'
const origin = 'http://127.0.0.1:59987'
fs.mkdirSync(output, { recursive: true })
await build({ logLevel: 'error', build: { outDir: compiled, emptyOutDir: false, rollupOptions: { input: fixture } } })
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
let checks = 0
const check = (value, message) => { assert.ok(value, message); checks++ }

async function open(width, theme, language, extra = '') {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 960 }, hasTouch: width < 600 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const file = path.resolve(compiled, url.pathname.slice(1))
    if (!file.startsWith(compiled + path.sep) || !fs.existsSync(file)) return route.abort()
    return route.fulfill({ path: file })
  })
  await page.goto(`${origin}/${fixture}?theme=${theme}&language=${language}${extra}`)
  return { page, async close() { check(!errors.length, errors.join('; ')); await context.close() } }
}

const markers = page => page.locator('.floor-plan-marker')
const counts = page => page.evaluate(() => window.floorPlanFixture)
const dialog = page => page.locator('.floor-plan-dialog[open]')
const opener = page => page.locator('.floor-plan-entry')
const choose = page => page.locator('.floor-plan-selection .ui-button-primary')
const copy = lang => JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`, 'utf8'))

try {
  for (const [width, theme, language] of [[320, 'light', 'az'], [390, 'dark', 'ru'], [1440, 'light', 'en']]) {
    const c = await open(width, theme, language)
    const { page } = c
    await opener(page).waitFor()
    check((await counts(page)).loads === 0, 'No image before opening')
    check(await opener(page).innerText() === copy(language)['ui.floorPlan.open'], 'Localized opener')
    await opener(page).focus()
    await page.keyboard.press('Enter')
    await markers(page).first().waitFor()
    check((await counts(page)).loads === 1, 'One image read on open')
    check(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'No wide dialog overflow')
    check((await markers(page).first().boundingBox()).width >= 44, '44px marker')
    await markers(page).nth(1).click()
    check(await choose(page).count() === 0, 'Occupied table has no choose action')
    await markers(page).nth(2).click()
    check(await choose(page).count() === 0, 'Insufficient capacity has no choose action')
    await markers(page).first().focus()
    await page.keyboard.press('Enter')
    check((await counts(page)).selections === 0, 'Reading a point does not select a table')
    check(await choose(page).innerText() === copy(language)['ui.floorPlan.choose'], 'Localized eligible action')
    await page.screenshot({ path: path.join(output, `booking-${width}-${theme}.png`) })
    await choose(page).click()
    await page.locator('.floor-plan-selection [role=alert]').waitFor()
    check((await counts(page)).selections === 1, 'Unavailable on recheck does not transition')
    await page.locator('.floor-plan-zoom button').last().click()
    check(await page.locator('.floor-plan-zoom output').innerText() === '150%', 'Zoom')
    await page.keyboard.press('Escape')
    check(await dialog(page).count() === 0, 'Escape closes the plan')
    check(await opener(page).evaluate(node => document.activeElement === node), 'Focus returns')
    await c.close()
  }
  const retry = await open(320, 'light', 'az', '&fail')
  await opener(retry.page).click()
  await retry.page.locator('.floor-plan-message[role=alert]').waitFor()
  check(await retry.page.locator('.floor-plan-footer button').isEnabled(), 'List remains reachable on image failure')
  await retry.page.locator('.floor-plan-message button').click()
  await markers(retry.page).first().waitFor()
  check((await counts(retry.page)).loads === 2, 'Retry loads a new image')
  await retry.close()

  const late = await open(390, 'light', 'az', '&slow')
  await opener(late.page).click()
  await late.page.waitForFunction(() => window.floorPlanFixture.loads === 1)
  await late.page.keyboard.press('Escape')
  await late.page.waitForFunction(() => window.floorPlanFixture.aborts === 1)
  check(await dialog(late.page).count() === 0, 'In-flight image aborted on close')
  await late.close()

  const editor = await open(320, 'dark', 'az', '&editor')
  const { page } = editor
  await markers(page).first().waitFor()
  await page.locator('.floor-plan-editor select').focus()
  await page.keyboard.press('ArrowDown')
  await page.locator('.floor-plan-editor input').first().fill('15')
  await page.locator('.floor-plan-editor input').last().fill('28')
  await page.locator('.floor-plan-editor-actions button').first().focus()
  await page.keyboard.press('Enter')
  await page.locator('.floor-plan-editor select').selectOption('2')
  check(await markers(page).first().evaluate(node => node.style.left) === '15%', 'Keyboard placement persists in draft')
  check(await page.locator('.floor-plan-editor').evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Editor fits 320 px')
  await page.screenshot({ path: path.join(output, 'editor-320-dark.png') })
  await editor.close()
  console.log(`PASS ${checks} synthetic built-component checks; screenshots in ${output}`)
} finally {
  await browser.close()
}
