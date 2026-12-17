import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:59986', output = path.resolve(process.env.REVIEWS_OUTPUT || 'dist/review-components')
fs.mkdirSync(output, { recursive: true })
// Isolated controlled-component fixture, never loaded by the application router.
const built = buildSync({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
  import {useState} from 'react'; import {createRoot} from 'react-dom/client';
  import {I18nextProvider} from 'react-i18next';
  import {i18n} from './src/shared/i18n/i18n';
  import {ReviewForm} from './src/features/restaurantReviews/ReviewForm';
  import {ReviewCard} from './src/features/restaurantReviews/ReviewCard';
  import {ReviewSummary} from './src/features/restaurantReviews/ReviewSummary';
  import {ReviewsReadState} from './src/features/restaurantReviews/ReviewsReadState';
  import './src/styles/tokens.css'; import './src/styles/globals.css'; import './src/styles/dark-theme.css';
  import './src/features/restaurantReviews/restaurant-reviews.css';
  window.__reviewQA={saves:[],cancels:0};
  function Fixture(){const[rating,setRating]=useState(0),[text,setText]=useState(''),[busy,setBusy]=useState(false),[disabled,setDisabled]=useState(false),[liked,setLiked]=useState(false),[summary,setSummary]=useState({average:3.7,count:23}),[readState,setReadState]=useState(null);
    Object.assign(window.__reviewQA,{setBusy,setDisabled,setSummary,setReadState});
    return <main className="page restaurant-reviews"><div className="reviews-columns">
      <aside><ReviewSummary {...summary}/><ReviewForm rating={rating} text={text} setRating={setRating} setText={setText} busy={busy} disabled={disabled} editing={false} onSave={()=>window.__reviewQA.saves.push({rating,text})} onCancel={()=>window.__reviewQA.cancels++}/></aside>
      {readState?<ReviewsReadState state={readState} retry={()=>window.__reviewQA.retries=(window.__reviewQA.retries||0)+1}/>:<ReviewCard authorName="QA" rating={4} text={'<img src=x onerror=alert(1)> Plain customer text.'} createdAt="2026-12-17T10:00:00Z" edited likeCount={liked?3:2} liked={liked} onLike={()=>setLiked(!liked)} reactionBusy={busy} reply={{text:'Plain restaurant response.',edited:false}}/>}
    </div></main>}
  createRoot(document.getElementById('root')).render(<I18nextProvider i18n={i18n}><Fixture/></I18nextProvider>);
` }, bundle: true, write: false, outfile: 'fixture.js', format: 'iife', platform: 'browser', jsx: 'automatic', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } })
const files = Object.fromEntries(built.outputFiles.map(file => [path.extname(file.path), file.text]))
let checks = 0, screenshots = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
try {
  for (const language of ['az', 'en', 'ru']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    await context.addInitScript(lang => localStorage.setItem('ecafe.language', lang), language)
    const page = await context.newPage(), errors = [], apiCalls = []
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname.startsWith('/api/')) { apiCalls.push(url.pathname); return route.abort() }
      if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: files['.js'] })
      if (url.pathname === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: files['.css'] })
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>' })
    })
    await page.goto(origin)
    await page.locator('.review-composer').waitFor()
    const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`)), submit = page.locator('.review-composer button[type=submit]')
    check((await page.locator('.reviews-summary').innerText()).includes('23'), true, 'Summary uses the supplied global count, not the one rendered card')
    await page.evaluate(() => window.__reviewQA.setSummary({ average: null, count: 0 }))
    await page.getByText(catalog['ui.restaurantReviews.noRatings'], { exact: true }).waitFor()
    check(await page.locator('.reviews-summary-score').count(), 0, 'No zero-star or fake 4.8 score for an empty dataset')
    await page.evaluate(() => window.__reviewQA.setSummary({ average: null, count: null }))
    await page.getByText(catalog['ui.restaurantReviews.ratingUnavailable'], { exact: true }).waitFor()
    check(await page.locator('.reviews-summary-score').count(), 0, 'Unknown rating is not a zero rating')
    await page.evaluate(() => window.__reviewQA.setSummary({ average: 3.7, count: 23 }))
    await submit.click()
    check(await page.evaluate(() => window.__reviewQA.saves.length), 0, 'No submit without a valid star selection')
    check(await page.locator('[role=alert]').innerText(), catalog['ui.restaurantReviews.ratingRequired'])
    check(await page.getByRole('radio').first().evaluate(el => el === document.activeElement), true)
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
    check(await page.locator('input:checked').inputValue(), '4', 'Native radio arrow-key interaction is preserved')
    await submit.click()
    check(await page.evaluate(() => window.__reviewQA.saves), [{ rating: 4, text: '' }], 'Text is optional')
    await page.locator('textarea').fill('Customer draft')
    await page.evaluate(() => window.__reviewQA.setBusy(true))
    await page.waitForFunction(() => document.querySelector('.review-composer button[type=submit]').disabled)
    check(await page.getByRole('radio').first().isDisabled(), true)
    check(await page.locator('.review-like').isDisabled(), true)
    check(await page.locator('.review-composer').getAttribute('aria-busy'), 'true')
    await page.evaluate(() => window.__reviewQA.setBusy(false))
    await page.waitForFunction(() => !document.querySelector('.review-composer button[type=submit]').disabled)
    check(await page.locator('textarea').inputValue(), 'Customer draft', 'Pending does not discard text')
    await page.locator('.review-like').click(); check(await page.locator('.review-like').getAttribute('aria-pressed'), 'true')
    await page.locator('.review-like').click(); check(await page.locator('.review-like').getAttribute('aria-pressed'), 'false')
    check(await page.locator('.review-entry img').count(), 0, 'Customer text remains escaped plain text')
    check((await page.locator('.review-entry-text').innerText()).startsWith('<img'), true)
    for (const state of ['loading', 'error', 'empty']) {
      await page.evaluate(value => window.__reviewQA.setReadState(value), state)
      const key = state === 'loading' ? 'loading' : state === 'error' ? 'loadFailed' : 'empty'
      await page.getByText(catalog['ui.restaurantReviews.' + key], { exact: true }).waitFor()
      check(await page.locator('.review-entry').count(), 0, 'Read-state surface does not present an old card as fresh data')
    }
    await page.evaluate(() => window.__reviewQA.setReadState(null)); await page.locator('.review-entry').waitFor()
    for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 1000 }); await page.evaluate(t => document.documentElement.dataset.theme = t, theme)
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow')
      await page.screenshot({ path: path.join(output, `${language}-${width}-${theme}.png`), fullPage: true }); screenshots++
    }
    check(apiCalls, [], 'This component fixture does not claim or call a business API')
    check(errors, [])
    await context.close()
  }
  console.log(`PASS ${checks} isolated review component checks; ${screenshots} screenshots; no API/backend E2E claim`)
} finally { await browser.close() }
