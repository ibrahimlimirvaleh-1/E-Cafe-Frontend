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
  import {parseReviewRatingInput} from './src/features/restaurantReviews/reviewRating';
  import './src/styles/tokens.css'; import './src/styles/globals.css'; import './src/styles/dark-theme.css';
  import './src/features/restaurantReviews/restaurant-reviews.css';
  window.__reviewQA={saves:[],cancels:0};
  function Fixture(){const[rating,setRating]=useState(''),[text,setText]=useState(''),[busy,setBusy]=useState(false),[disabled,setDisabled]=useState(false),[liked,setLiked]=useState(false),[summary,setSummary]=useState({average:3.7,count:23}),[readState,setReadState]=useState(null);
    Object.assign(window.__reviewQA,{setBusy,setDisabled,setSummary,setReadState,setRating});
    return <main className="page restaurant-reviews"><div className="reviews-columns">
      <aside><ReviewSummary {...summary}/><ReviewForm rating={rating} text={text} setRating={setRating} setText={setText} busy={busy} disabled={disabled} editing={false} onSave={()=>window.__reviewQA.saves.push({rating:parseReviewRatingInput(rating),text})} onCancel={()=>window.__reviewQA.cancels++}/></aside>
      {readState?<ReviewsReadState state={readState} retry={()=>window.__reviewQA.retries=(window.__reviewQA.retries||0)+1}/>:<ReviewCard authorName="QA" rating={3.4} text={'<img src=x onerror=alert(1)> Plain customer text.'} createdAt="2026-12-17T10:00:00Z" edited likeCount={liked?3:2} liked={liked} onLike={()=>setLiked(!liked)} reactionBusy={busy} reply={{text:'Plain restaurant response.',edited:false}}/>}
    </div></main>}
  createRoot(document.getElementById('root')).render(<I18nextProvider i18n={i18n}><Fixture/></I18nextProvider>);
` }, bundle: true, write: false, outfile: 'fixture.js', format: 'iife', platform: 'browser', jsx: 'automatic', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } })
const files = Object.fromEntries(built.outputFiles.map(file => [path.extname(file.path), file.text]))
let checks = 0, screenshots = 0
const check = (a, b, why) => { assert.deepEqual(a, b, why); checks++ }
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
try {
  for (const language of ['az', 'en', 'ru']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', hasTouch: true })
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
    check(await submit.isDisabled(), true, 'No selection cannot be submitted')
    await page.locator('.review-composer').evaluate(form => form.requestSubmit())
    check(await page.evaluate(() => window.__reviewQA.saves.length), 0, 'No submit without a valid star selection')
    check(await page.locator('[role=alert]').innerText(), catalog['ui.restaurantReviews.ratingRequired'])
    const ratingInput = page.getByRole('slider')
    check(await ratingInput.evaluate(el => el === document.activeElement), true)
    for (const value of ['0', '5.1', '3.45', '3,45', '-1', 'NaN']) {
      await page.evaluate(value => window.__reviewQA.setRating(value), value); await page.locator('.review-composer').evaluate(form => form.requestSubmit()); check(await page.evaluate(() => window.__reviewQA.saves.length), 0, 'Invalid persisted/caller data cannot submit')
      check(await ratingInput.getAttribute('aria-invalid'), 'true')
    }
    await page.evaluate(() => window.__reviewQA.setRating('3,4')); await page.waitForFunction(() => document.querySelector('input[type=range]').getAttribute('aria-valuenow') === '3.4'); await ratingInput.focus(); await page.keyboard.press('ArrowUp')
    check(await ratingInput.getAttribute('aria-valuenow'), '3.5', 'Keyboard increments exactly 0.1')
    await page.keyboard.press('ArrowDown'); check(await ratingInput.getAttribute('aria-valuenow'), '3.4')
    check(await page.locator('.review-entry .review-star-gold').nth(3).getAttribute('offset'), '40%', '3.4 fills 40% inside a single star figure')
    check((await page.locator('.review-entry .review-stars-value').innerText()).replace(',', '.').includes('3.4'), true)
    await page.keyboard.press('End'); check(await ratingInput.getAttribute('aria-valuenow'), '5'); await page.keyboard.press('Home'); check(await ratingInput.getAttribute('aria-valuenow'), '1')
    const choose = async value => { const b = await ratingInput.boundingBox(); await page.mouse.click(b.x + b.width * value / 5 - (value === 5 ? 1 : 0), b.y + b.height / 2); await page.mouse.move(0, 0) }
    await choose(4)
    await submit.click()
    check(await page.evaluate(() => window.__reviewQA.saves), [{ rating: 4, text: '' }], 'Text is optional')
    await choose(3.4); await submit.click(); check(await page.evaluate(() => window.__reviewQA.saves.at(-1).rating), 3.4, 'Pointer selection saves a numeric decimal')
    const b = await ratingInput.boundingBox(); await page.mouse.move(b.x + b.width * 3.7 / 5, b.y + 22)
    check(await ratingInput.getAttribute('aria-valuenow'), '3.4', 'Hover does not change selection'); check(await page.locator('.review-rating-picker .review-star-gold').nth(3).getAttribute('offset'), '40%', 'Hover does not change star rendering')
    await page.mouse.move(0, 0); check(await page.locator('.review-rating-icons > svg').count(), 5, 'Exactly one SVG per star, no second row or overlaid figure')
    await page.locator('textarea').fill('Customer draft')
    await page.evaluate(() => window.__reviewQA.setBusy(true))
    await page.waitForFunction(() => document.querySelector('.review-composer button[type=submit]').disabled)
    check(await ratingInput.isDisabled(), true)
    await choose(5); check(await ratingInput.getAttribute('aria-valuenow'), '3.4', 'Busy cannot change rating')
    check(await page.locator('.review-like').isDisabled(), true)
    check(await page.locator('.review-composer').getAttribute('aria-busy'), 'true')
    await page.evaluate(() => window.__reviewQA.setBusy(false))
    await page.waitForFunction(() => !document.querySelector('.review-composer button[type=submit]').disabled)
    check(await page.locator('textarea').inputValue(), 'Customer draft', 'Pending does not discard text')
    await choose(3.7); check(await page.locator('.review-rating-picker .review-star-gold').nth(3).getAttribute('offset'), '70%'); await ratingInput.press('ArrowRight'); check(await ratingInput.getAttribute('aria-valuenow'), '3.8')
    await ratingInput.press('End'); await ratingInput.press('ArrowRight'); check(await ratingInput.getAttribute('aria-valuenow'), '5')
    await ratingInput.press('Home'); await ratingInput.press('ArrowLeft'); check(await ratingInput.getAttribute('aria-valuenow'), '1')
    await page.touchscreen.tap(b.x + b.width * 3.7 / 5, b.y + 22); check(await ratingInput.getAttribute('aria-valuenow'), '3.7', 'Touch chooses a fractional rating from the stars')
    await choose(3.4)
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
