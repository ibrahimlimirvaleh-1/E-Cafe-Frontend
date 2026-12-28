import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://visit-reviews.test'
const output = path.resolve(process.env.VISIT_REVIEW_SHOTS || 'dist/visit-review-components')
fs.mkdirSync(output, { recursive: true })
const bundle = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
  import { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { useTranslation } from 'react-i18next';
  import './src/shared/i18n/i18n';
  import './src/styles/tokens.css';
  import './src/styles/globals.css';
  import './src/styles/dark-theme.css';
  import { ReviewDialog } from './src/features/restaurantReviews/ReviewDialog';
  import { VisitReviewFeed } from './src/features/visitReviews/VisitReviewFeed';
  import { VisitReviewForm } from './src/features/visitReviews/VisitReviewForm';
  const proof = window.visitReviewFixture = {writes: []};
  function Fixture() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [locked, setLocked] = useState(false);
    const [rating, setRating] = useState(null), [comment, setComment] = useState('');
    const [error, setError] = useState(''), [summary, setSummary] = useState({ average: 4.5, count: 21 });
    Object.assign(proof, { setBusy, setLocked, setError, setSummary });
    return <main className="page"><VisitReviewFeed title={t('ui.visitReviews.service')} summary={summary}>
      <button type="button" id="open" onClick={() => setOpen(true)}>{t('ui.visitReviews.rateFood')}</button>
      {open ? <ReviewDialog title={t('ui.visitReviews.rateFoodTitle')} context="Test restaurant" busy={busy} onClose={() => setOpen(false)}>
        <VisitReviewForm rating={rating} comment={comment} setRating={setRating} setComment={setComment}
          onSubmit={() => proof.writes.push({rating, comment})} onClose={() => setOpen(false)}
          busy={busy} locked={locked} editing={false} error={error} />
      </ReviewDialog> : null}</VisitReviewFeed></main>;
  }
  createRoot(document.getElementById('root')).render(<Fixture />);
` }, bundle: true, write: false, format: 'iife', outfile: 'fixture.js', platform: 'browser', jsx: 'automatic',
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
})
const files = Object.fromEntries(bundle.outputFiles.map(file => [path.extname(file.path), file.text]))
let checks = 0
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++ }
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
try {
  for (const lang of ['az', 'en', 'ru']) {
    const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true })
    await context.addInitScript(language => localStorage.setItem('ecafe.language', language), lang)
    const page = await context.newPage(), errors = [], api = []
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname.startsWith('/api')) { api.push(url.pathname); return route.abort() }
      if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: files['.js'] })
      if (url.pathname === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: files['.css'] })
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>' })
    })
    await page.goto(origin)
    const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`, 'utf8'))
    await page.getByRole('heading', { name: catalog['ui.visitReviews.service'] }).waitFor()
    check((await page.locator('.reviews-summary-score').innerText()).includes('21'), true, 'Independent server summary is shown as supplied')
    await page.evaluate(() => window.visitReviewFixture.setSummary({ average: null, count: 0 }))
    await page.getByText(catalog['ui.restaurantReviews.noRatings']).waitFor()
    check(await page.locator('.reviews-summary-score').count(), 0, 'An empty summary does not claim a score')
    await page.locator('#open').click()
    const dialog = page.getByRole('dialog'), radios = dialog.getByRole('radio'), submit = dialog.locator('button[type=submit]')
    await dialog.waitFor()
    check(await radios.count(), 5)
    check(await radios.first().evaluate(el => el === document.activeElement), true, 'Dialog starts at the rating')
    check(await submit.isDisabled(), true)
    await radios.first().press('Space')
    await page.keyboard.press('ArrowRight')
    check(await radios.nth(1).isChecked(), true, 'Native keyboard increments by one whole star')
    await submit.click()
    check(await page.evaluate(() => window.visitReviewFixture.writes), [{ rating: 2, comment: '' }], 'Comment is optional')
    await dialog.locator('textarea').fill('A customer draft')
    await page.evaluate(() => { window.visitReviewFixture.setBusy(true); window.visitReviewFixture.setLocked(true) })
    await page.waitForFunction(() => document.querySelector('.visit-review-form').getAttribute('aria-busy') === 'true')
    await page.keyboard.press('Escape')
    check(await dialog.isVisible(), true, 'A pending operation cannot close the dialog')
    check(await submit.isDisabled(), true)
    await page.evaluate(() => { const f = window.visitReviewFixture; f.setBusy(false); f.setLocked(false); f.setError('Fixture failure') })
    await dialog.getByRole('alert').waitFor()
    check(await dialog.locator('textarea').inputValue(), 'A customer draft', 'A failed write keeps the draft')
    check(await radios.nth(1).isChecked(), true)

    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate(value => { document.documentElement.dataset.theme = value }, theme)
      check(await dialog.evaluate(el => { const rect = el.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth }), true)
      check(await dialog.locator('.visit-review-star-options label').evaluateAll(labels => labels.every(label => {
        const rect = label.getBoundingClientRect(); return rect.width >= 44 && rect.height >= 44
      })), true)
      if (lang === 'az') await page.screenshot({ path: path.join(output, `visit-review-form-${width}-${theme}.png`) })
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    check(await page.locator('#open').evaluate(el => el === document.activeElement), true)
    check(api, [], 'Controlled-component fixture does not call a business API')
    check(errors, [])
    await context.close()
  }
  console.log(`PASS ${checks} isolated visit review component checks; no API/backend E2E claim`)
} finally { await browser.close() }
