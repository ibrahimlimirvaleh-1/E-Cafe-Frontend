import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const output = process.env.PAYMENTS_PREVIEW_OUTPUT || 'dist/payment-preview'; fs.mkdirSync(output, { recursive: true })
try {
  for (const role of ['waiter', 'owner']) {
    const page = await browser.newPage({ viewport: { width: role === 'waiter' ? 390 : 1440, height: 1000 }, reducedMotion: 'reduce' }), errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`http://127.0.0.1:5319/__preview/${role}`)
    if (role === 'waiter') { await page.locator('.payments-v2-entry').waitFor(); await page.locator('.payments-v2-entry input[type=radio]').last().focus(); await page.keyboard.press('Space'); assert.equal(await page.locator('.payments-v2-entry input[type=radio]').last().isChecked(), true) }
    else { await page.locator('.role-dashboard-report-kind-select select').selectOption('sales'); await page.locator('.role-dashboard-reports > .role-dashboard-report-table-scroll tbody tr').waitFor() }
    await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(output, `${role}.png`), fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    console.log(role, 'images', await page.locator('img').evaluateAll(images => images.map(image => ({ source: image.getAttribute('src'), loaded: image.complete && image.naturalWidth > 0 }))))
    assert.deepEqual(errors, []); await page.close()
  }
  console.log('PASS local HTTP preview, keyboard selection, layout and browser errors; no production API')
} finally { await browser.close() }
