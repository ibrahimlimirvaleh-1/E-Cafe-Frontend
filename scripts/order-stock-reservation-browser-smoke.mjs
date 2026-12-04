import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const dist = path.resolve('dist'), origin = 'http://stock.test'
const shots = path.join(dist, 'order-stock-reservation')
fs.mkdirSync(shots, { recursive: true })
const messages = JSON.parse(fs.readFileSync('docs/order-stock-reservation-ui-messages.json', 'utf8'))
const stamp = '2026-12-04T10:00:00Z'
let cases = 0
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); cases++ }
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
async function fixture(role = 1, language = 'az') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const state = { physical: 1200, reserved: 200, legacy: false, posts: [], deletes: 0, gets: 0, error: null, sent: false, sendPosts: 0, sendOutcome: 'stock', failures: [] }
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => state.failures.push(e.message))
  const profile = { userId: '42', name: 'QA', surname: 'Stock', roleId: role, restaurantId: role === 1 ? null : 1, isActive: true,
    profiles: role === 1 ? [] : [{ restaurantId: 1, restaurantName: 'QA Restaurant', roleId: role, isActive: true }] }
  const token = `header.${Buffer.from(JSON.stringify({ ...profile, roleId: String(role), exp: Math.floor(Date.now()/1000)+3600, restaurantRoles: [`1:${role}`] })).toString('base64url')}.signature`
  const item = () => ({ id: 22, restaurantId: 1, name: 'Tomat', unitId: 2, unitName: 'Qram', unitCode: 'g', quantityOnHand: state.physical,
    ...(!state.legacy ? { quantityReserved: state.reserved, quantityAvailable: state.physical - state.reserved } : {}), lowStockThreshold: 500, isLowStock: false, isActive: true })
  const order = () => ({ id: 502, restaurantId: 1, tableId: 11, tableSessionId: 11, waiterUserId: 42, sourceId: 1, statusId: state.sent ? 2002 : 2001, openedAt: stamp,
    sentToKitchenAt: state.sent ? stamp : null, subtotal: 5, items: [{ id: 1, itemId: 1, name: 'Tea', quantity: 1, unitPrice: 5, lineTotal: 5 }] })
  const json = (route, data) => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data})})
  const error = (route, code, details, status = 409) => route.fulfill({status,contentType:'application/json',body:JSON.stringify({code,errors:details})})
  await context.routeWebSocket('**', ws => ws.close())
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname
    if (url.origin !== origin) return route.abort()
    if (!p.startsWith('/api/v1/')) {
      const file = path.join(dist, !path.extname(p) ? 'index.html' : p.slice(1))
      if (!file.startsWith(dist) || !fs.existsSync(file)) return route.fulfill({status:404,body:''})
      return route.fulfill({status:200,body:fs.readFileSync(file),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'})
    }
    if (p.endsWith('/user/refresh')) return json(route,{accessToken:token})
    if (p === '/api/v1/profile') return json(route,profile)
    if (p.endsWith('/localization/preference')) return json(route,{language})
    if (p.includes('/localization/dictionaries/')) return json(route,{language,version:'fixture',messages:{}})
    if (p === '/api/v1/announcements/pending') return json(route,{roleId:role,restaurantId:role===1?null:1,items:[],hasMore:false})
    if (p.endsWith('/notifications/paged')) return json(route,{items:[],pageIndex:1,totalPages:0,totalCount:0,hasPreviousPage:false,hasNextPage:false})
    if (p.endsWith('/unread-count')) return json(route,{count:0})
    if (p.endsWith('/restaurants/getAll')) return json(route,[{id:1,name:'QA Restaurant',location:'Baku',timeZone:'Asia/Baku',isActive:true,hasActiveContract:true}])
    if (p.endsWith('/lookups/units')) return json(route,['kg','g','l','ml','pcs'].map((code,i)=>({id:i+1,code,name:code})))
    if (p.endsWith('/lookups/inventory-movement-types')) return json(route,[{id:1,code:'Purchase',name:'Purchase'},{id:2,code:'ManualIncrease',name:'Increase'},{id:3,code:'ManualDecrease',name:'Decrease'},{id:5,code:'Waste',name:'Waste'}])
    if (p === '/api/v1/content/inventory-items/22/translations') return json(route,{entityType:'inventory-items',id:22,restaurantId:1,translations:[{languageCode:'az',name:'Tomat',revision:1}]})
    if (p === '/api/v1/restaurants/1/inventory') { state.gets++; return json(route,{items:[item()],pageIndex:1,totalPages:1,totalCount:1}) }
    if (p === '/api/v1/restaurants/1/inventory/22' && request.method() === 'GET') return json(route,{...item(),hasUnknownStockCost:true})
    if (p === '/api/v1/restaurants/1/inventory/22' && request.method() === 'DELETE') { state.deletes++; state.reserved=400; return error(route,'InventoryStockReserved') }
    if (p.endsWith('/inventory/22/movements') && request.method() === 'GET') return json(route,{items:[],pageIndex:1,totalPages:0,totalCount:0})
    if (p.endsWith('/inventory/22/movements') && request.method() === 'POST') {
      state.posts.push(request.postDataJSON())
      if (state.error) {state.reserved=state.physical; return error(route,state.error)}
      return json(route,{})
    }
    if (p.endsWith('/table-sessions/mine/11')) return json(route,{id:11,restaurantId:1,tableId:11,tableName:'Masa-11',tableNo:11,tableCapacity:4,statusId:1001,peopleCount:2,openedAt:stamp,timeZone:'Asia/Baku'})
    if (p.endsWith('/table-sessions/11/orders/502/send-to-kitchen')) {
      state.sendPosts++
      await new Promise(r=>setTimeout(r,150))
      if (state.sendOutcome === 'network') return route.abort('failed')
      if (state.sendOutcome === 'stock') return error(route,5107,{Ingredient:['Tomat'],Required:['1500'],Available:['1000'],Unit:['g']})
      if (state.sendOutcome === 'recipe') return error(route,'KitchenOrderRecipeInvalid')
      state.sent=true; return json(route,order())
    }
    if (p.endsWith('/table-sessions/11/orders')) return json(route,{items:[order()],pageIndex:1,totalPages:1,totalCount:1})
    if (p.endsWith('/table-sessions/11/orders/502')) return json(route,order())
    if (p.endsWith('/table-sessions/11/bill')) return json(route,{tableSessionId:11,restaurantId:1,totalAmount:5,depositCreditAmount:0,paidAmount:0,remainingAmount:5,isOpen:true,hasUnservedOrders:true,currencyCode:'AZN',enabled:true,isTest:true,canPay:false,canClose:false,latestPayment:null})
    if (p.endsWith('/public/restaurants/1/menu')) return json(route,[])
    return json(route,{})
  })
  return {page,context,state}
}
async function fits(page) {
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'page overflow')
  const groups = await page.locator('.inventory-quantities:visible').evaluateAll(nodes=>nodes.every(node=>[...node.children].every(child=>{
    const a=child.getBoundingClientRect(),b=node.getBoundingClientRect()
    return a.width>0 && a.left>=b.left-1 && a.right<=b.right+1 && child.scrollWidth<=child.clientWidth+1
  })))
  check(groups,true,'balance layout')
}
async function setTheme(page, value) {
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'})
  await page.evaluate(t=>document.documentElement.dataset.theme=t,value)
}
try {
  for (const language of ['az','en','ru']) {
    const {page,context,state}=await fixture(1,language)
    await page.goto(`${origin}/admin/inventory/movements?restaurantId=1`)
    await page.locator('.inventory-quantity-reserved strong').waitFor()
    for (const key of ['physical','reserved','available']) check(await page.locator(`.inventory-quantity-${key} small`).innerText(),messages[language][`ui.stockReservation.${key}`])
    for (const width of [1440,390,320]) for (const theme of ['light','dark']) {
      await page.setViewportSize({width,height:900})
      await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'})
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme)
      await fits(page)
      await page.screenshot({path:path.join(shots,`movements-${language}-${width}-${theme}.png`),fullPage:true})
    }
    check((await page.locator('.inventory-quantity-physical strong').innerText()).replace(/\D/g,''),'1200')
    check((await page.locator('.inventory-quantity-reserved strong').innerText()).replace(/\D/g,''),'200')
    check((await page.locator('.inventory-quantity-available strong').innerText()).replace(/\D/g,''),'1000')
    check(state.failures,[])
    await context.close()
  }
  const admin=await fixture(), {page,state,context}=admin
  await page.goto(`${origin}/admin/inventory?restaurantId=1`)
  await page.locator('.inventory-quantity-reserved').waitFor()
  check(await page.getByRole('button',{name:'Tomat sil',exact:true}).isDisabled(),true)
  check(await page.getByRole('button',{name:'Tomat aktiv/deaktiv et',exact:true}).isDisabled(),true)
  for(const width of [1440,320]) {await page.setViewportSize({width,height:900});await fits(page);await page.screenshot({path:path.join(shots,`items-${width}.png`),fullPage:true})}
  await page.goto(`${origin}/admin/inventory/new?restaurantId=1&inventoryItemId=22`)
  await page.getByRole('button',{name:/stoku yenil/i}).waitFor()
  await page.waitForFunction(()=>document.querySelector('form.stack-form select')?.disabled)
  check(await page.locator('form.stack-form select').isDisabled(),true)
  check(await page.locator('form.stack-form input[type=checkbox]').isDisabled(),true)
  await page.goto(`${origin}/admin/inventory/movements/new?restaurantId=1&inventoryItemId=22`)
  const form=page.locator('form.stack-form'), quantity=page.locator('input[name=movementQuantity]')
  await quantity.waitFor()
  await form.locator('select').first().selectOption('3')
  check(await quantity.getAttribute('max'),'1000')
  await form.locator('select').nth(1).selectOption('1')
  check(await quantity.getAttribute('max'),'1')
  await quantity.fill('1.000001')
  await form.locator('button[type=submit]').click()
  check(state.posts.length,0)
  await quantity.fill('1')
  await form.locator('button[type=submit]').click()
  await page.locator('.form-message-success').waitFor()
  check(state.posts[0].quantity,1)
  check(state.posts[0].unitId,1)
  check('quantityReserved' in state.posts[0],false)
  state.error=5124
  await form.locator('select').first().selectOption('3')
  await quantity.fill('0.5')
  await form.locator('button[type=submit]').click()
  await page.locator('.form-message-danger').getByText(messages.az['ui.stockReservation.stockReserved']).waitFor()
  await page.waitForFunction(()=>document.querySelector('input[name=movementQuantity]')?.max==='0')
  check(await form.locator('button[type=submit]').isDisabled(),true)
  check(await quantity.inputValue(),'0.5','failed mutation keeps input')
  check(await page.locator('.form-message-success').count(),0)
  await form.locator('select').first().selectOption('1')
  check(await quantity.getAttribute('max'),null,'purchase is not restricted by free balance')
  check(await form.locator('button[type=submit]').isDisabled(),false)
  await page.setViewportSize({width:320,height:900});await fits(page)
  await page.screenshot({path:path.join(shots,'movement-form-320-error.png'),fullPage:true})
  state.error=null;state.reserved=0
  await page.goto(`${origin}/admin/inventory?restaurantId=1`)
  await page.getByRole('button',{name:'Tomat sil',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Sil',exact:true}).click()
  await page.locator('.form-message-danger').waitFor()
  await page.waitForFunction(()=>document.querySelector('button[aria-label="Tomat sil"]')?.disabled)
  check(state.deletes,1,'race rejected by server, not optimistically removed')
  check(await page.locator('.inventory-row').count(),1)
  state.legacy=true
  await page.goto(`${origin}/admin/inventory?restaurantId=1`)
  await page.locator('.inventory-quantity-available strong').waitFor()
  check((await page.locator('.inventory-quantity-reserved strong').innerText()).replace(/\D/g,''),'0','legacy server has no reservation field')
  check((await page.locator('.inventory-quantity-available strong').innerText()).replace(/\D/g,''),'1200','legacy available falls back to physical stock')
  check(await page.getByRole('button',{name:'Tomat sil',exact:true}).isEnabled(),true)
  check(state.failures,[])
  await context.close()

  for (const role of [2,3,6]) {
    const {page,context,state}=await fixture(role)
    const base=role===6?'/kitchen/inventory':'/admin/inventory'
    await page.goto(`${origin}${base}/movements?restaurantId=1`)
    await page.locator('.inventory-quantity-physical').waitFor()
    if (role!==3) check(await page.locator('.inventory-table-actions a').count(),0,'owner and kitchen retain read-only stock access')
    await page.getByRole('button',{name:'Tomat tarixçəsinə bax'}).click()
    await page.getByRole('dialog').locator('.inventory-quantity-physical').waitFor()
    check(await page.getByRole('dialog').locator('.inventory-quantities').count(),1)
    check(await page.getByRole('dialog').locator('.inventory-history-cost-unknown').count(),role===6?0:1)
    await page.setViewportSize({width:320,height:900});await fits(page)
    await page.screenshot({path:path.join(shots,`history-role${role}-320.png`)})
    check(state.failures,[])
    await context.close()
  }
  const waiter=await fixture(4), wp=waiter.page, ws=waiter.state
  await wp.goto(`${origin}/waiter/restaurants/1/sessions/11/orders`)
  const send=()=>wp.getByRole('button',{name:'Mətbəxə göndər',exact:true})
  await send().click()
  await wp.locator('.form-message-danger').waitFor()
  for (const text of ['Ərzaq: Tomat','Tələb olunan: 1500','Sərbəst qalıq: 1000','Ölçü vahidi: g']) check((await wp.locator('.form-message-details').innerText()).includes(text),true,text)
  check(ws.sent,false);check(ws.sendPosts,1)
  check(await send().isEnabled(),true)
  await wp.setViewportSize({width:320,height:900});await fits(wp)
  await wp.screenshot({path:path.join(shots,'send-stock-error-320.png'),fullPage:true})
  ws.sendOutcome='recipe';await send().click()
  await wp.getByText(messages.az['ui.stockReservation.recipeInvalid']).waitFor()
  check(await wp.locator('.form-message-details').count(),0,'old stock details cleared')
  ws.sendOutcome='network';await send().click()
  await wp.getByRole('button',{name:'Eyni sifarişi təkrar göndər'}).waitFor()
  check(await wp.locator('.form-message-warning').count()>0,true)
  check(ws.sent,false)
  ws.sendOutcome='success'
  await wp.getByRole('button',{name:'Eyni sifarişi təkrar göndər'}).click()
  await wp.getByText('Sifariş #502 mətbəxə göndərildi.',{exact:true}).waitFor()
  check(ws.sent,true);check(ws.sendPosts,4)
  check(await send().count(),0)
  check(ws.failures,[])
  await waiter.context.close()
  for (const language of ['az','en','ru']) {
    const {page,context,state}=await fixture(1,language)
    for (const [view, route] of [['items','/admin/inventory'],['form','/admin/inventory/movements/new'],['create','/admin/inventory/new'],['history','/admin/inventory/movements']]) {
      await page.goto(`${origin}${route}?restaurantId=1&${view==='form'?'inventoryItemId=22':''}`)
      await page.locator('.inventory-context-toolbar').waitFor()
      check(await page.locator('.resource-summary-card').count(),0,'no duplicated restaurant card')
      check(await page.locator('.inventory-section-tabs a[aria-current=page]').count(),1)
      const restaurantBounds=await page.locator('.inventory-context-toolbar').boundingBox()
      check(restaurantBounds.height<180,true,'compact restaurant context')
      if(view==='history') {
        await page.locator('.inventory-table-actions button').first().click()
        await page.getByRole('dialog').locator('.inventory-quantities').waitFor()
      } else if (view==='form') await page.locator('input[name=movementQuantity]').waitFor()
      for(const width of [1440,390,320]) for(const appearance of ['light','dark']) {
        await page.setViewportSize({width,height:900})
        await setTheme(page,appearance)
        await fits(page)
        const geometry=await page.locator('.inventory-workspace').evaluate(root=>[...root.querySelectorAll('input:not([type=checkbox]),select,textarea,.ui-button,.inventory-section-tabs a')].every(node=>{
          const r=node.getBoundingClientRect()
          return r.width===0 || (r.left>=0 && r.right<=innerWidth+1 && node.scrollWidth<=node.clientWidth+1)
        }))
        check(geometry,true,`${view}/${language}/${width}/${appearance}: control bounds`)
        if(view==='history') {
          const dialogBounds=await page.getByRole('dialog').boundingBox()
          check(dialogBounds.x>=0&&dialogBounds.x+dialogBounds.width<=width+1,true,'history fits')
        }
        await page.screenshot({path:path.join(shots,`modern-${view}-${language}-${width}-${appearance}.png`),fullPage:view!=='history'})
      }
    }
    check(state.failures,[])
    await context.close()
  }
  console.log(`PASS ${cases} browser assertions: balances/3 locales/3 viewports/2 themes, unit limits, reserved controls, server-race rejection, role/privacy history, kitchen dispatch details and transient same-order recovery; screenshots ${shots}`)
} finally { await browser.close() }
