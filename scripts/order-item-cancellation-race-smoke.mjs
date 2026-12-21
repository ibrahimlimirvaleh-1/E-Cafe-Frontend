import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url), { build } = require('esbuild')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://item-race.test'
let cases = 0
const check = (a, b, hint) => { assert.deepEqual(a, b, hint); cases++ }
const source = `import React from 'react';import{createRoot}from'react-dom/client';import{useOrderItemCancellation}from'./src/features/orders/useOrderItemCancellation';
window.__owner={user:'42',role:'4',restaurant:'1',session:'sid-A',epoch:1,revision:1,scope:'1:11'};
window.__requests=[];window.__completed=[];window.__revalidations=0;
const order={id:501,restaurantId:1,tableSessionId:11,statusId:2002,canCancel:true,canRequestCancellation:false,cancellationRequest:null,items:[{id:101,name:'Tea',quantity:3,cancelledQuantity:0}]};
function Harness(){const owner=window.__owner;const action=useOrderItemCancellation(owner.scope,(id,body)=>new Promise((resolve,reject)=>window.__requests.push({id,body,resolve,reject})),async()=>order,value=>window.__completed.push(value),()=>window.__revalidations++);
window.__action=action;return <><button id="open" onClick={()=>action.open(order)}>Open</button><button id="submit" disabled={action.busy} onClick={()=>action.submit(window.__reason??'Mistake',[{orderItemId:101,quantity:1}])}>Submit</button><button id="close" onClick={action.close}>Close</button><button id="resume" onClick={action.resume}>Resume</button><pre id="state">{JSON.stringify({busy:action.busy,blocked:action.blocked,visible:action.visible,pending:action.pending,notice:action.notice,error:action.error})}</pre></>}
const root=createRoot(document.getElementById('root'));window.__render=patch=>{Object.assign(window.__owner,patch);root.render(<React.StrictMode><Harness/></React.StrictMode>)};window.__render({});
window.__resolve=index=>{const r=window.__requests[index];r.resolve({...order,items:[{...order.items[0],cancelledQuantity:1}]})};`
const bundle = await build({ stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() }, bundle: true, write: false, platform: 'browser', format: 'esm', define: { 'process.env.NODE_ENV': '"development"' }, plugins: [{ name: 'fixtures', setup(builder) {
  builder.onResolve({ filter: /\/AuthContext$/ }, () => ({ path: 'auth', namespace: 'fixture' }))
  builder.onResolve({ filter: /\/tokenStorage$/ }, () => ({ path: 'token', namespace: 'fixture' }))
  builder.onResolve({ filter: /\/httpClient$/ }, () => ({ path: 'http', namespace: 'fixture' }))
  builder.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' }))
  builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: {
    auth: `export function useAuth(){const o=window.__owner;return{user:{userId:o.user,roleId:o.role,restaurantId:o.restaurant},scopeRevision:o.epoch+':'+o.revision,isCurrentSession:(user,epoch,role,restaurant)=>{const n=window.__owner;return n.user===user&&String(n.epoch)===epoch&&n.role===role&&n.restaurant===restaurant}}}`,
    token: `export const getAccessToken=()=>{const o=window.__owner;return 'header.'+btoa(JSON.stringify({userId:o.user,sessionId:o.session,sessionVersion:1}))+'.signature'}`,
    http: `export class ApiError extends Error{constructor(message,statusCode,details=[],code){super(message);this.statusCode=statusCode;this.code=code}};window.__ApiError=ApiError;export const normalizeCaughtApiError=(error,fallback)=>({message:error.message||fallback});`,
    i18n: `export const i18n={t:key=>key}`,
  }[path] }))
} }] })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
async function fixture() {
  const context = await browser.newContext(), page = await context.newPage(), errors = []
  page.on('pageerror', error => errors.push(error.message))
  await context.route('**/*', route => {
    if (route.request().url() === origin + '/bundle.js') return route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text })
    if (route.request().url() === origin + '/') return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script type="module" src="/bundle.js"></script>' })
    return route.abort()
  })
  await page.goto(origin); await page.locator('#open').waitFor()
  const state = () => page.locator('#state').textContent().then(JSON.parse)
  const start = async () => { await page.locator('#open').click(); await page.locator('#submit').click(); await page.waitForFunction(() => window.__requests.length > 0) }
  const change = async patch => { await page.evaluate(patch => window.__render(patch), patch); await page.waitForFunction(() => !window.__action.busy) }
  return { context, page, state, start, change, errors }
}
try {
  for (const patch of [{ user: '99', session: 'sid-B', epoch: 2 }, { epoch: 2, session: 'sid-new-login' }, { role: '6', revision: 2 }, { restaurant: '2', scope: '2:11', revision: 2 }]) {
    const f = await fixture(); await f.start(); await f.change(patch)
    check((await f.state()).pending, null, 'new auth/profile scope does not inherit old intent')
    await f.page.evaluate(() => window.__resolve(0)); await f.page.waitForTimeout(30)
    check(await f.page.evaluate(() => window.__completed.length), 0, 'late success does not mutate new scope')
    check((await f.state()).notice, null); check((await f.state()).busy, false); check(f.errors, []); await f.context.close()
  }
  {
    const f = await fixture(); await f.start(); await f.change({ role: '6', revision: 2 }); await f.change({ role: '4', revision: 3 })
    check((await f.state()).pending?.body.items, [{ orderItemId: 101, quantity: 1 }], 'same session ABA keeps only replay intent')
    await f.page.locator('#resume').click(); await f.page.waitForFunction(() => window.__action.visible)
    await f.page.locator('#submit').click(); await f.page.waitForFunction(() => window.__requests.length === 2)
    await f.page.evaluate(() => window.__resolve(0)); await f.page.waitForTimeout(30)
    check((await f.state()).busy, true, 'old completion cannot unlock newer request')
    check(await f.page.evaluate(() => window.__completed.length), 0)
    await f.page.evaluate(() => window.__resolve(1)); await f.page.waitForFunction(() => !window.__action.busy)
    check(await f.page.evaluate(() => window.__completed.length), 1)
    check((await f.state()).notice.message, 'ui.itemCancel.cancelled'); check(f.errors, []); await f.context.close()
  }
  {
    const f = await fixture(); await f.start()
    await f.page.evaluate(() => { window.__requests[0].reject(new Error('offline')) }); await f.page.waitForFunction(() => !window.__action.busy)
    const initial = (await f.state()).pending
    await f.page.locator('#submit').click(); await f.page.waitForFunction(() => window.__requests.length === 2)
    check(await f.page.evaluate(() => window.__requests.map(r => r.body)), [initial.body, initial.body])
    await f.page.evaluate(() => window.__resolve(1)); await f.page.waitForFunction(() => !window.__action.busy)
    check((await f.state()).pending, null); check(f.errors, []); await f.context.close()
  }
  for (const [status, code] of [[400, 5129], [409, 5130], [403, 'AccessDenied']]) {
    const f = await fixture(); await f.start()
    await f.page.evaluate(({ status, code }) => window.__requests[0].reject(new window.__ApiError('untrusted fixture text', status, [], code)), { status, code })
    await f.page.waitForFunction(() => !window.__action.busy)
    check((await f.state()).pending, null); check((await f.state()).notice.tone, 'warning'); check(await f.page.evaluate(() => window.__completed.length), 0)
    check(f.errors, []); await f.context.close()
  }
  {
    const f = await fixture(); await f.page.evaluate(() => { window.__reason = '' }); await f.start()
    await f.page.evaluate(() => window.__requests[0].reject(new Error('offline'))); await f.page.waitForFunction(() => !window.__action.busy)
    const original = (await f.state()).pending
    check(original.body.reason, '')
    await f.page.locator('#close').click(); await f.page.locator('#resume').click(); await f.page.waitForFunction(() => window.__action.visible)
    await f.page.locator('#submit').click(); await f.page.waitForFunction(() => window.__requests.length === 2)
    check(await f.page.evaluate(() => window.__requests.map(request => request.body)), [original.body, original.body], 'blank reason is retained with the same UUID and selection')
    await f.page.evaluate(() => window.__resolve(1)); await f.page.waitForFunction(() => !window.__action.busy)
    check((await f.state()).pending, null); check(f.errors, []); await f.context.close()
  }
  console.log(`PASS ${cases} item cancellation StrictMode/auth/profile/session/ABA race checks`)
} finally { await browser.close() }
