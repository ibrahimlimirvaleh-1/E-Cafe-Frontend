import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {feedbackFixture} from './feedback-fixture.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'})
const origin='http://127.0.0.1:59991',dist=path.resolve('dist'),output=path.resolve(process.env.STICKY_CTA_OUTPUT||'dist/sticky-cta')
fs.mkdirSync(output,{recursive:true})
let checks=0,shots=0,active
const check=(a,b,why)=>{assert.deepEqual(a,b,why);checks++}
async function setup({role=null,language='az',width=390,theme='light',fallback=false}={}){
 const fixture=feedbackFixture(role??5,language),requests=[],errors=[],context=await browser.newContext({viewport:{width,height:900},hasTouch:width<700,serviceWorkers:'block',reducedMotion:'reduce'})
 let rid=1
 await context.addInitScript(({language,theme,fallback})=>{localStorage.setItem('ecafe.language',language);localStorage.setItem('ecafe.theme',theme);if(fallback)window.IntersectionObserver=undefined},{language,theme,fallback})
 await context.routeWebSocket('**/hubs/user-events*',ws=>ws.onMessage(m=>{if(String(m).includes('protocol'))ws.send('{}\x1e')}))
 await context.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),p=u.pathname
  if(u.origin!==origin)return route.abort()
  requests.push({path:p,method:r.method()})
  const json=data=>route.fulfill({json:{data}})
  if(p==='/api/v1/user/refresh')return role?json({accessToken:fixture.jwt()}):route.fulfill({status:401,json:{code:'SessionInvalid'}})
  const match=p.match(/^\/api\/v1\/public\/restaurants\/(1|2)(.*)$/)
  if(match){rid=Number(match[1]);const tail=match[2]
   if(!tail)return json({id:rid,name:rid===1?'Dolce Vita Port Baku':'Another restaurant',location:'Local fixture',phone:'1',imageUrl:origin+'/ecafe-icon.png',timeZone:'Asia/Baku',workingHours:[],isOpen:true,hasActiveContract:true,ratingCount:0,ratingAverage:null})
   if(tail==='/tables')return json(Array.from({length:16},(_,i)=>({id:i+1,tableNo:i+1,name:'Masa '+(i+1),capacity:4,isEmpty:true,fileUrl:null})))
   if(tail==='/menu')return json([])
   if(tail==='/campaigns')return json({items:[],hasMore:false,nextBeforeId:null})
  }
  if(p.startsWith('/api/')){const response=await fixture.respond({url:u.href,method:r.method(),body:r.postData()||'',headers:r.headers()});return response?route.fulfill(response):json({})}
  const file=path.resolve(dist,path.extname(p)?p.slice(1):'index.html');if(!file.startsWith(dist+path.sep)||!fs.existsSync(file))return route.fulfill({status:404})
  return route.fulfill({body:fs.readFileSync(file),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'})
 })
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message))
 const c={page,requests,context,errors,async open(){await page.goto(origin+'/restaurants/1?reservationDate=2028-02-29');await page.getByRole('heading',{name:'Dolce Vita Port Baku',exact:true}).waitFor();await page.locator('.profile-table-card').last().waitFor();if(role)await page.locator('.user-pill').waitFor()},async close(){check(errors,[],'No page errors');await context.close()},async shot(name){await page.screenshot({path:path.join(output,name+'.png')});shots++}}
 active=c;return c
}
const rail=c=>c.page.locator('.profile-reservation-sticky'),hero=c=>c.page.locator('a.restaurant-profile-reserve'),floating=c=>c.page.locator('a.profile-reservation-sticky-link')
const noWrites=c=>check(c.requests.some(r=>r.method==='POST'&&/reservations|checkout|manual-payments/.test(r.path)),false,'Scroll and click never create a booking/payment')
async function pin(c){await c.page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await rail(c).waitFor()}
try{
 for(const role of [null,5])for(const language of ['az','en','ru'])for(const width of [320,390,1440]){
  const c=await setup({role,language,width,theme:width===320?'dark':'light'});await c.open()
  check(await rail(c).isHidden(),true,'Only hero action at the top');check(await hero(c).count(),1)
  const target=await hero(c).getAttribute('href');check(target,'/restaurants/1/reserve?reservationDate=2028-02-29')
  await hero(c).hover();await pin(c);check(await floating(c).getAttribute('href'),target,'Pinned target preserves exact date')
  check(await c.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
  const box=await rail(c).boundingBox(),button=await floating(c).boundingBox();check(button.height>=52,true);check(box.y>=0&&box.y+box.height<=900,true)
  check(await c.page.locator('.restaurant-profile-page').evaluate((el,height)=>parseFloat(getComputedStyle(el).paddingBottom)>=height+12,box.height),true,'End content has reserved room')
  check(c.requests.some(r=>/\/assets\/(ReservationTimePage|TableSelectionPage)/.test(r.path)),false,'No booking chunk prefetch on render/hover/scroll')
  check(c.requests.some(r=>/\/restaurants\/\d+\/reservations/.test(r.path)),false,'No booking data prefetch')
  if(role===5){const help=c.page.locator('.feedback-launcher');await help.waitFor();await c.page.waitForFunction(()=>{const a=document.querySelector('.profile-reservation-sticky').getBoundingClientRect(),b=document.querySelector('.feedback-launcher').getBoundingClientRect();return b.bottom<a.top||b.right<a.left||a.right<b.left})
   await help.click();await c.page.locator('dialog[open]').waitFor();check(await floating(c).isHidden(),true,'Real help modal hides floating reservation action');await c.page.keyboard.press('Escape');await floating(c).waitFor();const overlap=await c.page.evaluate(()=>{const a=document.querySelector('.profile-reservation-sticky').getBoundingClientRect(),b=document.querySelector('.feedback-launcher').getBoundingClientRect();return !(b.bottom<a.top||b.right<a.left||a.right<b.left)});check(overlap,false,'Closing help never drops its launcher onto the booking action')
  }
  if(width===390)await c.shot(`sticky-${role??'guest'}-${language}-${width}`)
  await floating(c).focus();check(await floating(c).evaluate(el=>getComputedStyle(el).outlineStyle!=='none'),true,'Keyboard focus visible')
  await c.page.evaluate(()=>scrollTo(0,0));await rail(c).waitFor({state:'hidden'});check(await hero(c).evaluate(el=>el===document.activeElement),true,'Same action retains focus when hero returns')
  await pin(c);await floating(c).click();await c.page.waitForURL(url=>url.pathname===(role===5?'/restaurants/1/reserve':'/login'))
  await rail(c).waitFor({state:'detached'});check(await rail(c).count(),0,'Portal removed after completed lazy navigation');noWrites(c);await c.close()
 }
 for(const role of [1,2,3,4,6]){const c=await setup({role,width:1440});await c.open();await c.page.evaluate(()=>scrollTo(0,document.body.scrollHeight));check(await hero(c).count(),0);check(await rail(c).count(),0,'Staff never gets sticky customer CTA');noWrites(c);await c.close()}
 {
  const c=await setup({role:5});await c.open();await pin(c)
  for(const width of [1440,320,390]){await c.page.setViewportSize({width,height:900});await floating(c).waitFor();const b=await rail(c).boundingBox();check(b.x>=0&&b.x+b.width<=width+1&&b.y+b.height<=900,true,'Resize preserves viewport bounds')}
  await floating(c).evaluate(el=>el.style.fontSize='28px');check(await floating(c).evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'200% CTA text does not clip horizontally');check(await c.page.locator('.restaurant-profile-page').evaluate((el,h)=>parseFloat(getComputedStyle(el).paddingBottom)>=h+12,(await rail(c).boundingBox()).height),true,'Large text preserves end-content clearance');noWrites(c);await c.close()
 }
 {
  const c=await setup({fallback:true});await c.open();await pin(c);check(await floating(c).isVisible(),true,'No-IntersectionObserver fallback works');await c.page.evaluate(()=>{history.pushState({...history.state,key:'sticky-scope-2',idx:(history.state.idx??0)+1},'', '/restaurants/2');dispatchEvent(new PopStateEvent('popstate',{state:history.state}))});await c.page.getByRole('heading',{name:'Another restaurant',exact:true}).waitFor();check(await floating(c).getAttribute('href'),'/restaurants/2/reserve','Preserved scroll never keeps the old restaurant intent');check(await c.page.locator('.profile-reservation-sticky-name').textContent(),'Another restaurant','Current restaurant label replaces old context');await c.page.evaluate(()=>scrollTo(0,0));await rail(c).waitFor({state:'hidden'});check(await hero(c).getAttribute('href'),'/restaurants/2/reserve','New hero owns the fresh date-free route');await pin(c);check(await floating(c).getAttribute('href'),'/restaurants/2/reserve','Old restaurant/date never survives navigation');noWrites(c);await c.close()
 }
 fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({passed:true,checks,shots,boundary:'Built actual UI/portal/scroll/focus/help components; API/auth synthetic, no real booking/payment writes'},null,2));console.log(`PASS ${checks} sticky reservation browser checks; ${shots} screenshots`)
}catch(e){if(active)await active.shot('failure').catch(()=>{});throw e}finally{await browser.close()}
